"use client";

import * as React from "react";
import { Calendar, CheckCircle2, Clock, MapPin } from "lucide-react";

interface SrKpiGridProps {
  metrics: {
    todayPlannedCount: number;
    completedCount: number;
    inProgressCount: number;
    pendingCount: number;
  };
}

export function SrKpiGrid({ metrics }: SrKpiGridProps) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-400">
          <Calendar className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xl font-bold text-white leading-tight">
            {metrics.todayPlannedCount}
          </div>
          <div className="text-[11px] text-slate-400">Today&apos;s Visits</div>
        </div>
      </div>

      <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xl font-bold text-emerald-400 leading-tight">
            {metrics.completedCount}
          </div>
          <div className="text-[11px] text-slate-400">Completed</div>
        </div>
      </div>

      <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-400">
          <Clock className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xl font-bold text-amber-400 leading-tight">
            {metrics.inProgressCount}
          </div>
          <div className="text-[11px] text-slate-400">In Progress</div>
        </div>
      </div>

      <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-slate-800 text-slate-400">
          <MapPin className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xl font-bold text-slate-300 leading-tight">
            {metrics.pendingCount}
          </div>
          <div className="text-[11px] text-slate-400">Pending</div>
        </div>
      </div>
    </div>
  );
}
