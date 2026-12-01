"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import { OrderStatus, ERPSyncStatus } from "@/types/orders/order";

const ORDER_STATUS_STYLES: Record<OrderStatus, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-500/10 text-slate-600 border-slate-500/20" },
  SUBMITTED: { label: "Submitted", className: "bg-blue-500/10 text-blue-600 border-blue-500/20" },
  PENDING_ERP: { label: "Pending ERP", className: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  ERP_ACCEPTED: { label: "ERP Accepted", className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
  ERP_REJECTED: { label: "ERP Rejected", className: "bg-destructive/10 text-destructive border-destructive/20" },
  HELD_FOR_CREDIT: { label: "Credit Hold", className: "bg-orange-500/10 text-orange-600 border-orange-500/20" },
  FAILED: { label: "Failed", className: "bg-destructive/10 text-destructive border-destructive/20" },
};

const ERP_SYNC_STYLES: Record<ERPSyncStatus, { label: string; className: string }> = {
  NOT_SUBMITTED: { label: "Not Sent", className: "bg-slate-500/10 text-slate-500 border-slate-500/20" },
  PENDING: { label: "Syncing", className: "bg-blue-500/10 text-blue-600 border-blue-500/20" },
  ACCEPTED: { label: "ERP Confirmed", className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
  REJECTED: { label: "ERP Rejected", className: "bg-destructive/10 text-destructive border-destructive/20" },
  HELD_FOR_CREDIT: { label: "Credit Hold", className: "bg-orange-500/10 text-orange-600 border-orange-500/20" },
  FAILED: { label: "Sync Failed", className: "bg-destructive/10 text-destructive border-destructive/20" },
  TIMEOUT_UNKNOWN: { label: "Timeout (Pending)", className: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const cfg = ORDER_STATUS_STYLES[status] || ORDER_STATUS_STYLES.PENDING_ERP;
  return (
    <Badge variant="outline" className={`text-[11px] font-semibold ${cfg.className}`}>
      {cfg.label}
    </Badge>
  );
}

export function ErpSyncStatusBadge({ status }: { status: ERPSyncStatus }) {
  const cfg = ERP_SYNC_STYLES[status] || ERP_SYNC_STYLES.PENDING;
  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${cfg.className}`}>
      {cfg.label}
    </Badge>
  );
}
