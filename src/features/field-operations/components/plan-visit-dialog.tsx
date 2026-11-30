"use client";

import * as React from "react";
import { useAppSelector } from "@/store/hooks";
import { VisitDTO, OutletDTO, BeatDTO, RouteDTO } from "@/types/field-operations";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, MapPin, AlertCircle } from "lucide-react";

interface PlanVisitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (newVisit: VisitDTO) => void;
  defaultDealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
}

export function PlanVisitDialog({
  open,
  onOpenChange,
  onSuccess,
  defaultDealershipId,
  dealershipsList = [],
}: PlanVisitDialogProps) {
  const currentUser = useAppSelector((state) => state.ui.currentUser);

  const initialDealership =
    (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
    currentUser?.dealershipId ||
    (dealershipsList.length > 0 ? dealershipsList[0].id : "");

  const [dealershipId, setDealershipId] = React.useState(initialDealership);
  const [outletId, setOutletId] = React.useState("");
  const [srId, setSrId] = React.useState("");
  const [beatId, setBeatId] = React.useState("");
  const [routeId, setRouteId] = React.useState("");
  const [plannedDate, setPlannedDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = React.useState("");

  const [availableOutlets, setAvailableOutlets] = React.useState<OutletDTO[]>([]);
  const [availableSrs, setAvailableSrs] = React.useState<Array<{ id: string; name: string }>>([]);
  const [availableBeats, setAvailableBeats] = React.useState<BeatDTO[]>([]);
  const [availableRoutes, setAvailableRoutes] = React.useState<RouteDTO[]>([]);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      const activeDealership =
        (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
        currentUser?.dealershipId ||
        (dealershipsList.length > 0 ? dealershipsList[0].id : "dlr-1");
      if (activeDealership) {
        setDealershipId(activeDealership);
      }
    }
  }, [open, defaultDealershipId, currentUser, dealershipsList]);

  React.useEffect(() => {
    if (!dealershipId) return;

    fetch(`/api/outlets?dealershipId=${encodeURIComponent(dealershipId)}&limit=100`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.outlets)) setAvailableOutlets(d.outlets);
      })
      .catch(() => {});

    fetch(`/api/sales-reps?dealershipId=${encodeURIComponent(dealershipId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.salesReps)) setAvailableSrs(d.salesReps);
      })
      .catch(() => {});

    fetch(`/api/beats?dealershipId=${encodeURIComponent(dealershipId)}&limit=100`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.beats)) setAvailableBeats(d.beats);
      })
      .catch(() => {});

    fetch(`/api/routes?dealershipId=${encodeURIComponent(dealershipId)}&limit=100`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.routes)) setAvailableRoutes(d.routes);
      })
      .catch(() => {});
  }, [dealershipId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const targetDealership =
      (dealershipId && dealershipId !== "all" ? dealershipId : null) ||
      (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
      currentUser?.dealershipId ||
      (dealershipsList.length > 0 ? dealershipsList[0].id : "dlr-1");

    if (!outletId || !srId || !plannedDate) {
      setErrorMessage("Please select outlet, sales rep, and planned date.");
      return;
    }

    if (!targetDealership) {
      setErrorMessage("Please select a target dealership.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: Record<string, any> = {
        outletId,
        dealershipId: targetDealership,
        srId,
        plannedDate,
        notes: notes.trim(),
      };

      if (beatId.trim()) payload.beatId = beatId.trim();
      if (routeId.trim()) payload.routeId = routeId.trim();

      const res = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to schedule visit.");
      }

      onSuccess(data.visit);
      onOpenChange(false);

      // Reset
      setOutletId("");
      setSrId("");
      setBeatId("");
      setRouteId("");
      setNotes("");
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMotherAdmin = currentUser?.role === "MOTHER_COMPANY_ADMIN";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500/10 text-amber-500 rounded-lg">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Plan Field Visit</DialogTitle>
              <DialogDescription>
                Schedule an in-person outlet visit for a designated Sales Representative.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isMotherAdmin && dealershipsList.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Assigned Dealership *
              </label>
              <select
                value={dealershipId}
                onChange={(e) => setDealershipId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {dealershipsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Target Outlet *
            </label>
            <select
              value={outletId}
              onChange={(e) => setOutletId(e.target.value)}
              required
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Select Retail Outlet --</option>
              {availableOutlets.map((o) => (
                <option key={o.outletId} value={o.outletId}>
                  {o.name} ({o.outletCode}) - {o.address}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Assigned Sales Rep *
              </label>
              <select
                value={srId}
                onChange={(e) => setSrId(e.target.value)}
                required
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Select SR --</option>
                {availableSrs.map((sr) => (
                  <option key={sr.id} value={sr.id}>
                    {sr.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Planned Visit Date *
              </label>
              <Input
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Associated Beat (Optional)
              </label>
              <select
                value={beatId}
                onChange={(e) => setBeatId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- No Beat --</option>
                {availableBeats.map((b) => (
                  <option key={b.beatId} value={b.beatId}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Associated Route (Optional)
              </label>
              <select
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- No Route --</option>
                {availableRoutes.map((r) => (
                  <option key={r.routeId} value={r.routeId}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Visit Purpose / Objectives
            </label>
            <Input
              placeholder="e.g. Order replenishment & display audit"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-4 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-amber-600 hover:bg-amber-700 text-white">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Scheduling...
                </>
              ) : (
                "Schedule Visit"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
