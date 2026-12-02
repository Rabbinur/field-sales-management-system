"use client";

import * as React from "react";
import { VisitDTO, VisitOutcome } from "@/types/field-operations";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { performOfflineCheckOut } from "@/lib/offline/operations/field-actions";

interface SrCheckOutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: VisitDTO | null;
  onSuccess: (updated: VisitDTO) => void;
}

export function SrCheckOutDialog({
  open,
  onOpenChange,
  visit,
  onSuccess,
}: SrCheckOutDialogProps) {
  const { db, user, triggerSync } = useOfflineSync();
  const [outcome, setOutcome] = React.useState<VisitOutcome>("ORDER_COLLECTED");
  const [notes, setNotes] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visit) return;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (db) {
        const updated = await performOfflineCheckOut(db, {
          userId: user.id,
          visitId: visit.visitId,
          outcome,
          notes: notes.trim(),
        });
        onSuccess({
          ...visit,
          status: "COMPLETED",
          outcome,
          notes: notes.trim(),
          checkOut: {
            timestamp: updated.checkOutTimestamp,
          },
        });
        onOpenChange(false);
        setNotes("");
        void triggerSync();
        return;
      }

      const res = await fetch(`/api/visits/${visit.visitId}/check-out`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          notes: notes.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to complete visit.");
      }

      onSuccess(data.visit);
      onOpenChange(false);
      setNotes("");
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred during check-out.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visit) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm w-[92vw] p-5 rounded-2xl bg-slate-900 border-slate-800">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-white">Complete Field Visit</DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Log the visit outcome, notes, and finalize check-out.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleCheckOut} className="space-y-3.5 py-2">
          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
            <div className="text-xs text-slate-400 font-medium">Outlet:</div>
            <div className="text-sm font-semibold text-white">{visit.outletName || "Outlet"}</div>
            {visit.checkIn?.timestamp && (
              <div className="text-[11px] text-emerald-400">
                Started: {new Date(visit.checkIn.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Visit Outcome *
            </label>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as VisitOutcome)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ORDER_COLLECTED">Order Collected</option>
              <option value="NO_ORDER">No Order Taken</option>
              <option value="OUTLET_CLOSED">Outlet Was Closed</option>
              <option value="FOLLOW_UP_REQUIRED">Follow-up Required</option>
              <option value="INQUIRY">Inquiry / Consultation</option>
              <option value="OTHER">Other Purpose</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Visit Notes & Field Observations
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Retailer requested delivery by Thursday morning..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
            />
          </div>

          <DialogFooter className="pt-2 flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="w-full text-xs h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-11"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Finalizing...
                </>
              ) : (
                "Finalize Check-Out"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
