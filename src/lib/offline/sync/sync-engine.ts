import type { OfflineDatabase } from "../database/rxdb-client";
import type { ConnectivityStatus, SyncEngineState } from "@/types/offline";
import { checkServerReachability } from "../connectivity/network-monitor";
import { recoverStaleProcessingMutations } from "../queue/mutation-queue";
import { runPullSync, getSyncMeta } from "./sync-pull";
import { runPushSync } from "./sync-push";

export interface SyncRunSummary {
  state: SyncEngineState;
  connectivity: ConnectivityStatus;
  pushed: number;
  succeeded: number;
  conflicts: number;
  pulled: number;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncAt: string | null;
  errorMessage: string | null;
}

const activeSyncPromises = new Map<string, Promise<SyncRunSummary>>();

export async function getOfflineSyncCounts(db: OfflineDatabase, userId: string) {
  const [pendingDocs, conflictDocs, failedDocs, meta] = await Promise.all([
    db.mutation_queue
      .find({ selector: { userId, status: { $in: ["QUEUED", "RETRY_PENDING", "PROCESSING"] } } })
      .exec(),
    db.conflicts.find({ selector: { userId, status: "PENDING" } }).exec(),
    db.mutation_queue
      .find({ selector: { userId, status: { $in: ["FAILED_PERMANENT", "REQUIRES_USER_ACTION"] } } })
      .exec(),
    getSyncMeta(db, userId),
  ]);

  return {
    pendingCount: pendingDocs.length,
    conflictCount: conflictDocs.length,
    failedCount: failedDocs.length,
    lastSyncAt: meta?.lastSyncAt || null,
  };
}

export async function registerBackgroundSyncTag(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncManager = (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync;
    if (syncManager) {
      await syncManager.register("fsm-offline-sync");
    }
  } catch {
    // Background Sync API is optional; foreground sync handles fallback
  }
}

export async function executeSyncCycle(
  db: OfflineDatabase,
  userId: string,
  businessId: string,
  fetcher: typeof fetch = fetch
): Promise<SyncRunSummary> {
  const existing = activeSyncPromises.get(userId);
  if (existing) return existing;

  const task = (async (): Promise<SyncRunSummary> => {
    try {
      await recoverStaleProcessingMutations(db);
      const connectivity = await checkServerReachability();

      if (connectivity === "OFFLINE") {
        const counts = await getOfflineSyncCounts(db, userId);
        return {
          state: counts.conflictCount > 0 ? "CONFLICTS_PENDING" : "OFFLINE",
          connectivity,
          pushed: 0,
          succeeded: 0,
          conflicts: 0,
          pulled: 0,
          ...counts,
          errorMessage: null,
        };
      }

      const pushRes = await runPushSync(db, userId, fetcher);
      const pullRes = await runPullSync(db, userId, businessId, fetcher);
      const counts = await getOfflineSyncCounts(db, userId);

      let state: SyncEngineState = "SYNCED";
      if (counts.conflictCount > 0) state = "CONFLICTS_PENDING";
      else if (counts.failedCount > 0) state = "SYNC_ERROR";
      else if (counts.pendingCount > 0) state = "SYNC_PENDING";

      return {
        state,
        connectivity,
        pushed: pushRes.processed,
        succeeded: pushRes.succeeded,
        conflicts: pushRes.conflicts,
        pulled: pullRes.recordsUpdated,
        ...counts,
        errorMessage: null,
      };
    } catch (err) {
      const counts = await getOfflineSyncCounts(db, userId);
      return {
        state: counts.conflictCount > 0 ? "CONFLICTS_PENDING" : "SYNC_ERROR",
        connectivity: typeof navigator !== "undefined" && !navigator.onLine ? "OFFLINE" : "DEGRADED",
        pushed: 0,
        succeeded: 0,
        conflicts: 0,
        pulled: 0,
        ...counts,
        errorMessage: err instanceof Error ? err.message : "Synchronization failed.",
      };
    } finally {
      activeSyncPromises.delete(userId);
    }
  })();

  activeSyncPromises.set(userId, task);
  return task;
}
