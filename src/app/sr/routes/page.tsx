"use client";

import * as React from "react";
import type { OfflineBeatDoc, OfflineRouteDoc } from "@/types/offline";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { Badge } from "@/components/ui/badge";
import { Navigation, Store, Loader2 } from "lucide-react";

export default function SrRoutesPage() {
  const { db, isReady } = useOfflineSync();
  const [routes, setRoutes] = React.useState<OfflineRouteDoc[]>([]);
  const [beats, setBeats] = React.useState<OfflineBeatDoc[]>([]);
  const [selectedRoute, setSelectedRoute] = React.useState<OfflineRouteDoc | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    if (!db || !isReady) return;
    setIsLoading(false);

    const subs = [
      db.routes.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        const list = docs.map((d) => d.toJSON() as OfflineRouteDoc);
        setRoutes(list);
        if (list.length > 0) setSelectedRoute((prev) => prev || list[0]);
      }),
      db.beats.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        setBeats(docs.map((d) => d.toJSON() as OfflineBeatDoc));
      }),
    ];

    return () => subs.forEach((s) => s.unsubscribe());
  }, [db, isReady]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500 mb-3" />
        <p className="text-xs">Loading cached territory routes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">Assigned Routes & Beats</h2>
        <p className="text-xs text-slate-400">
          Locally cached route sequences available offline.
        </p>
      </div>

      {beats.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Active Beats ({beats.length})
          </div>
          <div className="flex flex-col gap-2">
            {beats.map((beat) => (
              <div
                key={beat.beatId}
                className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{beat.name}</span>
                  <span className="font-mono text-[10px] text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                    {beat.beatCode}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Store className="w-3 h-3 text-slate-500" />
                    {beat.outletCount} Outlets
                  </span>
                  <span>•</span>
                  <div className="flex gap-1">
                    {beat.plannedVisitDays.map((d) => (
                      <span key={d} className="text-[10px] text-slate-300">
                        {d.slice(0, 3)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Daily Routes ({routes.length})
        </div>
        {routes.length === 0 ? (
          <div className="p-6 text-center bg-slate-900/50 border border-slate-800 rounded-2xl text-xs text-slate-400">
            No routes cached for this SR yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {routes.map((route) => {
              const isSelected = selectedRoute?.routeId === route.routeId;
              return (
                <button
                  key={route.routeId}
                  type="button"
                  onClick={() => setSelectedRoute(route)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                    isSelected
                      ? "bg-slate-900 border-blue-500/50"
                      : "bg-slate-900/60 border-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Navigation className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold text-sm text-white">{route.name}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {route.stops.length} stops
                    </Badge>
                  </div>
                  {isSelected && route.stops.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-1.5">
                      {route.stops.map((stop) => (
                        <div key={`${stop.sequence}-${stop.outletId}`} className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">
                            {stop.sequence}. {stop.outletName || stop.outletId}
                          </span>
                          {stop.estimatedDurationMinutes ? (
                            <span className="text-[10px] text-slate-500">{stop.estimatedDurationMinutes}m</span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
