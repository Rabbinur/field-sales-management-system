"use client";

import * as React from "react";
import { RouteDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, RefreshCw, Navigation, Users2, Calendar, Loader2 } from "lucide-react";
import { CreateRouteDialog } from "./create-route-dialog";

interface RoutesTabProps {
  dealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
  canManage?: boolean;
}

export function RoutesTab({
  dealershipId,
  dealershipsList = [],
  canManage = true,
}: RoutesTabProps) {
  const [routes, setRoutes] = React.useState<RouteDTO[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const pageSize = 12;

  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);

  const fetchRoutes = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (dealershipId && dealershipId !== "all") params.set("dealershipId", dealershipId);
      params.set("page", currentPage.toString());
      params.set("limit", pageSize.toString());

      const res = await fetch(`/api/routes?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load routes.");
      }

      setRoutes(data.routes || []);
      if (data.pagination) {
        setTotalCount(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err: any) {
      setError(err.message || "Failed to retrieve routes.");
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, statusFilter, dealershipId, currentPage, pageSize]);

  React.useEffect(() => {
    fetchRoutes();
  }, [fetchRoutes]);

  const handleCreated = (newRoute: RouteDTO) => {
    setRoutes((prev) => [newRoute, ...prev]);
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
              placeholder="Search by route name, code, description..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 bg-slate-950 border-slate-800"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchRoutes()}
            disabled={isLoading}
            className="text-slate-400 hover:text-white"
            title="Refresh Routes"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {canManage && (
          <Button
            onClick={() => setIsCreateOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Create Route
          </Button>
        )}
      </div>

      {/* Grid of Routes */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-500 mb-3" />
          <p className="text-sm">Loading field routes...</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400">
          <p className="font-semibold mb-1">Failed to Load Routes</p>
          <p className="text-xs text-red-300 mb-4">{error}</p>
          <Button variant="outline" size="sm" onClick={() => fetchRoutes()}>
            Try Again
          </Button>
        </div>
      ) : routes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-center">
          <Navigation className="w-12 h-12 text-slate-600 mb-3" />
          <p className="font-medium text-slate-300 mb-1">No Routes Found</p>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            {searchQuery
              ? "No routes matched your search criteria."
              : "No field dispatch routes have been mapped in this dealership yet."}
          </p>
          {canManage && !searchQuery && (
            <Button
              onClick={() => setIsCreateOpen(true)}
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-4 h-4 mr-1" /> Create First Route
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {routes.map((route) => (
            <div
              key={route.routeId}
              className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:border-slate-700 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h4 className="font-semibold text-slate-100 text-base">{route.name}</h4>
                    <span className="font-mono text-xs bg-slate-800 px-2 py-0.5 rounded text-emerald-400 border border-slate-700/60 inline-block mt-1">
                      {route.routeCode}
                    </span>
                  </div>
                  <Badge
                    variant={route.status === "ACTIVE" ? "default" : "destructive"}
                    className={route.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : ""}
                  >
                    {route.status}
                  </Badge>
                </div>

                {route.description && (
                  <p className="text-xs text-slate-400 line-clamp-2 mb-3">
                    {route.description}
                  </p>
                )}

                {/* Associated Beat */}
                {route.beatName && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-3 bg-slate-950 p-2 rounded-lg border border-slate-850">
                    <Calendar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span>Beat: <strong className="text-slate-200">{route.beatName}</strong></span>
                  </div>
                )}

                {/* Stops Timeline Preview */}
                <div className="mb-3">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Sequence ({route.outlets.length} Stops)
                  </div>
                  {route.outlets.length === 0 ? (
                    <p className="text-xs text-slate-600 italic">No stops added to route</p>
                  ) : (
                    <div className="space-y-1">
                      {route.outlets.slice(0, 3).map((stop, idx) => (
                        <div key={stop.outletId} className="flex items-center gap-2 text-xs text-slate-300">
                          <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] flex items-center justify-center font-bold">
                            {idx + 1}
                          </span>
                          <span className="truncate">{stop.stopName || stop.outletName || stop.outletId}</span>
                        </div>
                      ))}
                      {route.outlets.length > 3 && (
                        <p className="text-[11px] text-slate-500 pl-6">
                          +{route.outlets.length - 3} more stops
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-1.5">
                  <Users2 className="w-3.5 h-3.5 text-slate-500" />
                  <span className="truncate max-w-[140px]">
                    {route.assignedSrName || <span className="italic text-slate-600">Unassigned</span>}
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
            Showing <span className="font-semibold text-white">{routes.length}</span> of{" "}
            <span className="font-semibold text-white">{totalCount}</span> routes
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

      <CreateRouteDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSuccess={handleCreated}
        defaultDealershipId={dealershipId}
        dealershipsList={dealershipsList}
      />
    </div>
  );
}
