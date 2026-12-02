"use client";

import * as React from "react";
import type { VisitDTO } from "@/types/field-operations";
import type { OfflineOutletDoc } from "@/types/offline";
import { offlineVisitToDTO } from "@/lib/offline/mappers/dto-mappers";
import {
  createOfflineVisit,
  updateOfflineOutletNotes,
} from "@/lib/offline/operations/field-actions";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, Store, Phone, MapPin, Plus, Loader2, Edit3, Check } from "lucide-react";
import { SrCheckInDialog } from "@/features/sr-mobile/components/sr-check-in-dialog";

export default function SrOutletsPage() {
  const { db, user, businessId, isReady, triggerSync } = useOfflineSync();
  const [outlets, setOutlets] = React.useState<OfflineOutletDoc[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [startingId, setStartingId] = React.useState<string | null>(null);
  const [activeCheckInVisit, setActiveCheckInVisit] = React.useState<VisitDTO | null>(null);
  const [editingOutletId, setEditingOutletId] = React.useState<string | null>(null);
  const [editNotes, setEditNotes] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!db || !isReady) return;
    setIsLoading(false);
    const sub = db.outlets.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
      setOutlets(docs.map((d) => d.toJSON() as OfflineOutletDoc));
    });
    return () => sub.unsubscribe();
  }, [db, isReady]);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return outlets;
    return outlets.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.outletCode.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.ownerName.toLowerCase().includes(q)
    );
  }, [outlets, searchQuery]);

  const handleStartVisit = async (outlet: OfflineOutletDoc) => {
    if (!db) return;
    setActionError(null);
    setStartingId(outlet.outletId);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const created = await createOfflineVisit(db, {
        userId: user.id,
        businessId,
        dealershipId: outlet.dealershipId,
        outlet,
        plannedDate: today,
        notes: "Ad-hoc field visit",
      });
      setActiveCheckInVisit(offlineVisitToDTO(created));
      void triggerSync();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not start visit.");
    } finally {
      setStartingId(null);
    }
  };

  const handleSaveNotes = async (outlet: OfflineOutletDoc) => {
    if (!db) return;
    setActionError(null);
    try {
      await updateOfflineOutletNotes(db, {
        userId: user.id,
        outletId: outlet.outletId,
        notes: editNotes.trim(),
      });
      setEditingOutletId(null);
      void triggerSync();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save outlet notes.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h2 className="text-lg font-bold text-white">Outlets Directory</h2>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <Input
            placeholder="Search cached stores, codes, phones..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 h-12 bg-slate-900 border-slate-800 rounded-xl text-sm"
          />
        </div>
      </div>

      {actionError && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
          <p className="text-xs">Loading local outlets...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center bg-slate-900/40 rounded-2xl border border-slate-800/80 my-4">
          <Store className="w-10 h-10 mx-auto text-slate-600 mb-2" />
          <p className="font-semibold text-sm text-slate-300">No Outlets Found</p>
          <p className="text-xs text-slate-500 mt-1">
            {searchQuery
              ? "No cached stores match your search."
              : "Sync while online to cache assigned outlets."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((outlet) => (
            <div key={outlet.outletId} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-white">{outlet.name}</h3>
                  <div className="text-[11px] text-slate-400 font-mono">{outlet.outletCode}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {outlet.localDirty && (
                    <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-300 border-amber-500/30">
                      Queued
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    {outlet.channelType}
                  </Badge>
                </div>
              </div>

              <div className="text-xs text-slate-400 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>{outlet.phone || "No phone"}</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                  <span>{outlet.address || "No address"}</span>
                </div>
              </div>

              {editingOutletId === outlet.outletId ? (
                <div className="space-y-2 pt-1">
                  <Input
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Field notes for this outlet..."
                    className="h-10 bg-slate-950 border-slate-700 text-xs"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => handleSaveNotes(outlet)} className="flex-1 h-9 bg-emerald-600 text-xs">
                      <Check className="w-3.5 h-3.5 mr-1" /> Save Offline
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingOutletId(null)} className="h-9 text-xs">
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => handleStartVisit(outlet)}
                    disabled={startingId === outlet.outletId}
                    className="flex-1 h-10 bg-blue-600 hover:bg-blue-700 text-xs font-semibold rounded-xl"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    {startingId === outlet.outletId ? "Starting..." : "Start Visit"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingOutletId(outlet.outletId);
                      setEditNotes(outlet.notes || "");
                    }}
                    className="h-10 px-3 border-slate-700 text-xs rounded-xl"
                    title="Edit Notes Offline"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <SrCheckInDialog
        open={Boolean(activeCheckInVisit)}
        onOpenChange={(open) => !open && setActiveCheckInVisit(null)}
        visit={activeCheckInVisit}
        onSuccess={() => setActiveCheckInVisit(null)}
      />
    </div>
  );
}
