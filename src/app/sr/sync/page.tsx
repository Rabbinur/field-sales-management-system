"use client";

import * as React from "react";
import type { ConflictResolutionDecision, OfflineConflictDoc, OfflineMutationDoc } from "@/types/offline";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { useAppSelector } from "@/store/hooks";
import {
  cancelPendingMutation,
  retryFailedMutation,
} from "@/lib/offline/queue/mutation-queue";
import { resolveSyncConflict } from "@/lib/offline/conflicts/conflict-service";
import { ConflictCard } from "@/features/offline/components/conflict-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, CheckCircle2, Trash2, RotateCcw } from "lucide-react";

export default function SrSyncCenterPage() {
  const { db, user, isReady, triggerSync, refreshCounts } = useOfflineSync();
  const { connectivity, syncState, isSyncing, pendingCount, conflictCount, failedCount, lastSyncAt, lastError } =
    useAppSelector((s) => s.offline);

  const [mutations, setMutations] = React.useState<OfflineMutationDoc[]>([]);
  const [conflicts, setConflicts] = React.useState<OfflineConflictDoc[]>([]);

  React.useEffect(() => {
    if (!db || !isReady) return;
    const subs = [
      db.mutation_queue.find({ selector: { userId: user.id } }).$.subscribe((docs) => {
        setMutations(
          docs
            .map((d) => d.toJSON() as OfflineMutationDoc)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      }),
      db.conflicts.find({ selector: { userId: user.id } }).$.subscribe((docs) => {
        setConflicts(
          docs
            .map((d) => d.toJSON() as OfflineConflictDoc)
            .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt))
        );
      }),
    ];
    return () => subs.forEach((s) => s.unsubscribe());
  }, [db, isReady, user.id]);

  const handleResolveConflict = async (conflictId: string, decision: ConflictResolutionDecision) => {
    if (!db) return;
    await resolveSyncConflict(db, conflictId, decision, user.id);
    await refreshCounts();
    void triggerSync();
  };

  const handleRetry = async (operationId: string) => {
    if (!db) return;
    await retryFailedMutation(db, operationId);
    await refreshCounts();
    void triggerSync();
  };

  const handleCancel = async (operationId: string) => {
    if (!db) return;
    await cancelPendingMutation(db, operationId);
    await refreshCounts();
  };

  const pendingConflicts = conflicts.filter((c) => c.status === "PENDING");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Sync Center</h2>
          <p className="text-xs text-slate-400">Offline queue, conflicts, and sync history.</p>
        </div>
        <Button
          size="sm"
          onClick={() => void triggerSync()}
          disabled={isSyncing}
          className="h-10 px-3.5 bg-blue-600 hover:bg-blue-700 rounded-xl text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isSyncing ? "animate-spin" : ""}`} />
          {isSyncing ? "Syncing..." : "Sync Now"}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-[10px] text-slate-400 uppercase">Status</div>
          <div className="font-bold text-white mt-0.5">{syncState}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">{connectivity}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
          <div className="text-[10px] text-slate-400 uppercase">Queue Summary</div>
          <div className="font-bold text-white mt-0.5">
            {pendingCount} Pending • {conflictCount} Conflicts
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {failedCount} Failed • {lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Never"}
          </div>
        </div>
      </div>

      {lastError && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-300">
          {lastError}
        </div>
      )}

      {pendingConflicts.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold text-amber-300 uppercase tracking-wider">
            Conflicts Requiring Review ({pendingConflicts.length})
          </h3>
          {pendingConflicts.map((c) => (
            <ConflictCard key={c.conflictId} conflict={c} onResolve={handleResolveConflict} />
          ))}
        </div>
      )}

      <div className="space-y-2.5">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Mutation Queue & History ({mutations.length})
        </h3>
        {mutations.length === 0 ? (
          <div className="p-6 text-center bg-slate-900/40 border border-slate-800 rounded-2xl">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
            <p className="text-xs font-semibold text-slate-300">All Operations Synchronized</p>
          </div>
        ) : (
          mutations.slice(0, 25).map((m) => (
            <div key={m.operationId} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">{m.operationType.replace(/_/g, " ")}</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {m.entityType} • {m.entityId.slice(0, 14)} • Attempts: {m.attemptCount}
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px]">
                  {m.status}
                </Badge>
              </div>
              {m.lastErrorMessage && (
                <div className="text-[11px] text-red-300 bg-red-500/10 rounded-lg px-2 py-1">
                  {m.lastErrorMessage}
                </div>
              )}
              {(m.status === "QUEUED" || m.status === "RETRY_PENDING" || m.status === "FAILED_PERMANENT" || m.status === "REQUIRES_USER_ACTION") && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRetry(m.operationId)}
                    className="h-8 text-[11px] border-slate-700"
                  >
                    <RotateCcw className="w-3 h-3 mr-1" /> Retry
                  </Button>
                  {(m.status === "QUEUED" || m.status === "RETRY_PENDING") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleCancel(m.operationId)}
                      className="h-8 text-[11px] text-red-400"
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Cancel
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
