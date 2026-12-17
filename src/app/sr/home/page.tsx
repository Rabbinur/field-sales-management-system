"use client";

import * as React from "react";
import Link from "next/link";
import type { VisitDTO } from "@/types/field-operations";
import type { OfflineBeatDoc, OfflineContextDoc, OfflineVisitDoc } from "@/types/offline";
import { offlineVisitToDTO } from "@/lib/offline/mappers/dto-mappers";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { useAppSelector } from "@/store/hooks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, CheckCircle2, Loader2, RefreshCw, Sparkles, Navigation, ShoppingBag, Banknote } from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";
import { SrCheckOutDialog } from "@/features/sr-mobile/components/sr-check-out-dialog";
import { SrActiveVisitBanner } from "@/features/sr-mobile/components/sr-active-visit-banner";
import { SrKpiGrid } from "@/features/sr-mobile/components/sr-kpi-grid";
import { SrTargetsCard } from "@/features/sr-mobile/components/sr-targets-card";

export default function SrHomePage() {
  const { db, user, isReady, triggerSync } = useOfflineSync();
  const { pendingCount, lastSyncAt, isSyncing, connectivity } = useAppSelector((s) => s.offline);

  const [contextDoc, setContextDoc] = React.useState<OfflineContextDoc | null>(null);
  const [beats, setBeats] = React.useState<OfflineBeatDoc[]>([]);
  const [visits, setVisits] = React.useState<OfflineVisitDoc[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [checkInVisit, setCheckInVisit] = React.useState<VisitDTO | null>(null);
  const [checkOutVisit, setCheckOutVisit] = React.useState<VisitDTO | null>(null);

  React.useEffect(() => {
    if (!db || !isReady) return;
    setIsLoading(false);

    const subs = [
      db.sr_context.findOne(user.id).$.subscribe((doc) => {
        setContextDoc(doc ? (doc.toJSON() as OfflineContextDoc) : null);
      }),
      db.beats.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        setBeats(docs.map((d) => d.toJSON() as OfflineBeatDoc));
      }),
      db.visits.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        setVisits(docs.map((d) => d.toJSON() as OfflineVisitDoc));
      }),
    ];

    return () => subs.forEach((s) => s.unsubscribe());
  }, [db, isReady, user.id]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayVisits = visits.filter((v) => v.plannedDate === todayStr);
  const activeVisitDoc = visits.find((v) => v.status === "IN_PROGRESS") || null;
  const completedToday = todayVisits.filter((v) => v.status === "COMPLETED").length;
  const plannedToday = todayVisits.filter((v) => v.status === "PLANNED" || v.status === "IN_PROGRESS").length;

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
        <p className="text-xs">Opening local RxDB workspace...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-xs">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-300">
                Offline-first SR workspace
              </span>
            </div>
            <h2 className="text-lg font-semibold text-white mt-1">
              {contextDoc?.dealershipName || "Assigned Distribution Hub"}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              SR: {contextDoc?.srName || user.name}
            </p>
            <p className="text-[10px] text-slate-500 mt-1">
              {lastSyncAt
                ? `Last synced: ${new Date(lastSyncAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : connectivity === "OFFLINE"
                ? "Working from local device cache"
                : "Initial sync in progress..."}
              {pendingCount > 0 ? ` • ${pendingCount} queued` : ""}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void triggerSync()}
            disabled={isSyncing}
            className="text-slate-400 hover:text-white shrink-0 -mr-1 -mt-1"
            title="Sync Now"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin text-blue-400" : ""}`} />
          </Button>
        </div>
      </div>

      {activeVisitDoc && (
        <SrActiveVisitBanner
          activeVisit={offlineVisitToDTO(activeVisitDoc)}
          onCompleteClick={setCheckOutVisit}
        />
      )}

      <SrKpiGrid
        metrics={{
          todayPlannedCount: todayVisits.length,
          completedCount: completedToday,
          inProgressCount: todayVisits.filter((v) => v.status === "IN_PROGRESS").length,
          pendingCount: plannedToday,
        }}
      />

      <SrTargetsCard />

      <div className="grid grid-cols-2 gap-2.5">
        <Link
          href="/sr/orders"
          className="bg-slate-900 border border-slate-800 hover:border-blue-500/40 rounded-xl p-3 flex items-center gap-2.5 transition-colors"
        >
          <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">Capture Order</div>
            <div className="text-[10px] text-slate-400">Works offline</div>
          </div>
        </Link>
        <Link
          href="/sr/collections"
          className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-3 flex items-center gap-2.5 transition-colors"
        >
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
            <Banknote className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">Cash Collection</div>
            <div className="text-[10px] text-slate-400">Offline receipt</div>
          </div>
        </Link>
        <Link
          href="/sr/routes"
          className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-3 flex items-center gap-2.5 transition-colors col-span-2"
        >
          <div className="p-2 rounded-lg bg-slate-800 text-slate-300">
            <Navigation className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">Routes & Beats</div>
            <div className="text-[10px] text-slate-400">{beats.length} beats cached</div>
          </div>
        </Link>
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-blue-400" />
            Today&apos;s Outlet Schedule ({todayVisits.length})
          </h3>
          <Link href="/sr/visits" className="text-xs text-blue-400 hover:underline">
            All Visits
          </Link>
        </div>

        {todayVisits.length === 0 ? (
          <div className="p-6 text-center bg-slate-900/50 border border-slate-800 rounded-2xl">
            <Sparkles className="w-7 h-7 mx-auto text-slate-600 mb-2" />
            <p className="text-xs font-semibold text-slate-300">No Visits Planned Today</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Start an ad-hoc visit from the Outlets tab — even offline.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayVisits.map((v) => (
              <div key={v.visitId} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-white">{v.outletName || "Outlet"}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{v.outletCode}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {v.localDirty && (
                      <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-300 border-amber-500/30">
                        Queued
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px]">
                      {v.status.replace("_", " ")}
                    </Badge>
                  </div>
                </div>
                {v.status === "PLANNED" && (
                  <Button
                    size="sm"
                    onClick={() => setCheckInVisit(offlineVisitToDTO(v))}
                    className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-xs font-semibold rounded-lg"
                  >
                    <MapPin className="w-3.5 h-3.5 mr-1.5" />
                    Check In
                  </Button>
                )}
                {v.status === "IN_PROGRESS" && (
                  <Button
                    size="sm"
                    onClick={() => setCheckOutVisit(offlineVisitToDTO(v))}
                    className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    Check Out
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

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
