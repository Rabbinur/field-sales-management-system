"use client";

import * as React from "react";
import { BeatDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, RefreshCw, Calendar, Users2, Store, Loader2 } from "lucide-react";
import { CreateBeatDialog } from "./create-beat-dialog";

interface BeatsTabProps {
  dealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
  canManage?: boolean;
}

export function BeatsTab({
  dealershipId,
  dealershipsList = [],
  canManage = true,
}: BeatsTabProps) {
  const [beats, setBeats] = React.useState<BeatDTO[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const pageSize = 12;

  const [searchQuery, setSearchQuery] = React.useState("");
  const [dayFilter, setDayFilter] = React.useState<string>("ALL");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);

  const fetchBeats = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (dayFilter !== "ALL") params.set("day", dayFilter);
      if (dealershipId && dealershipId !== "all") params.set("dealershipId", dealershipId);
      params.set("page", currentPage.toString());
      params.set("limit", pageSize.toString());

      const res = await fetch(`/api/beats?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load beats.");
      }

      setBeats(data.beats || []);
      if (data.pagination) {
        setTotalCount(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err: any) {
      setError(err.message || "Failed to retrieve beats.");
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, statusFilter, dayFilter, dealershipId, currentPage, pageSize]);

  React.useEffect(() => {
    fetchBeats();
  }, [fetchBeats]);

  const handleCreated = (newBeat: BeatDTO) => {
    setBeats((prev) => [newBeat, ...prev]);
    setTotalCount((c) => c + 1);
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 p-4 rounded-xl border border-slate-800">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <Input
              placeholder="Search by beat name, code, description..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 bg-slate-950 border-slate-800"
            />
          </div>

          <select
            value={dayFilter}
            onChange={(e) => {
              setDayFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Days</option>
            <option value="MONDAY">Monday</option>
            <option value="TUESDAY">Tuesday</option>
            <option value="WEDNESDAY">Wednesday</option>
            <option value="THURSDAY">Thursday</option>
            <option value="FRIDAY">Friday</option>
            <option value="SATURDAY">Saturday</option>
            <option value="SUNDAY">Sunday</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchBeats()}
            disabled={isLoading}
            className="text-slate-400 hover:text-white"
            title="Refresh Beats"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {canManage && (
          <Button
            onClick={() => setIsCreateOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Create Beat
          </Button>
        )}
      </div>

      {/* Grid of Beats */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-3" />
          <p className="text-sm">Loading field beats...</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400">
          <p className="font-semibold mb-1">Failed to Load Beats</p>
          <p className="text-xs text-red-300 mb-4">{error}</p>
          <Button variant="outline" size="sm" onClick={() => fetchBeats()}>
            Try Again
          </Button>
        </div>
      ) : beats.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-center">
          <Calendar className="w-12 h-12 text-slate-600 mb-3" />
          <p className="font-medium text-slate-300 mb-1">No Beats Found</p>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            {searchQuery
              ? "No beats matched your search filter criteria."
              : "No field beats have been created in this dealership yet."}
          </p>
          {canManage && !searchQuery && (
            <Button
              onClick={() => setIsCreateOpen(true)}
              size="sm"
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Plus className="w-4 h-4 mr-1" /> Create First Beat
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {beats.map((beat) => (
            <div
              key={beat.beatId}
              className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:border-slate-700 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h4 className="font-semibold text-slate-100 text-base">{beat.name}</h4>
                    <span className="font-mono text-xs bg-slate-800 px-2 py-0.5 rounded text-indigo-400 border border-slate-700/60 inline-block mt-1">
                      {beat.beatCode}
                    </span>
                  </div>
                  <Badge
                    variant={beat.status === "ACTIVE" ? "default" : "destructive"}
                    className={beat.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : ""}
                  >
                    {beat.status}
                  </Badge>
                </div>

                {beat.description && (
                  <p className="text-xs text-slate-400 line-clamp-2 mb-3">
                    {beat.description}
                  </p>
                )}

                {/* Days Badges */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {beat.plannedVisitDays.map((day) => (
                    <span
                      key={day}
                      className="px-2 py-0.5 rounded text-[11px] font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                    >
                      {day.slice(0, 3)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    <strong className="text-slate-200">{beat.outletCount}</strong> Outlets
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users2 className="w-3.5 h-3.5 text-slate-500" />
                  <span className="truncate max-w-[120px]">
                    {beat.assignedSrName || <span className="italic text-slate-600">Unassigned</span>}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-400">
          <div>
            Showing <span className="font-semibold text-white">{beats.length}</span> of{" "}
            <span className="font-semibold text-white">{totalCount}</span> beats
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1 || isLoading}
            >
              Previous
            </Button>
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || isLoading}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <CreateBeatDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSuccess={handleCreated}
        defaultDealershipId={dealershipId}
        dealershipsList={dealershipsList}
      />
    </div>
  );
}
