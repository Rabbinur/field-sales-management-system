"use client";

import * as React from "react";
import { useGetProductAnalyticsQuery } from "@/redux";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { AnalyticsFiltersBar } from "./analytics-filters-bar";
import { ComparisonBarList } from "./analytics-charts";

export function ProductsAnalyticsView() {
  const [startDate, setStartDate] = React.useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [endDate, setEndDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [dealershipId, setDealershipId] = React.useState("ALL");

  const { data, isLoading, error, refetch } = useGetProductAnalyticsQuery({
    startDate,
    endDate,
    dealershipId,
  });

  if (isLoading) return <LoadingState message="Loading product & category performance..." />;
  if (error || !data?.success) {
    return <ErrorState title="Product Analytics Unavailable" message="Failed to load product analytics." onRetry={() => refetch()} />;
  }

  const { products, categories } = data.data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Product & Category Performance</h1>
      <AnalyticsFiltersBar
        startDate={startDate}
        endDate={endDate}
        dealershipId={dealershipId}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onDealershipChange={setDealershipId}
        onRefresh={() => refetch()}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Category Contribution</h3>
          <ComparisonBarList
            items={categories.map((c) => ({
              id: c.categoryId,
              label: c.categoryName,
              value: c.salesValue,
              subtitle: `৳${c.salesValue.toLocaleString()} (${c.revenueSharePercentage.toFixed(1)}%)`,
              percentage: c.revenueSharePercentage,
            }))}
            emptyText="No category sales in this period."
          />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 overflow-x-auto">
          <h3 className="text-sm font-bold text-white">Top Products (ERP-Accepted Orders)</h3>
          {products.length === 0 ? (
            <p className="text-xs text-slate-500">No eligible product sales recorded.</p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Revenue</th>
                  <th className="py-2">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {products.map((p) => (
                  <tr key={p.sku}>
                    <td className="py-2 pr-3 font-semibold text-white">{p.productName}</td>
                    <td className="py-2 pr-3 font-mono text-slate-400">{p.sku}</td>
                    <td className="py-2 pr-3">{p.orderedQuantity}</td>
                    <td className="py-2 pr-3 font-mono">৳{p.salesValue.toLocaleString()}</td>
                    <td className="py-2 text-blue-400">{p.revenueSharePercentage.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
