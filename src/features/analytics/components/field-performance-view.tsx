"use client";

import * as React from "react";
import { useGetVisitAnalyticsQuery } from "@/redux";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { AnalyticsFiltersBar } from "./analytics-filters-bar";
import { ComparisonBarList } from "./analytics-charts";

export function FieldPerformanceView() {
  const [startDate, setStartDate] = React.useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [endDate, setEndDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [dealershipId, setDealershipId] = React.useState("ALL");

  const { data, isLoading, error, refetch } = useGetVisitAnalyticsQuery({
    startDate,
    endDate,
    dealershipId,
  });

  if (isLoading) return <LoadingState message="Loading field visit analytics..." />;
  if (error || !data?.success) {
    return <ErrorState title="Visit Analytics Unavailable" message="Failed to load visit analytics." onRetry={() => refetch()} />;
  }

  const v = data.data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Field Activity & Visit Analytics</h1>
      <AnalyticsFiltersBar
        startDate={startDate}
        endDate={endDate}
        dealershipId={dealershipId}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onDealershipChange={setDealershipId}
        onRefresh={() => refetch()}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Visit Completion Rate</div>
          <div className="text-2xl font-bold text-white mt-1">{v.visitCompletionRate.toFixed(1)}%</div>
          <div className="text-[11px] text-slate-500">{v.completedVisits} of {v.totalVisits} visits</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Outlet Coverage</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{v.outletCoveragePercentage.toFixed(1)}%</div>
          <div className="text-[11px] text-slate-500">{v.uniqueOutletsVisited} / {v.totalAssignedOutlets} active outlets</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Check-Ins / Check-Outs</div>
          <div className="text-2xl font-bold text-blue-400 mt-1">{v.checkInCount} / {v.checkOutCount}</div>
          <div className="text-[11px] text-slate-500">Cancelled: {v.cancelledVisits} • Missed: {v.missedVisits}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400">Avg Visit Duration</div>
          <div className="text-2xl font-bold text-white mt-1">{v.averageVisitDurationMinutes.toFixed(1)} min</div>
          <div className="text-[11px] text-slate-500">From completed check-out stamps</div>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Daily Visit Activity</h3>
        <ComparisonBarList
          items={v.trends.map((t) => ({
            id: t.date,
            label: t.date,
            value: t.completed,
            subtitle: `${t.completed} completed / ${t.total} total`,
          }))}
          emptyText="No visit activity recorded in this date range."
        />
      </div>
    </div>
  );
}
