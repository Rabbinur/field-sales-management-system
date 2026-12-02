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
        runSync(db, businessId);
      },
      () => {
        dispatch(setConnectivityStatus("OFFLINE"));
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

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}
