"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import { PreOrderStatus } from "@/types/pre-orders/pre-order";

const STATUS_STYLES: Record<PreOrderStatus, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-500/10 text-slate-600 border-slate-500/20" },
  SUBMITTED: { label: "Submitted", className: "bg-blue-500/10 text-blue-600 border-blue-500/20" },
  UNDER_REVIEW: {
    label: "Under Review",
    className: "bg-amber-500/10 text-amber-600 border-amber-500/20",
  },
  CONFIRMED: {
    label: "Confirmed",
    className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  },
  PARTIALLY_AVAILABLE: {
    label: "Partially Available",
    className: "bg-orange-500/10 text-orange-600 border-orange-500/20",
  },
  READY_FOR_FULFILLMENT: {
    label: "Ready for Fulfillment",
    className: "bg-teal-500/10 text-teal-600 border-teal-500/20",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-muted text-muted-foreground border-border",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-destructive/10 text-destructive border-destructive/20",
  },
};

export function PreOrderStatusBadge({ status }: { status: PreOrderStatus }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.DRAFT;
  return (
    <Badge variant="outline" className={`text-[11px] font-semibold ${cfg.className}`}>
      {cfg.label}
    </Badge>
  );
}
