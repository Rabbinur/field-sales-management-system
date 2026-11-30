"use client";

import * as React from "react";
import { RouteDTO, BeatDTO } from "@/types/field-operations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Navigation, Store, Loader2 } from "lucide-react";

export default function SrRoutesPage() {
  const [routes, setRoutes] = React.useState<RouteDTO[]>([]);
  const [beats, setBeats] = React.useState<BeatDTO[]>([]);
  const [selectedRoute, setSelectedRoute] = React.useState<RouteDTO | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetchData = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const [routesRes, beatsRes] = await Promise.all([
        fetch("/api/routes?limit=50"),
        fetch("/api/beats?limit=50"),
      ]);

      const [routesData, beatsData] = await Promise.all([
        routesRes.json(),
        beatsRes.json(),
      ]);

      if (routesData.success && Array.isArray(routesData.routes)) {
        setRoutes(routesData.routes);
        if (routesData.routes.length > 0) {
          setSelectedRoute(routesData.routes[0]);
        }
      }

      if (beatsData.success && Array.isArray(beatsData.beats)) {
        setBeats(beatsData.beats);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load routes and beats.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500 mb-3" />
        <p className="text-xs">Loading territory routes...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400 text-xs my-6">
        <p className="font-semibold mb-1">Failed to Load Routes</p>
        <p className="mb-3">{error}</p>
        <Button size="sm" variant="outline" onClick={() => fetchData()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">Assigned Routes & Beats</h2>
        <p className="text-xs text-slate-400">
          Planned route stop sequences for daily territory dispatching.
        </p>
      </div>

      {/* Beats Pill Selector */}
      {beats.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Active Beats ({beats.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {beats.map((beat) => (
              <div
                key={beat.beatId}
                className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl text-xs space-y-1 w-full"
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

      {/* Routes List */}
      <div className="space-y-2 pt-2">
        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Delivery Routes ({routes.length})
        </div>

        {routes.length === 0 ? (
          <div className="p-8 text-center bg-slate-900/40 rounded-2xl border border-slate-800/80">
            <Navigation className="w-10 h-10 mx-auto text-slate-600 mb-2" />
            <p className="font-semibold text-sm text-slate-300">No Routes Mapped</p>
            <p className="text-xs text-slate-500 mt-1">
              Your dealership administrator has not assigned specific sequential routes yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {routes.map((route) => {
              const isSelected = selectedRoute?.routeId === route.routeId;

              return (
                <div
                  key={route.routeId}
                  className={`bg-slate-900 border rounded-2xl p-4 transition-all ${
                    isSelected ? "border-emerald-500/50 shadow-md" : "border-slate-800"
                  }`}
                >
                  <div
                    onClick={() => setSelectedRoute(route)}
                    className="flex items-start justify-between cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-white text-sm">{route.name}</h4>
                        <span className="font-mono text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                          {route.routeCode}
                        </span>
                      </div>
                      {route.description && (
                        <p className="text-xs text-slate-400 mt-0.5">{route.description}</p>
                      )}
                    </div>

                    <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400">
                      {route.outlets.length} Stops
                    </Badge>
                  </div>

                  {/* Stop sequence timeline */}
                  {isSelected && (
                    <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        Ordered Stops Sequence
                      </div>

                      {route.outlets.length === 0 ? (
                        <p className="text-xs text-slate-500 italic">No stops sequenced in this route.</p>
                      ) : (
                        <div className="space-y-2 pl-2 border-l-2 border-emerald-500/30 ml-2">
                          {route.outlets.map((stop, idx) => (
                            <div key={stop.outletId} className="relative pl-4">
                              <span className="absolute -left-[19px] top-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-900 flex items-center justify-center" />
                              <div className="bg-slate-950 p-2 rounded-xl border border-slate-850">
                                <div className="text-xs font-semibold text-white">
                                  Stop {idx + 1}: {stop.stopName || stop.outletName || stop.outletId}
                                </div>
                                {stop.outletCode && (
                                  <div className="text-[10px] text-slate-500 font-mono">
                                    {stop.outletCode}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
