"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RefreshCw, CheckCircle2, AlertTriangle } from "lucide-react";
import { ReconciliationDTO } from "@/types/reconciliation/reconciliation";
import {
  useResolveReconciliationMutation,
  useRetryReconciliationMutation,
} from "@/features/reconciliation/api/reconciliation-api";
import {
  ReconciliationSeverityBadge,
  ReconciliationStatusBadge,
} from "./reconciliation-badges";

interface ReconciliationDetailModalProps {
  record: ReconciliationDTO | null;
  isAdmin: boolean;
  onClose: () => void;
}

export function ReconciliationDetailModal({
  record,
  isAdmin,
  onClose,
}: ReconciliationDetailModalProps) {
  const [retryRec, { isLoading: isRetrying }] = useRetryReconciliationMutation();
  const [resolveRec, { isLoading: isResolving }] = useResolveReconciliationMutation();
  const [notes, setNotes] = useState("");
  const [resolutionType, setResolutionType] = useState<
    "MANUAL_CONFIRM_SYNC" | "MANUAL_MARK_RESOLVED" | "MANUAL_DISMISS"
  >("MANUAL_MARK_RESOLVED");
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!record) return null;

  const isTerminal =
    record.reconciliationStatus === "AUTO_RESOLVED" ||
    record.reconciliationStatus === "MANUALLY_RESOLVED" ||
    record.reconciliationStatus === "DISMISSED";

  const handleRetry = async () => {
    try {
      setFeedback(null);
      await retryRec(record.id).unwrap();
      setFeedback("Reconciliation re-run completed.");
    } catch {
      setFeedback("Failed to retry reconciliation.");
    }
  };

  const handleResolve = async () => {
    if (notes.trim().length < 3) return;
    try {
      setFeedback(null);
      await resolveRec({
        id: record.id,
        body: { resolutionType, notes: notes.trim() },
      }).unwrap();
      setNotes("");
      onClose();
    } catch {
      setFeedback("Failed to resolve discrepancy.");
    }
  };

  return (
    <Dialog open={Boolean(record)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b border-border/50 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold">{record.reconciliationNumber}</span>
            <ReconciliationStatusBadge status={record.reconciliationStatus} />
            <ReconciliationSeverityBadge severity={record.discrepancySeverity} />
          </div>
          <DialogTitle className="text-lg">
            {record.discrepancyType} — {record.sourceReference}
          </DialogTitle>
          <DialogDescription className="text-xs">{record.differenceSummary}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
            <span className="font-semibold block mb-1">Suggested Safe Action:</span>
            <span>{record.suggestedAction}</span>
            {record.evidenceSource && (
              <span className="block text-muted-foreground mt-1">
                Evidence: {record.evidenceSource}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-border/60 p-3">
              <span className="font-semibold block mb-1.5">Local FSMS Snapshot</span>
              <pre className="text-[11px] bg-muted/40 p-2 rounded overflow-x-auto">
                {JSON.stringify(record.localSnapshot, null, 2)}
              </pre>
            </div>
            <div className="rounded-lg border border-border/60 p-3">
              <span className="font-semibold block mb-1.5">Authoritative ERP Snapshot</span>
              <pre className="text-[11px] bg-muted/40 p-2 rounded overflow-x-auto">
                {record.erpSnapshot
                  ? JSON.stringify(record.erpSnapshot, null, 2)
                  : "No ERP snapshot available"}
              </pre>
            </div>
          </div>

          {feedback && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-2.5 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-primary shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {isAdmin && !isTerminal && (
            <div className="rounded-lg border border-border/60 p-3 space-y-2.5">
              <div className="font-semibold">Administrative Manual Resolution</div>
              <select
                value={resolutionType}
                onChange={(e) =>
                  setResolutionType(
                    e.target.value as
                      | "MANUAL_CONFIRM_SYNC"
                      | "MANUAL_MARK_RESOLVED"
                      | "MANUAL_DISMISS"
                  )
                }
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="MANUAL_MARK_RESOLVED">Mark Manually Resolved</option>
                <option value="MANUAL_CONFIRM_SYNC">Confirm ERP Sync Verified</option>
                <option value="MANUAL_DISMISS">Dismiss Discrepancy</option>
              </select>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter audit notes for manual resolution (min 3 chars)..."
                className="w-full rounded-md border border-input bg-background px-2.5 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={notes.trim().length < 3 || isResolving}
                  onClick={handleResolve}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Apply Manual Resolution
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isRetrying}
                  onClick={handleRetry}
                  className="gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`} />
                  Retry Check
                </Button>
              </div>
            </div>
          )}

          {record.statusHistory.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-semibold">Audit Timeline</div>
              {record.statusHistory.map((h, i) => (
                <div key={i} className="border-l-2 border-primary/30 pl-2.5 py-0.5 text-[11px]">
                  <strong>{h.status}</strong> — {h.note} ({new Date(h.timestamp).toLocaleString()})
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
