"use client";

import * as React from "react";
import type { ConflictResolutionDecision, OfflineConflictDoc } from "@/types/offline";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";

interface ConflictCardProps {
  conflict: OfflineConflictDoc;
  onResolve: (conflictId: string, decision: ConflictResolutionDecision) => Promise<void>;
}

export function ConflictCard({ conflict, onResolve }: ConflictCardProps) {
  const [busy, setBusy] = React.useState(false);

  const handleAction = async (decision: ConflictResolutionDecision) => {
    setBusy(true);
    try {
      await onResolve(conflict.conflictId, decision);
    } finally {
      setBusy(false);
    }
  };

  const serverSnap = React.useMemo(() => {
    try {
      return JSON.parse(conflict.serverSnapshotJson || "{}") as Record<string, unknown>;
    } catch {
      return {};
    }
  }, [conflict.serverSnapshotJson]);

  return (
    <div className="bg-amber-500/5 border border-amber-500/30 rounded-2xl p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <div className="text-xs font-bold text-white">
              {conflict.conflictType.replace(/_/g, " ")}
            </div>
            <div className="text-[10px] text-slate-400 font-mono">
              {conflict.entityType} • {conflict.entityId.slice(0, 14)}
            </div>
          </div>
        </div>
        <Badge variant="outline" className="text-[10px] text-amber-300 border-amber-500/30">
          {conflict.status}
        </Badge>
      </div>

      <p className="text-xs text-amber-200/90 leading-relaxed">{conflict.reason}</p>

      {typeof serverSnap.authoritativeSubtotal === "number" && (
        <div className="text-[11px] bg-slate-950 border border-slate-800 rounded-lg p-2 text-slate-300">
          Server Subtotal: <span className="font-bold text-white">৳{serverSnap.authoritativeSubtotal.toFixed(2)}</span>
        </div>
      )}

      {conflict.status === "PENDING" && (
        <div className="flex flex-wrap gap-2 pt-1">
          {conflict.conflictType === "ORDER_PRICE_CHANGED" ? (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => handleAction("CONFIRM_PRICE_CHANGE")}
              className="flex-1 h-9 bg-blue-600 hover:bg-blue-700 text-xs"
            >
              Confirm New Price
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => handleAction("ACCEPT_SERVER")}
              className="flex-1 h-9 bg-slate-800 hover:bg-slate-700 text-xs"
            >
              Accept Server
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => handleAction("DISCARD_LOCAL")}
            className="h-9 border-slate-700 text-xs text-red-300"
          >
            Discard Local
          </Button>
        </div>
      )}
    </div>
  );
}
