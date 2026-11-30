"use client";

import * as React from "react";
import Link from "next/link";
import { SrDashboardSummaryDTO, VisitDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MapPin,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";
import { SrCheckOutDialog } from "@/features/sr-mobile/components/sr-check-out-dialog";
import { SrActiveVisitBanner } from "@/features/sr-mobile/components/sr-active-visit-banner";
import { SrKpiGrid } from "@/features/sr-mobile/components/sr-kpi-grid";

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

      {/* ACTIVE VISIT CALLOUT BANNER */}
      {summary.activeVisit && (
        <SrActiveVisitBanner
          activeVisit={summary.activeVisit}
          onCompleteClick={setCheckOutVisit}
        />
      )}

      {/* KPI 4-Grid */}
      <SrKpiGrid metrics={summary.metrics} />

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

      {/* Today's Scheduled Visits Header & List */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-blue-400" />
            Today&apos;s Outlet Schedule ({summary.todayVisits.length})
          </h3>
          <Link href="/sr/visits" className="text-xs text-blue-400 hover:underline">
            All Visits
          </Link>
        </div>

        {summary.todayVisits.length === 0 ? (
          <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl text-center space-y-2">
            <Sparkles className="w-8 h-8 mx-auto text-slate-600" />
            <p className="text-xs font-medium text-slate-300">No visits scheduled for today</p>
            <p className="text-[11px] text-slate-500">
              Check back once your dispatch manager assigns planned visits.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {summary.todayVisits.map((visit) => {
              const isPlanned = visit.status === "PLANNED";
              const isInProgress = visit.status === "IN_PROGRESS";
              const isCompleted = visit.status === "COMPLETED";

              return (
                <div
                  key={visit.visitId}
                  className={`p-3.5 bg-slate-900 border rounded-2xl transition-all ${
                    isInProgress
                      ? "border-amber-500/50 bg-amber-950/20"
                      : isCompleted
                      ? "border-slate-800/80 opacity-75"
                      : "border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">
                          {visit.outletName || "Outlet Store"}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-[10px] px-1.5 py-0 uppercase font-bold ${
                            isInProgress
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                              : isCompleted
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                          }`}
                        >
                          {visit.status.replace("_", " ")}
                        </Badge>
                      </div>

                      <p className="text-xs text-slate-400 mt-1 truncate">
                        {visit.outletAddress || visit.outletCode || "No physical address"}
                      </p>

                      {visit.notes && (
                        <p className="text-[11px] text-slate-500 mt-1 italic line-clamp-1">
                          &ldquo;{visit.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      {isPlanned && (
                        <Button
                          size="sm"
                          onClick={() => setCheckInVisit(visit)}
                          className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-8 px-3 rounded-xl"
                        >
                          Check In
                        </Button>
                      )}

                      {isInProgress && (
                        <Button
                          size="sm"
                          onClick={() => setCheckOutVisit(visit)}
                          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-8 px-3 rounded-xl"
                        >
                          Check Out
                        </Button>
                      )}

                      {isCompleted && (
                        <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{visit.durationMinutes}m spent</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Check In Dialog */}
      {checkInVisit && (
        <SrCheckInDialog
          visit={checkInVisit}
          open={!!checkInVisit}
          onOpenChange={(open) => !open && setCheckInVisit(null)}
          onSuccess={handleVisitUpdated}
        />
      )}

      {/* Check Out Dialog */}
      {checkOutVisit && (
        <SrCheckOutDialog
          visit={checkOutVisit}
          open={!!checkOutVisit}
          onOpenChange={(open) => !open && setCheckOutVisit(null)}
          onSuccess={handleVisitUpdated}
        />
      )}
    </div>
  );
}
