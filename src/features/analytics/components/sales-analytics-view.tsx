"use client";

import * as React from "react";
import { useGetDealershipComparisonQuery, useGetSalesTrendsQuery, useGetSrPerformanceQuery } from "@/redux";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { AnalyticsFiltersBar } from "./analytics-filters-bar";
import { SalesTrendChart } from "./analytics-charts";

export function SalesAnalyticsView() {
  const [startDate, setStartDate] = React.useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [endDate, setEndDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [dealershipId, setDealershipId] = React.useState("ALL");
  const filters = { startDate, endDate, dealershipId };

  const { data: trendData, isLoading, error, refetch } = useGetSalesTrendsQuery(filters);
  const { data: dlrData } = useGetDealershipComparisonQuery(filters);
  const { data: srData } = useGetSrPerformanceQuery(filters);

  if (isLoading) return <LoadingState message="Loading sales analytics..." />;
  if (error) return <ErrorState title="Sales Analytics Unavailable" message="Failed to load sales data." onRetry={() => refetch()} />;

  const dealerships = dlrData?.data || [];
  const srs = srData?.data || [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Sales & Ranking Analytics</h1>
      <AnalyticsFiltersBar
        startDate={startDate}
        endDate={endDate}
        dealershipId={dealershipId}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onDealershipChange={setDealershipId}
        onRefresh={() => refetch()}
      />

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Sales Trend (ERP-Accepted Regular Orders)</h3>
        <SalesTrendChart points={trendData?.data || []} />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 overflow-x-auto">
        <h3 className="text-sm font-bold text-white">Dealership Performance</h3>
        {dealerships.length === 0 ? (
          <p className="text-xs text-slate-500">No dealership records for this period.</p>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Dealership</th>
                <th className="py-2 pr-3">Orders</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Sales Value</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2">Ach %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {dealerships.map((d) => (
                <tr key={d.dealershipId}>
                  <td className="py-2 pr-3 font-semibold text-white">{d.dealershipName}</td>
                  <td className="py-2 pr-3">{d.orderCount}</td>
                  <td className="py-2 pr-3">{d.orderedQuantity}</td>
                  <td className="py-2 pr-3 font-mono">৳{d.salesValue.toLocaleString()}</td>
                  <td className="py-2 pr-3 font-mono">৳{d.targetValue.toLocaleString()}</td>
                  <td className="py-2 font-bold text-blue-400">{d.achievementPercentage.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 overflow-x-auto">
        <h3 className="text-sm font-bold text-white">Sales Representative Ranking</h3>
        {srs.length === 0 ? (
          <p className="text-xs text-slate-500">No SR sales or visit records for this period.</p>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Sales Rep</th>
                <th className="py-2 pr-3">Orders</th>
                <th className="py-2 pr-3">Sales Value</th>
                <th className="py-2 pr-3">Visits (Done/Total)</th>
                <th className="py-2 pr-3">Outlets</th>
                <th className="py-2">Target %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {srs.map((sr) => (
                <tr key={sr.srId}>
                  <td className="py-2 pr-3 font-semibold text-white">{sr.srName}</td>
                  <td className="py-2 pr-3">{sr.orderCount}</td>
                  <td className="py-2 pr-3 font-mono">৳{sr.salesValue.toLocaleString()}</td>
                  <td className="py-2 pr-3">{sr.completedVisits}/{sr.totalVisits}</td>
                  <td className="py-2 pr-3">{sr.uniqueOutletsVisited}</td>
                  <td className="py-2 font-bold text-emerald-400">{sr.achievementPercentage.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
