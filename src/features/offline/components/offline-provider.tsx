"use client";

import * as React from "react";
import { useAppDispatch } from "@/store/hooks";
import {
  initOfflineDatabase,
  type OfflineDatabase,
} from "@/lib/offline/database/rxdb-client";
import { subscribeConnectivityEvents } from "@/lib/offline/connectivity/network-monitor";
import {
  executeSyncCycle,
  getOfflineSyncCounts,
  type SyncRunSummary,
} from "@/lib/offline/sync/sync-engine";
import {
  applySyncSummaryState,
  setConnectivityStatus,
  setOfflineDbReady,
  setSyncing,
  updateOfflineCounts,
} from "../store/offline-slice";
import { OfflineSyncContext, type OfflineUserContext } from "../hooks/use-offline-sync";
import { saveOfflineSession, validateOfflineSession } from "@/lib/offline/auth/offline-session";
import { postPrecacheSrRoutes } from "./pwa-registrar";

interface OfflineProviderProps {
  currentUser: OfflineUserContext;
  children: React.ReactNode;
}

export function OfflineProvider({ currentUser, children }: OfflineProviderProps) {
  const dispatch = useAppDispatch();
  const [db, setDb] = React.useState<OfflineDatabase | null>(null);
  const [businessId, setBusinessId] = React.useState<string>(currentUser.businessId || "default");
  const [isReady, setIsReady] = React.useState(false);
  const [initError, setInitError] = React.useState<string | null>(null);
  const [sessionBlockedReason, setSessionBlockedReason] = React.useState<string | null>(null);

  const refreshCounts = React.useCallback(
    async (targetDb?: OfflineDatabase | null) => {
      const activeDb = targetDb ?? db;
      if (!activeDb) return;
      const counts = await getOfflineSyncCounts(activeDb, currentUser.id);
      dispatch(updateOfflineCounts(counts));
    },
    [db, currentUser.id, dispatch]
  );

  const runSync = React.useCallback(
    async (targetDb?: OfflineDatabase | null, targetBiz?: string): Promise<SyncRunSummary | null> => {
      const activeDb = targetDb ?? db;
      if (!activeDb) return null;
      dispatch(setSyncing(true));
      const summary = await executeSyncCycle(
        activeDb,
        currentUser.id,
        targetBiz ?? businessId
      );
      dispatch(
        applySyncSummaryState({
          syncState: summary.state,
          connectivity: summary.connectivity,
          pendingCount: summary.pendingCount,
          conflictCount: summary.conflictCount,
          failedCount: summary.failedCount,
          lastSyncAt: summary.lastSyncAt,
          errorMessage: summary.errorMessage,
        })
      );
      return summary;
    },
    [db, currentUser.id, businessId, dispatch]
  );

  React.useEffect(() => {
    let mounted = true;
    let subUnsubs: Array<{ unsubscribe: () => void }> = [];

    (async () => {
      try {
        const isBrowserOffline = typeof navigator !== "undefined" && !navigator.onLine;
        const resolvedExpectedBiz = currentUser.businessId || "default";
        let serverSessionConfirmed = false;
        if (!isBrowserOffline) {
          try {
            const meRes = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
            serverSessionConfirmed = meRes.ok;
          } catch {
            serverSessionConfirmed = false;
          }
        }

        if (!serverSessionConfirmed) {
          const check = validateOfflineSession(currentUser.id, resolvedExpectedBiz);
          if (!check.valid) {
            if (!mounted) return;
            setSessionBlockedReason(check.message);
            dispatch(setConnectivityStatus("OFFLINE"));
            return;
          }
        } else {
          saveOfflineSession({
            id: currentUser.id,
            businessId: resolvedExpectedBiz,
            dealershipId: currentUser.dealershipId,
            role: currentUser.role,
            name: currentUser.name,
            email: currentUser.email,
          });
          postPrecacheSrRoutes();
        }

        const database = await initOfflineDatabase(currentUser.id);
        if (!mounted) return;
        setDb(database);

        const ctxDoc = await database.sr_context.findOne(currentUser.id).exec();
        const resolvedBiz = ctxDoc?.businessId || currentUser.businessId || "default";
        setBusinessId(resolvedBiz);
        setIsReady(true);
        dispatch(setOfflineDbReady({ userId: currentUser.id, ready: true }));

        if (typeof navigator !== "undefined" && !navigator.onLine) {
          dispatch(setConnectivityStatus("OFFLINE"));
        }

        await refreshCounts(database);

        subUnsubs = [
          database.mutation_queue.find({ selector: { userId: currentUser.id } }).$.subscribe(() => {
            refreshCounts(database);
          }),
          database.conflicts.find({ selector: { userId: currentUser.id } }).$.subscribe(() => {
            refreshCounts(database);
          }),
        ];

        await runSync(database, resolvedBiz);
      } catch (err) {
        if (!mounted) return;
        setInitError(err instanceof Error ? err.message : "Failed to initialize offline store.");
      }
    })();

    return () => {
      mounted = false;
      subUnsubs.forEach((s) => s.unsubscribe());
    };
  }, [currentUser.id, currentUser.businessId, dispatch, refreshCounts, runSync]);

  React.useEffect(() => {
    if (!db) return;
    const unsubConn = subscribeConnectivityEvents(
      () => {
        dispatch(setConnectivityStatus("ONLINE"));
        saveOfflineSession({
          id: currentUser.id,
          businessId,
          dealershipId: currentUser.dealershipId,
          role: currentUser.role,
          name: currentUser.name,
          email: currentUser.email,
        });
        postPrecacheSrRoutes();
        runSync(db, businessId);
      },
      () => {
        dispatch(setConnectivityStatus("OFFLINE"));
        const check = validateOfflineSession(currentUser.id, businessId);
        if (!check.valid) {
          setSessionBlockedReason(check.message);
        }
      }
    );

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "TRIGGER_OFFLINE_SYNC") {
        runSync(db, businessId);
      }
    };
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }

    return () => {
      unsubConn();
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
    };
  }, [db, businessId, dispatch, runSync]);

  const value = React.useMemo(
    () => ({
      db,
      user: currentUser,
      businessId,
      isReady,
      initError,
      triggerSync: () => runSync(db, businessId),
      refreshCounts: () => refreshCounts(db),
    }),
    [db, currentUser, businessId, isReady, initError, runSync, refreshCounts]
  );

  if (sessionBlockedReason) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-slate-900 border border-rose-500/30 rounded-2xl p-6 text-center space-y-4 shadow-xl">
          <h2 className="text-lg font-bold text-white">Online Authentication Required</h2>
          <p className="text-xs text-slate-300 leading-relaxed">{sessionBlockedReason}</p>
          <button
            type="button"
            onClick={() => {
              window.location.href = "/login";
            }}
            className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white"
          >
            Sign In Online
          </button>
        </div>
      </div>
    );
  }

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}
