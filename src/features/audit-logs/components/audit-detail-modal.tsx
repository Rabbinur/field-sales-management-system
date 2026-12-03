"use client";

import * as React from "react";
import type { AuditLogDTO } from "@/types/notifications-audit";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

export function AuditDetailModal({
  log,
  open,
  onOpenChange,
}: {
  log: AuditLogDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!log) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-slate-900 border-slate-800 text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center justify-between gap-2">
            <span>{log.auditNumber} — {log.action}</span>
            <Badge variant="outline" className="text-[10px]">{log.outcome}</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 text-xs max-h-[70vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-2 bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div><span className="text-slate-400">Actor:</span> <span className="font-semibold">{log.actorName}</span></div>
            <div><span className="text-slate-400">Role:</span> <span className="font-mono">{log.actorRole}</span></div>
            <div><span className="text-slate-400">Resource:</span> {log.resourceType} ({log.resourceId})</div>
            <div><span className="text-slate-400">Time:</span> {new Date(log.occurredAt).toLocaleString()}</div>
            <div className="col-span-2 font-mono text-[11px] text-slate-400">
              Correlation ID: {log.correlationId}
            </div>
          </div>

          <p className="text-slate-300">{log.description}</p>

          {log.changedFields.length > 0 && (
            <div className="text-[11px] text-slate-400">
              Changed fields: <span className="font-mono text-slate-200">{log.changedFields.join(", ")}</span>
            </div>
          )}

          {log.beforeSnapshot && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1">Before Snapshot (Redacted)</div>
              <pre className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-[11px] overflow-x-auto">
                {JSON.stringify(log.beforeSnapshot, null, 2)}
              </pre>
            </div>
          )}

          {log.afterSnapshot && (
            <div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1">After Snapshot (Redacted)</div>
              <pre className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-[11px] overflow-x-auto">
                {JSON.stringify(log.afterSnapshot, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
