"use client";

import * as React from "react";
import { useAppSelector } from "@/store/hooks";
import { RouteDTO, OutletDTO, BeatDTO } from "@/types/field-operations";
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
import { Loader2, Navigation, AlertCircle } from "lucide-react";
import { RouteStopsEditor, SelectedRouteStop } from "./route-stops-editor";

interface CreateRouteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (newRoute: RouteDTO) => void;
  defaultDealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
}

export function CreateRouteDialog({
  open,
  onOpenChange,
  onSuccess,
  defaultDealershipId,
  dealershipsList = [],
}: CreateRouteDialogProps) {
  const currentUser = useAppSelector((state) => state.ui.currentUser);

  const initialDealership =
    (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
    currentUser?.dealershipId ||
    (dealershipsList.length > 0 ? dealershipsList[0].id : "");

  const [dealershipId, setDealershipId] = React.useState(initialDealership);
  const [name, setName] = React.useState("");
  const [routeCode, setRouteCode] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [beatId, setBeatId] = React.useState("");
  const [assignedSrId, setAssignedSrId] = React.useState("");

  const [selectedStops, setSelectedStops] = React.useState<SelectedRouteStop[]>([]);
  const [availableOutlets, setAvailableOutlets] = React.useState<OutletDTO[]>([]);
  const [availableBeats, setAvailableBeats] = React.useState<BeatDTO[]>([]);
  const [availableSrs, setAvailableSrs] = React.useState<Array<{ id: string; name: string }>>([]);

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

    fetch(`/api/beats?dealershipId=${encodeURIComponent(dealershipId)}&limit=100`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.beats)) setAvailableBeats(d.beats);
      })
      .catch(() => {});

    fetch(`/api/sales-reps?dealershipId=${encodeURIComponent(dealershipId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.salesReps)) setAvailableSrs(d.salesReps);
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

    if (!name.trim() || !routeCode.trim()) {
      setErrorMessage("Please enter both route name and code.");
      return;
    }

    if (!targetDealership) {
      setErrorMessage("Please select a target dealership.");
      return;
    }

    setIsSubmitting(true);

    try {
      const outletsPayload = selectedStops.map((stop, idx) => ({
        outletId: stop.outletId,
        sequenceOrder: idx + 1,
        stopName: stop.outletName,
      }));

      const payload: Record<string, any> = {
        name: name.trim(),
        routeCode: routeCode.trim().toUpperCase(),
        dealershipId: targetDealership,
        outlets: outletsPayload,
        status: "ACTIVE",
      };

      if (description.trim()) payload.description = description.trim();
      if (beatId.trim()) payload.beatId = beatId.trim();
      if (assignedSrId.trim()) payload.assignedSrId = assignedSrId.trim();

      const res = await fetch("/api/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create route.");
      }

      onSuccess(data.route);
      onOpenChange(false);

      // Reset
      setName("");
      setRouteCode("");
      setDescription("");
      setBeatId("");
      setAssignedSrId("");
      setSelectedStops([]);
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMotherAdmin = currentUser?.role === "MOTHER_COMPANY_ADMIN";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Create Sequenced Route</DialogTitle>
              <DialogDescription>
                Define an ordered sequence of outlet stops for daily field distribution.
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Route Name *
              </label>
              <Input
                placeholder="e.g. Dhanmondi Morning Delivery Loop"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Route Code *
              </label>
              <Input
                placeholder="e.g. RT-DHK-01"
                value={routeCode}
                onChange={(e) => setRouteCode(e.target.value)}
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
                    {b.name} ({b.beatCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Assigned Sales Rep
              </label>
              <select
                value={assignedSrId}
                onChange={(e) => setAssignedSrId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Unassigned --</option>
                {availableSrs.map((sr) => (
                  <option key={sr.id} value={sr.id}>
                    {sr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Description
            </label>
            <Input
              placeholder="e.g. Morning distribution sequence through Satmasjid Road"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Sequential Stops Editor Subcomponent */}
          <RouteStopsEditor
            availableOutlets={availableOutlets}
            selectedStops={selectedStops}
            onStopsChange={setSelectedStops}
            onError={setErrorMessage}
          />

          <DialogFooter className="pt-4 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Route"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
