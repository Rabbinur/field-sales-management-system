"use client";

import React from "react";
import { Clock, FileEdit, CheckCircle2, Banknote } from "lucide-react";
import { PreOrderSummaryDTO } from "@/types/pre-orders/pre-order";
import { Skeleton } from "@/components/ui/skeleton";

interface PreOrderSummaryCardsProps {
  summary?: PreOrderSummaryDTO;
  isLoading: boolean;
}

export function PreOrderSummaryCards({ summary, isLoading }: PreOrderSummaryCardsProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }

  const formattedTotal = new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: summary?.currency || "BDT",
    maximumFractionDigits: 0,
  }).format(summary?.totalAmount || 0);

  const cards = [
    {
      label: "Total Pre-Orders",
      value: summary?.totalPreOrders ?? 0,
      icon: Clock,
      tone: "text-primary bg-primary/10",
    },
    {
      label: "Drafts",
      value: summary?.draftCount ?? 0,
      icon: FileEdit,
      tone: "text-slate-600 bg-slate-500/10",
    },
    {
      label: "Confirmed / Ready",
      value: summary?.confirmedOrReadyCount ?? 0,
      icon: CheckCircle2,
      tone: "text-emerald-600 bg-emerald-500/10",
    },
    {
      label: "Advance Demand Value",
      value: formattedTotal,
      icon: Banknote,
      tone: "text-blue-600 bg-blue-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-border/60 bg-card p-4 flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-xs text-muted-foreground font-medium block">{card.label}</span>
              <span className="text-xl sm:text-2xl font-bold text-foreground mt-1 block">
                {card.value}
              </span>
            </div>
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${card.tone}`}>
              <Icon className="h-5 w-5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
