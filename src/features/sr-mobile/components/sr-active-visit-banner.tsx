"use client";

import * as React from "react";
import { VisitDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";

interface SrActiveVisitBannerProps {
  activeVisit: VisitDTO;
  onCompleteClick: (visit: VisitDTO) => void;
}

export function SrActiveVisitBanner({
  activeVisit,
  onCompleteClick,
}: SrActiveVisitBannerProps) {
  return (
    <div className="p-4 bg-gradient-to-r from-amber-950/60 to-slate-900 border border-amber-500/40 rounded-2xl shadow-lg relative overflow-hidden">
      <div className="flex items-center gap-2 mb-2">
        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping inline-block" />
        <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
          Visit Currently In Progress
        </span>
      </div>

      <h3 className="font-bold text-white text-base">
        {activeVisit.outletName || "Target Outlet"}
      </h3>
      <p className="text-xs text-slate-300 mt-0.5 truncate">
        {activeVisit.outletAddress || activeVisit.outletCode}
      </p>

      <div className="flex items-center justify-between mt-3 pt-3 border-t border-amber-500/20">
        <span className="text-[11px] text-amber-200/80">
          Checked In:{" "}
          {activeVisit.checkIn?.timestamp
            ? new Date(activeVisit.checkIn.timestamp).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "Active"}
        </span>

        <Button
          size="sm"
          onClick={() => onCompleteClick(activeVisit)}
          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-9 px-4 rounded-xl shadow-md"
        >
          Complete Visit
        </Button>
      </div>
    </div>
  );
}
