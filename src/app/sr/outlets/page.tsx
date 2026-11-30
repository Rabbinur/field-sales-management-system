"use client";

import * as React from "react";
import { OutletDTO, VisitDTO } from "@/types/field-operations";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, Store, Phone, MapPin, Plus, Loader2, RefreshCw } from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";

export default function SrOutletsPage() {
  const [outlets, setOutlets] = React.useState<OutletDTO[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [startingVisitOutlet, setStartingVisitOutlet] = React.useState<OutletDTO | null>(null);
  const [activeCheckInVisit, setActiveCheckInVisit] = React.useState<VisitDTO | null>(null);
  const [isStartingVisit, setIsStartingVisit] = React.useState(false);

  const fetchOutlets = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      params.set("limit", "50");

      const res = await fetch(`/api/outlets?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load outlets.");
      }

      setOutlets(data.outlets || []);
    } catch (err: any) {
      setError(err.message || "Could not retrieve outlets.");
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery]);

  React.useEffect(() => {
    fetchOutlets();
  }, [fetchOutlets]);

  const handleStartVisit = async (outlet: OutletDTO) => {
    setStartingVisitOutlet(outlet);
    setIsStartingVisit(true);

    try {
      // Create a planned visit for today then open check-in modal
      const today = new Date().toISOString().slice(0, 10);
      const res = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletId: outlet.outletId,
          dealershipId: outlet.dealershipId,
          srId: outlet.assignedSrId || "self",
          plannedDate: today,
          notes: "Ad-hoc field visit",
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to initiate visit.");
      }

      setActiveCheckInVisit(data.visit);
    } catch (err: any) {
      alert(err.message || "Failed to initiate visit.");
    } finally {
      setIsStartingVisit(false);
      setStartingVisitOutlet(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search Header */}
      <div className="space-y-2">
        <h2 className="text-lg font-bold text-white">Outlets Directory</h2>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <Input
            placeholder="Search stores, codes, phones..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 h-12 bg-slate-900 border-slate-800 rounded-xl text-sm"
          />
        </div>
      </div>

      {/* Outlet Cards */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
          <p className="text-xs">Loading retail outlets...</p>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400 text-xs">
          <p className="font-semibold mb-1">Failed to Load Outlets</p>
          <p className="mb-3">{error}</p>
          <Button size="sm" variant="outline" onClick={() => fetchOutlets()}>
            Retry
          </Button>
        </div>
      ) : outlets.length === 0 ? (
        <div className="p-8 text-center bg-slate-900/40 rounded-2xl border border-slate-800/80 my-4">
          <Store className="w-10 h-10 mx-auto text-slate-600 mb-2" />
          <p className="font-semibold text-sm text-slate-300">No Outlets Found</p>
          <p className="text-xs text-slate-500 mt-1">
            {searchQuery
              ? "No stores match your search keyword."
              : "No outlets are currently assigned to your territory."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>{outlets.length} Stores Available</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => fetchOutlets()}
              className="h-7 text-xs text-slate-400 hover:text-white"
            >
              <RefreshCw className="w-3 h-3 mr-1" /> Refresh
            </Button>
          </div>

          {outlets.map((outlet) => (
            <div
              key={outlet.outletId}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm space-y-3 hover:border-slate-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-white text-base">{outlet.name}</h3>
                    <span className="font-mono text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded">
                      {outlet.outletCode}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 font-medium mt-0.5">
                    Proprietor: {outlet.ownerName}
                  </div>
                </div>

                <Badge
                  variant={outlet.status === "ACTIVE" ? "default" : "destructive"}
                  className={outlet.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-400 text-[10px]" : "text-[10px]"}
                >
                  {outlet.status}
                </Badge>
              </div>

              {/* Contact & Address */}
              <div className="space-y-1.5 text-xs text-slate-400 bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                <a
                  href={`tel:${outlet.phone}`}
                  className="flex items-center gap-2 text-slate-300 hover:text-blue-400"
                >
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>{outlet.phone}</span>
                </a>
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                  <span className="text-slate-400 text-[11px] leading-tight">{outlet.address}</span>
                </div>
              </div>

              {/* Primary Action Button */}
              <Button
                onClick={() => handleStartVisit(outlet)}
                disabled={isStartingVisit && startingVisitOutlet?.outletId === outlet.outletId}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-10 rounded-xl"
              >
                {isStartingVisit && startingVisitOutlet?.outletId === outlet.outletId ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 mr-1.5" /> Start Visit
                  </>
                )}
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Check-in dialog if visit initiated */}
      <SrCheckInDialog
        open={!!activeCheckInVisit}
        onOpenChange={(open) => !open && setActiveCheckInVisit(null)}
        visit={activeCheckInVisit}
        onSuccess={() => {
          setActiveCheckInVisit(null);
        }}
      />
    </div>
  );
}
