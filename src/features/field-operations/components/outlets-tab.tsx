"use client";

import * as React from "react";
import { OutletDTO } from "@/types/field-operations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, RefreshCw, Store, Phone, MapPin, Edit3, Loader2 } from "lucide-react";
import { CreateOutletDialog } from "./create-outlet-dialog";
import { EditOutletDialog } from "./edit-outlet-dialog";

interface OutletsTabProps {
  dealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
  canManage?: boolean;
}

export function OutletsTab({
  dealershipId,
  dealershipsList = [],
  canManage = true,
}: OutletsTabProps) {
  const [outlets, setOutlets] = React.useState<OutletDTO[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const pageSize = 15;

  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Dialogs
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [editingOutlet, setEditingOutlet] = React.useState<OutletDTO | null>(null);

  const fetchOutlets = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (dealershipId && dealershipId !== "all") params.set("dealershipId", dealershipId);
      params.set("page", currentPage.toString());
      params.set("limit", pageSize.toString());

      const res = await fetch(`/api/outlets?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load outlets.");
      }

      setOutlets(data.outlets || []);
      if (data.pagination) {
        setTotalCount(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (err: any) {
      setError(err.message || "Failed to retrieve outlets.");
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, statusFilter, dealershipId, currentPage, pageSize]);

  React.useEffect(() => {
    fetchOutlets();
  }, [fetchOutlets]);

  const handleCreated = (newOutlet: OutletDTO) => {
    setOutlets((prev) => [newOutlet, ...prev]);
    setTotalCount((c) => c + 1);
  };

  const handleUpdated = (updated: OutletDTO) => {
    setOutlets((prev) => prev.map((o) => (o.outletId === updated.outletId ? updated : o)));
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900 p-4 rounded-xl border border-slate-800">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <Input
              placeholder="Search by outlet name, code, owner, phone..."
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
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => fetchOutlets()}
            disabled={isLoading}
            className="text-slate-400 hover:text-white"
            title="Refresh Outlets"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {canManage && (
          <Button
            onClick={() => setIsCreateOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Register Outlet
          </Button>
        )}
      </div>

      {/* Content Table / States */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-3" />
          <p className="text-sm">Loading registered outlets...</p>
        </div>
      ) : error ? (
        <div className="p-6 bg-red-500/10 border border-red-500/20 rounded-xl text-center text-red-400">
          <p className="font-semibold mb-1">Failed to Load Outlets</p>
          <p className="text-xs text-red-300 mb-4">{error}</p>
          <Button variant="outline" size="sm" onClick={() => fetchOutlets()}>
            Try Again
          </Button>
        </div>
      ) : outlets.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-slate-900/50 rounded-xl border border-slate-800 text-center">
          <Store className="w-12 h-12 text-slate-600 mb-3" />
          <p className="font-medium text-slate-300 mb-1">No Outlets Found</p>
          <p className="text-xs text-slate-500 max-w-sm mb-4">
            {searchQuery
              ? "No outlets matched your search filter criteria."
              : "No customer retail stores have been registered in this dealership yet."}
          </p>
          {canManage && !searchQuery && (
            <Button
              onClick={() => setIsCreateOpen(true)}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Plus className="w-4 h-4 mr-1" /> Register First Outlet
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
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Contact & Phone</th>
                  <th className="px-4 py-3">Address</th>
                  <th className="px-4 py-3">Assigned SR</th>
                  <th className="px-4 py-3">Status</th>
                  {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {outlets.map((outlet) => (
                  <tr key={outlet.outletId} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-white">{outlet.name}</div>
                      {outlet.email && <div className="text-[11px] text-slate-500">{outlet.email}</div>}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-xs bg-slate-800 px-2 py-0.5 rounded text-blue-400 border border-slate-700/60">
                        {outlet.outletCode}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-slate-200 font-medium text-xs">{outlet.ownerName}</div>
                      <div className="text-slate-400 text-xs flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-slate-500" />
                        {outlet.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-slate-300 text-xs flex items-start gap-1 max-w-xs truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                        <span className="truncate">{outlet.address}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {outlet.assignedSrName ? (
                        <span className="text-xs text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded font-medium border border-indigo-500/20">
                          {outlet.assignedSrName}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={outlet.status === "ACTIVE" ? "default" : "destructive"}
                        className={outlet.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : ""}
                      >
                        {outlet.status}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingOutlet(outlet)}
                          className="text-slate-400 hover:text-white"
                        >
                          <Edit3 className="w-4 h-4 mr-1" /> Edit
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800 text-xs text-slate-400">
            <div>
              Showing <span className="font-semibold text-white">{outlets.length}</span> of{" "}
              <span className="font-semibold text-white">{totalCount}</span> outlets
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
        </div>
      )}

      {/* Dialogs */}
      <CreateOutletDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSuccess={handleCreated}
        defaultDealershipId={dealershipId}
        dealershipsList={dealershipsList}
      />

      <EditOutletDialog
        open={!!editingOutlet}
        onOpenChange={(open) => !open && setEditingOutlet(null)}
        outlet={editingOutlet}
        onSuccess={handleUpdated}
      />
    </div>
  );
}
