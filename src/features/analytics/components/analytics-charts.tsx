"use client";

import * as React from "react";

export function SalesTrendChart({
  points,
}: {
  points: Array<{ bucket: string; salesValue: number; orderCount: number }>;
}) {
  if (points.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
        No eligible ERP-accepted sales in this date range.
      </div>
    );
  }

  const maxVal = Math.max(...points.map((p) => p.salesValue), 1);

  return (
    <div className="space-y-2">
      <div className="h-44 flex items-end gap-2 pt-4 px-2 border-b border-slate-800">
        {points.map((p) => {
          const heightPct = Math.max(4, Math.round((p.salesValue / maxVal) * 100));
          return (
            <div key={p.bucket} className="flex-1 flex flex-col items-center justify-end h-full group">
              <div
                className="w-full max-w-[36px] bg-blue-500/80 hover:bg-blue-400 rounded-t-md transition-all"
                style={{ height: `${heightPct}%` }}
                title={`${p.bucket}: ৳${p.salesValue.toLocaleString()} (${p.orderCount} orders)`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between gap-2 px-2 text-[10px] text-slate-500 font-mono overflow-hidden">
        {points.slice(0, 8).map((p) => (
          <span key={p.bucket} className="truncate">
            {p.bucket.slice(5)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ComparisonBarList({
  items,
  emptyText = "No comparison data available.",
}: {
  items: Array<{ id: string; label: string; value: number; subtitle: string; percentage?: number }>;
  emptyText?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
        {emptyText}
      </div>
    );
  }

  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = item.percentage !== undefined
          ? Math.min(100, item.percentage)
          : Math.round((item.value / maxVal) * 100);
        return (
          <div key={item.id} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 truncate">{item.label}</span>
              <span className="text-slate-400 font-mono shrink-0">{item.subtitle}</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.max(2, widthPct)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
