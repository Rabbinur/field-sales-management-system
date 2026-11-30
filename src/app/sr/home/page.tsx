"use client";

import * as React from "react";
import Link from "next/link";
import { SrDashboardSummaryDTO, VisitDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  Calendar,
  ChevronRight,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";
import { SrCheckOutDialog } from "@/features/sr-mobile/components/sr-check-out-dialog";

export default function SrHomePage() {
  const [summary, setSummary] = React.useState<SrDashboardSummaryDTO | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Dialog states
  const [checkInVisit, setCheckInVisit] = React.useState<VisitDTO | null>(null);
  const [checkOutVisit, setCheckOutVisit] = React.useState<VisitDTO | null>(null);

  const fetchSummary = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/sr/dashboard");
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load SR dashboard.");
      }

      setSummary(data.summary);
    } catch (err: any) {
      setError(err.message || "Failed to retrieve field operations summary.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleVisitUpdated = () => {
    fetchSummary();
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
        <p className="text-xs">Loading today&apos;s field schedule...</p>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="p-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-center text-red-400 my-8">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 text-red-400" />
        <p className="font-semibold text-sm mb-1">Failed to Load Schedule</p>
        <p className="text-xs text-red-300 mb-4">{error || "Could not retrieve summary."}</p>
        <Button size="sm" variant="outline" onClick={() => fetchSummary()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-850 p-4 rounded-2xl border border-slate-800 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[11px] font-medium text-blue-400 uppercase tracking-wider">
              Field Representative
            </span>
            <h2 className="text-lg font-bold text-white mt-0.5">
              Hello, {summary.srName.split(" ")[0]} 👋
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {summary.dealershipName || "Assigned Distribution Hub"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchSummary()}
            className="text-slate-400 hover:text-white shrink-0 -mr-1 -mt-1"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* ACTIVE VISIT CALLOUT BANNER (If Visit in progress) */}
      {summary.activeVisit && (
        <div className="p-4 bg-gradient-to-r from-amber-950/60 to-slate-900 border border-amber-500/40 rounded-2xl shadow-lg relative overflow-hidden">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping inline-block" />
            <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
              Visit Currently In Progress
            </span>
          </div>

          <h3 className="font-bold text-white text-base">
            {summary.activeVisit.outletName || "Target Outlet"}
          </h3>
          <p className="text-xs text-slate-300 mt-0.5 truncate">
            {summary.activeVisit.outletAddress || summary.activeVisit.outletCode}
          </p>

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-amber-500/20">
            <span className="text-[11px] text-amber-200/80">
              Checked In:{" "}
              {summary.activeVisit.checkIn?.timestamp
                ? new Date(summary.activeVisit.checkIn.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Active"}
            </span>

            <Button
              size="sm"
              onClick={() => setCheckOutVisit(summary.activeVisit)}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-9 px-4 rounded-xl shadow-md"
            >
              Complete Visit
            </Button>
          </div>
        </div>
      )}

      {/* KPI 4-Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-bold text-white leading-tight">
              {summary.metrics.todayPlannedCount}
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
              {summary.metrics.completedCount}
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
              {summary.metrics.inProgressCount}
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
              {summary.metrics.pendingCount}
            </div>
            <div className="text-[11px] text-slate-400">Pending</div>
          </div>
        </div>
      </div>

      {/* Assigned Beats Quick Pills */}
      {summary.assignedBeats.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Assigned Beats
          </div>
          <div className="flex flex-wrap gap-2">
            {summary.assignedBeats.map((beat) => (
              <div
                key={beat.beatId}
                className="bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-xs flex items-center gap-2"
              >
                <span className="font-medium text-slate-200">{beat.name}</span>
                <span className="text-[11px] text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                  {beat.outletCount} Outlets
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Today's Planned Visits List */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Today&apos;s Visit Schedule</h3>
          <Link
            href="/sr/visits"
            className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-0.5"
          >
            View All <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {summary.todayVisits.length === 0 ? (
          <div className="p-6 bg-slate-900/60 border border-slate-800/80 rounded-2xl text-center my-2">
            <Sparkles className="w-8 h-8 mx-auto text-slate-600 mb-2" />
            <p className="text-sm font-medium text-slate-300">No Visits Scheduled Today</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Your itinerary for today is clear. You can browse registered outlets to initiate field calls.
            </p>
            <Link href="/sr/outlets" className="inline-block mt-3">
              <Button size="sm" variant="outline" className="text-xs">
                Browse Outlets
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {summary.todayVisits.map((visit) => {
              const isCompleted = visit.status === "COMPLETED";
              const isInProgress = visit.status === "IN_PROGRESS";
              const isPlanned = visit.status === "PLANNED";

              return (
                <div
                  key={visit.visitId}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isInProgress
                      ? "bg-slate-900 border-amber-500/40"
                      : isCompleted
                      ? "bg-slate-900/50 border-slate-800/60 opacity-80"
                      : "bg-slate-900 border-slate-800"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-sm text-white truncate">
                          {visit.outletName || "Outlet"}
                        </h4>
                        <span className="font-mono text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                          {visit.outletCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 truncate">
                        {visit.outletAddress || "Address on file"}
                      </p>
                    </div>

                    <Badge
                      variant="outline"
                      className={`text-[10px] shrink-0 ${
                        isCompleted
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : isInProgress
                          ? "bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse"
                          : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                      }`}
                    >
                      {visit.status.replace("_", " ")}
                    </Badge>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-800/80">
                    <div className="text-[11px] text-slate-400">
                      {isCompleted ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Done in {visit.durationMinutes}m
                        </span>
                      ) : isInProgress ? (
                        <span className="text-amber-400 font-medium">In Progress...</span>
                      ) : (
                        <span>Planned Call</span>
                      )}
                    </div>

                    {isPlanned && (
                      <Button
                        size="sm"
                        onClick={() => setCheckInVisit(visit)}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-8 px-3 rounded-lg"
                      >
                        Check In
                      </Button>
                    )}

                    {isInProgress && (
                      <Button
                        size="sm"
                        onClick={() => setCheckOutVisit(visit)}
                        className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-8 px-3 rounded-lg"
                      >
                        Complete
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Check-in Dialog */}
      <SrCheckInDialog
        open={!!checkInVisit}
        onOpenChange={(open) => !open && setCheckInVisit(null)}
        visit={checkInVisit}
        onSuccess={handleVisitUpdated}
      />

      {/* Check-out Dialog */}
      <SrCheckOutDialog
        open={!!checkOutVisit}
        onOpenChange={(open) => !open && setCheckOutVisit(null)}
        visit={checkOutVisit}
        onSuccess={handleVisitUpdated}
      />
    </div>
  );
}
