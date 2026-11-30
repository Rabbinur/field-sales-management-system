"use client";

import * as React from "react";
import { VisitDTO, VisitStatus } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, RefreshCw, MapPin, Clock, Calendar, Loader2 } from "lucide-react";
import { PlanVisitDialog } from "./plan-visit-dialog";

interface VisitsTabProps {
  dealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
  canManage?: boolean;
}

const statusBadgeStyles: Record<VisitStatus, string> = {
  PLANNED: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  IN_PROGRESS: "bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse",
  COMPLETED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  CANCELLED: "bg-red-500/10 text-red-400 border-red-500/20",
  MISSED: "bg-slate-500/10 text-slate-400 border-slate-500/20",
};

export function VisitsTab({
  dealershipId,
  dealershipsList = [],
  canManage = true,
}: VisitsTabProps) {
  const [visits, setVisits] = React.useState<VisitDTO[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const pageSize = 15;

  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [startDate, setStartDate] = React.useState<string>("");
  const [endDate, setEndDate] = React.useState<string>("");

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [isPlanOpen, setIsPlanOpen] = React.useState(false);

  const fetchVisits = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (dealershipId && dealershipId !== "all") params.set("dealershipId", dealershipId);
      params.set("page", currentPage.toString());
      params.set("limit", pageSize.toString());

      const res = await fetch(`/api/visits?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load field visits.");
      }

      setVisits(data.visits || []);
      if (data.pagination) {
        setTotalCount(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err: any) {
      setError(err.message || "Failed to retrieve field visits.");
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, startDate, endDate, dealershipId, currentPage, pageSize]);

  React.useEffect(() => {
    fetchVisits();
  }, [fetchVisits]);

  const handleCreated = (newVisit: VisitDTO) => {
    setVisits((prev) => [newVisit, ...prev]);
    setTotalCount((c) => c + 1);
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 p-4 rounded-xl border border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="PLANNED">Planned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="MISSED">Missed</option>
          </select>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>From:</span>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-950 border-slate-800 text-xs w-36 h-9"
            />
            <span>To:</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-950 border-slate-800 text-xs w-36 h-9"
            />
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchVisits()}
            disabled={isLoading}
            className="text-slate-400 hover:text-white"
            title="Refresh Visits"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {canManage && (
          <Button
            onClick={() => setIsPlanOpen(true)}
            className="bg-amber-600 hover:bg-amber-700 text-white shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Plan Field Visit
          </Button>
        )}
      </div>

      {/* Visits Table */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-amber-500 mb-3" />
          <p className="text-sm">Loading field visits...</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400">
          <p className="font-semibold mb-1">Failed to Load Visits</p>
          <p className="text-xs text-red-300 mb-4">{error}</p>
          <Button variant="outline" size="sm" onClick={() => fetchVisits()}>
            Try Again
          </Button>
        </div>
      ) : visits.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-center">
          <MapPin className="w-12 h-12 text-slate-600 mb-3" />
          <p className="font-medium text-slate-300 mb-1">No Field Visits Found</p>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            No visits matched the selected date or status filters.
          </p>
          {canManage && (
            <Button
              onClick={() => setIsPlanOpen(true)}
              size="sm"
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              <Plus className="w-4 h-4 mr-1" /> Plan First Visit
            </Button>
          )}
        </div>
      ) : (
        <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-950/70 text-xs uppercase text-slate-400 font-semibold border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Outlet Store</th>
                  <th className="px-4 py-3">Sales Representative</th>
                  <th className="px-4 py-3">Planned Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Check-In / Out</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Outcome & Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visits.map((visit) => (
                  <tr key={visit.visitId} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-white">{visit.outletName || "Outlet"}</div>
                      <div className="text-[11px] text-slate-500">{visit.outletAddress || visit.outletCode}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-xs text-slate-200 font-medium">
                        {visit.srName || "Unknown SR"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 text-xs text-slate-300">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        {visit.plannedDate}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant="outline"
                        className={statusBadgeStyles[visit.status] || ""}
                      >
                        {visit.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      {visit.checkIn ? (
                        <div className="text-xs space-y-0.5">
                          <div className="text-emerald-400 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                            In: {new Date(visit.checkIn.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </div>
                          {visit.checkOut && (
                            <div className="text-blue-400 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />
                              Out: {new Date(visit.checkOut.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-600 italic">Not checked in</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {visit.durationMinutes > 0 ? (
                        <div className="flex items-center gap-1 text-xs text-slate-300">
                          <Clock className="w-3.5 h-3.5 text-slate-500" />
                          <span>{visit.durationMinutes} mins</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="max-w-xs">
                        {visit.outcome && (
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 inline-block mb-1">
                            {visit.outcome.replace(/_/g, " ")}
                          </span>
                        )}
                        {visit.notes ? (
                          <p className="text-xs text-slate-400 truncate">{visit.notes}</p>
                        ) : visit.cancellationReason ? (
                          <p className="text-xs text-red-400 italic">Cancelled: {visit.cancellationReason}</p>
                        ) : (
                          <span className="text-xs text-slate-600 italic">No notes</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800 text-xs text-slate-400">
              <div>
                Showing <span className="font-semibold text-white">{visits.length}</span> of{" "}
                <span className="font-semibold text-white">{totalCount}</span> visits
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
        </div>
      )}

      <PlanVisitDialog
        open={isPlanOpen}
        onOpenChange={setIsPlanOpen}
        onSuccess={handleCreated}
        defaultDealershipId={dealershipId}
        dealershipsList={dealershipsList}
      />
    </div>
  );
}
