"use client";

import * as React from "react";
import type { VisitDTO, VisitStatus } from "@/types/field-operations";
import type { OfflineVisitDoc } from "@/types/offline";
import { offlineVisitToDTO } from "@/lib/offline/mappers/dto-mappers";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { useAppSelector } from "@/store/hooks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Clock, Calendar, Loader2, RefreshCw, CheckCircle2 } from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";
import { SrCheckOutDialog } from "@/features/sr-mobile/components/sr-check-out-dialog";

const statusBadgeStyles: Record<VisitStatus, string> = {
  PLANNED: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  IN_PROGRESS: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  COMPLETED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  CANCELLED: "bg-red-500/10 text-red-400 border-red-500/20",
  MISSED: "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

export default function SrVisitsPage() {
  const { db, isReady, triggerSync } = useOfflineSync();
  const { isSyncing } = useAppSelector((s) => s.offline);
  const [visits, setVisits] = React.useState<OfflineVisitDoc[]>([]);
  const [activeTab, setActiveTab] = React.useState<"TODAY" | "ALL">("TODAY");
  const [isLoading, setIsLoading] = React.useState(true);
  const [checkInVisit, setCheckInVisit] = React.useState<VisitDTO | null>(null);
  const [checkOutVisit, setCheckOutVisit] = React.useState<VisitDTO | null>(null);

  React.useEffect(() => {
    if (!db || !isReady) return;
    setIsLoading(false);

    const sub = db.visits.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
      const list = docs
        .map((d) => d.toJSON() as OfflineVisitDoc)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setVisits(list);
    });
    return () => sub.unsubscribe();
  }, [db, isReady]);

  const today = new Date().toISOString().slice(0, 10);
  const visibleVisits = activeTab === "TODAY" ? visits.filter((v) => v.plannedDate === today) : visits;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">Field Visits</h2>
          <p className="text-xs text-slate-400">Local-first visit log & check-in/out queue.</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => void triggerSync()}
          disabled={isSyncing}
          className="text-slate-400 hover:text-white"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
        </Button>
      </div>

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

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
          <p className="text-xs">Loading local visit log...</p>
        </div>
      ) : visibleVisits.length === 0 ? (
        <div className="p-8 text-center bg-slate-900/40 rounded-2xl border border-slate-800/80 my-4">
          <MapPin className="w-10 h-10 mx-auto text-slate-600 mb-2" />
          <p className="font-semibold text-sm text-slate-300">No Visits Recorded</p>
          <p className="text-xs text-slate-500 mt-1">
            Start a visit from Outlets to check in — works online or offline.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleVisits.map((v) => {
            const status = (v.status as VisitStatus) || "PLANNED";
            return (
              <div key={v.visitId} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-white">{v.outletName || "Outlet"}</h3>
                    <div className="text-[11px] text-slate-400 font-mono">{v.outletCode}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {v.localOnly && (
                      <Badge variant="outline" className="text-[10px] bg-indigo-500/10 text-indigo-300 border-indigo-500/30">
                        Local
                      </Badge>
                    )}
                    {v.localDirty && (
                      <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-300 border-amber-500/30">
                        Queued
                      </Badge>
                    )}
                    <Badge variant="outline" className={`text-[10px] ${statusBadgeStyles[status]}`}>
                      {status.replace("_", " ")}
                    </Badge>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> {v.plannedDate}
                  </span>
                  {v.checkInTimestamp && (
                    <span className="flex items-center gap-1 text-emerald-400">
                      <Clock className="w-3 h-3" />{" "}
                      {new Date(v.checkInTimestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                </div>

                {status === "PLANNED" && (
                  <Button
                    size="sm"
                    onClick={() => setCheckInVisit(offlineVisitToDTO(v))}
                    className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-xs font-semibold rounded-xl"
                  >
                    <MapPin className="w-3.5 h-3.5 mr-1.5" /> Check In
                  </Button>
                )}
                {status === "IN_PROGRESS" && (
                  <Button
                    size="sm"
                    onClick={() => setCheckOutVisit(offlineVisitToDTO(v))}
                    className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold rounded-xl"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Check Out
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <SrCheckInDialog
        open={Boolean(checkInVisit)}
        onOpenChange={(open) => !open && setCheckInVisit(null)}
        visit={checkInVisit}
        onSuccess={() => setCheckInVisit(null)}
      />
      <SrCheckOutDialog
        open={Boolean(checkOutVisit)}
        onOpenChange={(open) => !open && setCheckOutVisit(null)}
        visit={checkOutVisit}
        onSuccess={() => setCheckOutVisit(null)}
      />
    </div>
  );
}
