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
import { Loader2, Navigation, AlertCircle, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";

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

  const [availableOutlets, setAvailableOutlets] = React.useState<OutletDTO[]>([]);
  const [availableBeats, setAvailableBeats] = React.useState<BeatDTO[]>([]);
  const [availableSrs, setAvailableSrs] = React.useState<Array<{ id: string; name: string }>>([]);

  const [selectedStops, setSelectedStops] = React.useState<
    Array<{ outletId: string; outletName: string; outletCode: string }>
  >([]);
  const [selectedOutletToAdd, setSelectedOutletToAdd] = React.useState("");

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

  const handleAddStop = () => {
    if (!selectedOutletToAdd) return;
    const outlet = availableOutlets.find((o) => o.outletId === selectedOutletToAdd);
    if (!outlet) return;

    if (selectedStops.some((s) => s.outletId === outlet.outletId)) {
      setErrorMessage("Outlet is already in the route stop sequence.");
      return;
    }

    setSelectedStops((prev) => [
      ...prev,
      {
        outletId: outlet.outletId,
        outletName: outlet.name,
        outletCode: outlet.outletCode,
      },
    ]);
    setSelectedOutletToAdd("");
    setErrorMessage(null);
  };

  const handleRemoveStop = (outletId: string) => {
    setSelectedStops((prev) => prev.filter((s) => s.outletId !== outletId));
  };

  const moveStop = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === selectedStops.length - 1) return;

    const newIndex = direction === "up" ? index - 1 : index + 1;
    const updated = [...selectedStops];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);
    setSelectedStops(updated);
  };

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
              <DialogTitle>Create Field Route</DialogTitle>
              <DialogDescription>
                Define an ordered sequence of outlet stops for optimized field dispatching.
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
                placeholder="e.g. Dhanmondi Loop Route A"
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

          {/* Sequential Stops */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              Outlet Stops Sequence ({selectedStops.length} Stops)
            </label>

            <div className="flex gap-2 mb-3">
              <select
                value={selectedOutletToAdd}
                onChange={(e) => setSelectedOutletToAdd(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Select Outlet to Add as Next Stop --</option>
                {availableOutlets.map((o) => (
                  <option key={o.outletId} value={o.outletId}>
                    {o.name} ({o.outletCode})
                  </option>
                ))}
              </select>
              <Button type="button" onClick={handleAddStop} size="sm" variant="secondary">
                <Plus className="w-4 h-4 mr-1" /> Add Stop
              </Button>
            </div>

            {selectedStops.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-3 bg-slate-900/50 rounded-lg border border-dashed border-slate-800 text-center">
                No stops added yet. Select an outlet above to add sequential stops.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto p-1">
                {selectedStops.map((stop, idx) => (
                  <div
                    key={stop.outletId}
                    className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-800 rounded-lg text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[11px]">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-slate-200">{stop.outletName}</span>
                      <span className="text-slate-500">({stop.outletCode})</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveStop(idx, "up")}
                        disabled={idx === 0}
                        className="p-1 text-slate-400 hover:text-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStop(idx, "down")}
                        disabled={idx === selectedStops.length - 1}
                        className="p-1 text-slate-400 hover:text-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStop(stop.outletId)}
                        className="p-1 text-red-400 hover:text-red-300 ml-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
