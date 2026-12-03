"use client";

import * as React from "react";
import {
  useGetAnalyticsOverviewQuery,
  useGetDealershipComparisonQuery,
  useGetSalesTrendsQuery,
} from "@/redux";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { BarChart3 } from "lucide-react";
import { AnalyticsFiltersBar } from "./analytics-filters-bar";
import { ComparisonBarList, SalesTrendChart } from "./analytics-charts";

export function AnalyticsOverviewView() {
  const [startDate, setStartDate] = React.useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [endDate, setEndDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [dealershipId, setDealershipId] = React.useState("ALL");

  const filters = { startDate, endDate, dealershipId };
  const { data: ovData, isLoading, error, refetch } = useGetAnalyticsOverviewQuery(filters);
  const { data: trendData } = useGetSalesTrendsQuery(filters);
  const { data: dlrData } = useGetDealershipComparisonQuery(filters);

  if (isLoading) return <LoadingState message="Computing authoritative analytics..." />;
  if (error || !ovData?.success) {
    return <ErrorState title="Analytics Unavailable" message="Failed to load analytics overview." onRetry={() => refetch()} />;
  }

  const k = ovData.data;
  const trends = trendData?.data || [];
  const dealerships = dlrData?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
          <BarChart3 className="w-6 h-6 text-blue-400" />
          Targets & Performance Analytics
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Authoritative ERP-accepted sales, target achievement, and field activity metrics.
        </p>
      </div>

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
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Accepted Sales Revenue</div>
          <div className="text-2xl font-bold text-white">৳{k.eligibleSalesValue.toLocaleString()}</div>
          <div className="text-[11px] text-slate-500">
            {k.eligibleOrderCount} orders • AOV ৳{k.averageOrderValue.toLocaleString()}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Target Achievement</div>
          <div className="text-2xl font-bold text-blue-400">{k.activeTargetAchievementPercentage.toFixed(1)}%</div>
          <div className="text-[11px] text-slate-500">
            Remaining: ৳{k.activeTargetRemainingValue.toLocaleString()}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Period Growth</div>
          <div className="text-2xl font-bold text-emerald-400">
            {k.salesGrowthPercentage === null ? "N/A" : `${k.salesGrowthPercentage > 0 ? "+" : ""}${k.salesGrowthPercentage}%`}
          </div>
          <div className="text-[11px] text-slate-500">Prev: ৳{k.previousPeriodSalesValue.toLocaleString()}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Field Visit Completion</div>
          <div className="text-2xl font-bold text-white">{k.visitCompletionRate.toFixed(1)}%</div>
          <div className="text-[11px] text-slate-500">
            {k.completedVisits}/{k.totalVisits} visits • {k.uniqueOutletsVisited} outlets
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Daily Accepted Sales Trend</h3>
          <SalesTrendChart points={trends} />
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Dealership Comparison</h3>
          <ComparisonBarList
            items={dealerships.map((d) => ({
              id: d.dealershipId,
              label: `${d.dealershipName} (${d.dealershipCode})`,
              value: d.salesValue,
              subtitle: `৳${d.salesValue.toLocaleString()} (${d.orderCount} orders)`,
            }))}
            emptyText="No dealership sales recorded in this period."
          />
        </div>
      </div>
    </div>
  );
}
