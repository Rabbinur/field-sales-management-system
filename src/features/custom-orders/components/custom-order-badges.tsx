"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import {
  CustomOrderStatus,
  ValidationCertainty,
  CustomErpSyncStatus,
} from "@/types/custom-orders/custom-order";

const STATUS_MAP: Record<CustomOrderStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-slate-500/10 text-slate-600 border-slate-500/20" },
  SUBMITTED: { label: "Submitted", cls: "bg-blue-500/10 text-blue-600 border-blue-500/20" },
  UNDER_REVIEW: { label: "Under Review", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  AWAITING_CUSTOMER_CONFIRMATION: {
    label: "Awaiting Confirmation",
    cls: "bg-purple-500/10 text-purple-600 border-purple-500/20",
  },
  APPROVED: { label: "Approved", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" },
  PENDING_ERP: { label: "Pending ERP", cls: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  ERP_ACCEPTED: {
    label: "ERP Accepted",
    cls: "bg-emerald-600/10 text-emerald-700 border-emerald-600/30",
  },
  ERP_REJECTED: { label: "ERP Rejected", cls: "bg-destructive/10 text-destructive border-destructive/20" },
  REJECTED: { label: "Rejected", cls: "bg-destructive/10 text-destructive border-destructive/20" },
  CANCELLED: { label: "Cancelled", cls: "bg-muted text-muted-foreground border-border" },
};

const CERTAINTY_MAP: Record<ValidationCertainty, { label: string; cls: string }> = {
  LOCALLY_VALIDATED: {
    label: "Locally Validated",
    cls: "bg-slate-500/10 text-slate-600 border-slate-500/20",
  },
  ERP_VALIDATION_PENDING: {
    label: "ERP Validation Pending",
    cls: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  },
  ERP_VALIDATED: {
    label: "ERP Validated",
    cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  },
  VALIDATION_FAILED: {
    label: "Validation Failed",
    cls: "bg-destructive/10 text-destructive border-destructive/20",
  },
};

export function CustomOrderStatusBadge({ status }: { status: CustomOrderStatus }) {
  const c = STATUS_MAP[status] || STATUS_MAP.DRAFT;
  return (
    <Badge variant="outline" className={`text-[11px] font-semibold ${c.cls}`}>
      {c.label}
    </Badge>
  );
}

export function ValidationCertaintyBadge({ certainty }: { certainty: ValidationCertainty }) {
  const c = CERTAINTY_MAP[certainty] || CERTAINTY_MAP.LOCALLY_VALIDATED;
  return (
    <Badge variant="outline" className={`text-[10px] font-medium ${c.cls}`}>
      {c.label}
    </Badge>
  );
}

export function DegradedCaptureBadge({ erpSyncStatus }: { erpSyncStatus: CustomErpSyncStatus }) {
  return (
    <Badge
      variant="outline"
      className="text-[10px] font-mono bg-amber-500/10 text-amber-700 border-amber-500/30"
    >
      DEGRADED ({erpSyncStatus})
    </Badge>
  );
}
