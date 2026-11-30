"use client";

import * as React from "react";
import { VisitDTO, VisitStatus } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Clock, Calendar, Loader2, RefreshCw } from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";
import { SrCheckOutDialog } from "@/features/sr-mobile/components/sr-check-out-dialog";

const statusBadgeStyles: Record<VisitStatus, string> = {
  PLANNED: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  IN_PROGRESS: "bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse",
  COMPLETED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  CANCELLED: "bg-red-500/10 text-red-400 border-red-500/20",
  MISSED: "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

export default function SrVisitsPage() {
  const [visits, setVisits] = React.useState<VisitDTO[]>([]);
  const [activeTab, setActiveTab] = React.useState<"TODAY" | "ALL">("TODAY");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [checkInVisit, setCheckInVisit] = React.useState<VisitDTO | null>(null);
  const [checkOutVisit, setCheckOutVisit] = React.useState<VisitDTO | null>(null);

  const fetchVisits = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const today = new Date().toISOString().slice(0, 10);
      const params = new URLSearchParams();
      if (activeTab === "TODAY") {
        params.set("startDate", today);
        params.set("endDate", today);
      }
      params.set("limit", "50");

      const res = await fetch(`/api/visits?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load visits.");
      }

      setVisits(data.visits || []);
    } catch (err: any) {
      setError(err.message || "Failed to retrieve visits.");
    } finally {
      setIsLoading(false);
    }
  }, [activeTab]);

  React.useEffect(() => {
    fetchVisits();
  }, [fetchVisits]);

  const handleVisitUpdated = () => {
    fetchVisits();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Field Visits</h2>
          <p className="text-xs text-slate-400">Track and manage customer visits.</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => fetchVisits()}
          disabled={isLoading}
          className="text-slate-400 hover:text-white"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
        <button
          onClick={() => setActiveTab("TODAY")}
          className={`flex-1 py-2 rounded-lg font-semibold transition-colors ${
            activeTab === "TODAY" ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white"
          }`}
        >
          Today&apos;s Calls
        </button>
        <button
          onClick={() => setActiveTab("ALL")}
          className={`flex-1 py-2 rounded-lg font-semibold transition-colors ${
            activeTab === "ALL" ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white"
          }`}
        >
          Visit History
        </button>
      </div>

      {/* Visits List */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
          <p className="text-xs">Loading visit log...</p>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400 text-xs my-4">
          <p className="font-semibold mb-1">Failed to Load Visits</p>
          <p className="mb-3">{error}</p>
          <Button size="sm" variant="outline" onClick={() => fetchVisits()}>
            Retry
          </Button>
        </div>
      ) : visits.length === 0 ? (
        <div className="p-8 text-center bg-slate-900/40 rounded-2xl border border-slate-800/80 my-4">
          <MapPin className="w-10 h-10 mx-auto text-slate-600 mb-2" />
          <p className="font-semibold text-sm text-slate-300">No Visits Recorded</p>
          <p className="text-xs text-slate-500 mt-1">
            {activeTab === "TODAY"
              ? "You have no scheduled calls for today."
              : "No past field visits found in your history log."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visits.map((visit) => {
            const isInProgress = visit.status === "IN_PROGRESS";
            const isPlanned = visit.status === "PLANNED";

            return (
              <div
                key={visit.visitId}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-white text-base">{visit.outletName || "Outlet"}</h3>
                    <div className="text-xs text-slate-400 mt-0.5 truncate">
                      {visit.outletAddress || visit.outletCode}
                    </div>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${statusBadgeStyles[visit.status]}`}>
                    {visit.status.replace("_", " ")}
                  </Badge>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-850 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {visit.plannedDate}
                    </span>
                    {visit.durationMinutes > 0 && (
                      <span className="flex items-center gap-1 text-slate-300">
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        {visit.durationMinutes} mins
                      </span>
                    )}
                  </div>

                  {visit.outcome && (
                    <div className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 inline-block">
                      Outcome: {visit.outcome.replace(/_/g, " ")}
                    </div>
                  )}

                  {visit.notes && (
                    <div className="text-[11px] text-slate-300 italic pt-1 border-t border-slate-900">
                      &quot;{visit.notes}&quot;
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                {isPlanned && (
                  <Button
                    onClick={() => setCheckInVisit(visit)}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-10 rounded-xl"
                  >
                    Check In to Outlet
                  </Button>
                )}

                {isInProgress && (
                  <Button
                    onClick={() => setCheckOutVisit(visit)}
                    className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-10 rounded-xl shadow-md"
                  >
                    Complete & Check Out
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <SrCheckInDialog
        open={!!checkInVisit}
        onOpenChange={(open) => !open && setCheckInVisit(null)}
        visit={checkInVisit}
        onSuccess={handleVisitUpdated}
      />

      <SrCheckOutDialog
        open={!!checkOutVisit}
        onOpenChange={(open) => !open && setCheckOutVisit(null)}
        visit={checkOutVisit}
        onSuccess={handleVisitUpdated}
      />
    </div>
  );
}
