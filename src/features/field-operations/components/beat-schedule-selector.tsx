"use client";

import * as React from "react";
import { OutletDTO, WeekDay } from "@/types/field-operations";

const ALL_DAYS: WeekDay[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

interface BeatScheduleSelectorProps {
  plannedVisitDays: WeekDay[];
  onToggleDay: (day: WeekDay) => void;
  availableOutlets: OutletDTO[];
  selectedOutletIds: string[];
  onToggleOutlet: (id: string) => void;
}

export function BeatScheduleSelector({
  plannedVisitDays,
  onToggleDay,
  availableOutlets,
  selectedOutletIds,
  onToggleOutlet,
}: BeatScheduleSelectorProps) {
  return (
    <>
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
                onClick={() => onToggleDay(day)}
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
                      onChange={() => onToggleOutlet(outlet.outletId)}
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
    </>
  );
}
