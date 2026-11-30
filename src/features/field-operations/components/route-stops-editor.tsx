"use client";

import * as React from "react";
import { OutletDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Plus, ArrowUp, ArrowDown, Trash2 } from "lucide-react";

export interface SelectedRouteStop {
  outletId: string;
  outletName: string;
  outletCode: string;
}

interface RouteStopsEditorProps {
  availableOutlets: OutletDTO[];
  selectedStops: SelectedRouteStop[];
  onStopsChange: (stops: SelectedRouteStop[]) => void;
  onError: (msg: string | null) => void;
}

export function RouteStopsEditor({
  availableOutlets,
  selectedStops,
  onStopsChange,
  onError,
}: RouteStopsEditorProps) {
  const [selectedOutletToAdd, setSelectedOutletToAdd] = React.useState("");

  const handleAddStop = () => {
    if (!selectedOutletToAdd) return;
    const outlet = availableOutlets.find((o) => o.outletId === selectedOutletToAdd);
    if (!outlet) return;

    if (selectedStops.some((s) => s.outletId === outlet.outletId)) {
      onError("Outlet is already in the route stop sequence.");
      return;
    }

    onStopsChange([
      ...selectedStops,
      {
        outletId: outlet.outletId,
        outletName: outlet.name,
        outletCode: outlet.outletCode,
      },
    ]);
    setSelectedOutletToAdd("");
    onError(null);
  };

  const handleRemoveStop = (outletId: string) => {
    onStopsChange(selectedStops.filter((s) => s.outletId !== outletId));
  };

  const moveStop = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === selectedStops.length - 1) return;

    const newIndex = direction === "up" ? index - 1 : index + 1;
    const updated = [...selectedStops];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);
    onStopsChange(updated);
  };

  return (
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
  );
}
