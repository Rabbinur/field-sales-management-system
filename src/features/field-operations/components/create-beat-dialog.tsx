"use client";

import * as React from "react";
import { useAppSelector } from "@/store/hooks";
import { BeatDTO, OutletDTO, WeekDay } from "@/types/field-operations";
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
import { Loader2, Calendar, AlertCircle } from "lucide-react";

interface CreateBeatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (newBeat: BeatDTO) => void;
  defaultDealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
}

const ALL_DAYS: WeekDay[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

export function CreateBeatDialog({
  open,
  onOpenChange,
  onSuccess,
  defaultDealershipId,
  dealershipsList = [],
}: CreateBeatDialogProps) {
  const currentUser = useAppSelector((state) => state.ui.currentUser);

  const initialDealership =
    (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
    currentUser?.dealershipId ||
    (dealershipsList.length > 0 ? dealershipsList[0].id : "");

  const [dealershipId, setDealershipId] = React.useState(initialDealership);
  const [name, setName] = React.useState("");
  const [beatCode, setBeatCode] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [assignedSrId, setAssignedSrId] = React.useState("");
  const [plannedVisitDays, setPlannedVisitDays] = React.useState<WeekDay[]>([
    "MONDAY",
    "WEDNESDAY",
  ]);
  const [selectedOutletIds, setSelectedOutletIds] = React.useState<string[]>([]);

  const [availableOutlets, setAvailableOutlets] = React.useState<OutletDTO[]>([]);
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

  // Fetch available outlets and SRs for dealership
  React.useEffect(() => {
    if (!dealershipId) return;

    fetch(`/api/outlets?dealershipId=${encodeURIComponent(dealershipId)}&limit=100`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.outlets)) {
          setAvailableOutlets(d.outlets);
        }
      })
      .catch(() => {});

    fetch(`/api/sales-reps?dealershipId=${encodeURIComponent(dealershipId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.salesReps)) {
          setAvailableSrs(d.salesReps);
        }
      })
      .catch(() => {});
  }, [dealershipId]);

  const toggleDay = (day: WeekDay) => {
    setPlannedVisitDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleOutlet = (id: string) => {
    setSelectedOutletIds((prev) =>
      prev.includes(id) ? prev.filter((o) => o !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const targetDealership =
      (dealershipId && dealershipId !== "all" ? dealershipId : null) ||
      (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
      currentUser?.dealershipId ||
      (dealershipsList.length > 0 ? dealershipsList[0].id : "dlr-1");

    if (!name.trim() || !beatCode.trim()) {
      setErrorMessage("Please enter both beat name and code.");
      return;
    }

    if (plannedVisitDays.length === 0) {
      setErrorMessage("Please select at least one planned visit day.");
      return;
    }

    if (!targetDealership) {
      setErrorMessage("Please select a target dealership.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: Record<string, any> = {
        name: name.trim(),
        beatCode: beatCode.trim().toUpperCase(),
        dealershipId: targetDealership,
        plannedVisitDays,
        outletIds: selectedOutletIds,
        status: "ACTIVE",
      };

      if (description.trim()) payload.description = description.trim();
      if (assignedSrId.trim()) payload.assignedSrId = assignedSrId.trim();

      const res = await fetch("/api/beats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create beat.");
      }

      onSuccess(data.beat);
      onOpenChange(false);

      // Reset
      setName("");
      setBeatCode("");
      setDescription("");
      setAssignedSrId("");
      setPlannedVisitDays(["MONDAY", "WEDNESDAY"]);
      setSelectedOutletIds([]);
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
            <div className="p-2 bg-indigo-500/10 text-indigo-500 rounded-lg">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Create Field Beat</DialogTitle>
              <DialogDescription>
                Define a recurring cluster of customer outlets for scheduled Sales Rep field visits.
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
                Beat Name *
              </label>
              <Input
                placeholder="e.g. Dhanmondi South Beat"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Beat Code *
              </label>
              <Input
                placeholder="e.g. BEAT-DHK-01"
                value={beatCode}
                onChange={(e) => setBeatCode(e.target.value)}
                required
              />
            </div>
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

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Description (Optional)
            </label>
            <Input
              placeholder="e.g. Covers retail pharmacies and groceries in Ward 15"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Planned Visit Days */}
          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              Planned Visit Days *
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_DAYS.map((day) => {
                const isSelected = plannedVisitDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500"
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Outlet Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Assign Outlets ({selectedOutletIds.length} Selected)
              </label>
            </div>
            {availableOutlets.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No outlets available in this dealership.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5 p-2 bg-slate-900 border border-slate-800 rounded-lg">
                {availableOutlets.map((outlet) => {
                  const isChecked = selectedOutletIds.includes(outlet.outletId);
                  return (
                    <label
                      key={outlet.outletId}
                      className="flex items-center justify-between p-2 rounded hover:bg-slate-800 cursor-pointer text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleOutlet(outlet.outletId)}
                          className="rounded border-slate-700 text-indigo-600"
                        />
                        <span className="font-medium text-slate-200">{outlet.name}</span>
                        <span className="text-slate-500">({outlet.outletCode})</span>
                      </div>
                      <span className="text-slate-400 text-[11px] truncate max-w-[150px]">
                        {outlet.address}
                      </span>
                    </label>
                  );
                })}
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
            <Button type="submit" disabled={isSubmitting} className="bg-indigo-600 hover:bg-indigo-700 text-white">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Beat"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
