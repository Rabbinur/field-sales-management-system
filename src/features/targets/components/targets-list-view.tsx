"use client";

import * as React from "react";
import Link from "next/link";
import { useAppSelector } from "@/store/hooks";
import { useGetTargetsQuery } from "@/redux";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { Plus, Target, RefreshCw } from "lucide-react";

export function TargetsListView() {
  const currentUser = useAppSelector((s) => s.ui.currentUser);
  const canCreate = currentUser?.role === "MOTHER_COMPANY_ADMIN" || currentUser?.role === "DEALERSHIP_ADMIN";

  const [levelFilter, setLevelFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [page, setPage] = React.useState(1);

  const { data, isLoading, error, refetch } = useGetTargetsQuery({
    targetLevel: levelFilter,
    status: statusFilter,
    page,
    limit: 15,
  });

  if (isLoading) return <LoadingState message="Loading targets and achievements..." />;
  if (error || !data?.success) {
    return <ErrorState title="Targets Unavailable" message="Failed to load sales targets." onRetry={() => refetch()} />;
  }

  const targets = data.targets || [];
  const pagination = data.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Target className="w-6 h-6 text-blue-400" />
            Sales & Activity Targets
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Hierarchical targets across Company, Dealership, and Sales Representatives.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
          </Button>
          {canCreate && (
            <Button asChild size="sm" className="bg-blue-600 hover:bg-blue-700">
              <Link href="/targets/new">
                <Plus className="w-4 h-4 mr-1.5" /> New Target
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 bg-slate-900 border border-slate-800 p-3 rounded-xl">
        <select
          value={levelFilter}
          onChange={(e) => { setLevelFilter(e.target.value); setPage(1); }}
          className="h-9 bg-slate-950 border border-slate-800 rounded-lg px-3 text-xs text-slate-200"
        >
          <option value="ALL">All Levels</option>
          <option value="COMPANY">Company</option>
          <option value="DEALERSHIP">Dealership</option>
          <option value="SALES_REPRESENTATIVE">Sales Rep</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="h-9 bg-slate-950 border border-slate-800 rounded-lg px-3 text-xs text-slate-200"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          <option value="DRAFT">Draft</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {targets.length === 0 ? (
        <div className="p-10 text-center bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 text-sm">
          No targets match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {targets.map((t) => {
            const pct = Math.min(100, t.achievement?.achievementPercentage ?? 0);
            return (
              <Link
                key={t.targetId}
                href={`/targets/${t.targetId}`}
                className="block bg-slate-900 border border-slate-800 hover:border-blue-500/40 rounded-2xl p-4 space-y-3 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-400">{t.targetNumber}</div>
                    <h3 className="font-bold text-sm text-white mt-0.5">{t.targetName}</h3>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{t.status}</Badge>
                </div>

                <div className="text-xs text-slate-400 space-y-0.5">
                  <div>{t.targetLevel.replace("_", " ")} • {t.targetMetric.replace(/_/g, " ")}</div>
                  <div>{t.srName || t.dealershipName || "Organization-Wide"}</div>
                  <div className="font-mono text-[11px]">{t.periodStart} → {t.periodEnd}</div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-semibold">
                      {(t.achievement?.achievedValue ?? 0).toLocaleString()} / {t.targetValue.toLocaleString()} {t.unit}
                    </span>
                    <span className="font-bold text-blue-400">
                      {(t.achievement?.achievementPercentage ?? 0).toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-xs text-slate-400">Page {page} of {pagination.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
