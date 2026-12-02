"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, ShieldAlert, Activity } from "lucide-react";
import { ReconciliationSummaryDTO } from "@/types/reconciliation/reconciliation";
import { Skeleton } from "@/components/ui/skeleton";

export function ReconciliationSummaryCards({
  summary,
  isLoading,
}: {
  summary?: ReconciliationSummaryDTO;
  isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  const cards = [
    {
      label: "Last Run Checked",
      value: summary?.lastRun?.recordsChecked ?? 0,
      sub: summary?.lastRun ? `Status: ${summary.lastRun.status}` : "No runs yet",
      icon: Activity,
      tone: "text-primary bg-primary/10",
    },
    {
      label: "Auto-Resolved",
      value: summary?.autoResolvedCount ?? 0,
      sub: `${summary?.manuallyResolvedCount ?? 0} manual resolved`,
      icon: CheckCircle2,
      tone: "text-emerald-600 bg-emerald-500/10",
    },
    {
      label: "Manual Review Required",
      value: summary?.manualReviewCount ?? 0,
      sub: `${summary?.openCount ?? 0} open`,
      icon: AlertTriangle,
      tone: "text-amber-600 bg-amber-500/10",
    },
    {
      label: "Critical / Outbox Attention",
      value: (summary?.criticalCount ?? 0) + (summary?.outboxAttentionCount ?? 0),
      sub: `${summary?.outboxAttentionCount ?? 0} outbox failed/dead-letter`,
      icon: ShieldAlert,
      tone: "text-destructive bg-destructive/10",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="rounded-xl border border-border/60 bg-card p-4 flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-xs text-muted-foreground font-medium block">{c.label}</span>
              <span className="text-xl sm:text-2xl font-bold mt-1 block">{c.value}</span>
              <span className="text-[11px] text-muted-foreground mt-0.5 block">{c.sub}</span>
            </div>
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${c.tone}`}>
              <Icon className="h-5 w-5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
