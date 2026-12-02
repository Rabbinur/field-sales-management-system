"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import {
  DiscrepancySeverity,
  ReconciliationStatus,
} from "@/types/reconciliation/reconciliation";

const STATUS_MAP: Record<ReconciliationStatus, { label: string; cls: string }> = {
  OPEN: { label: "Open", cls: "bg-blue-500/10 text-blue-600 border-blue-500/20" },
  AUTO_RESOLVED: {
    label: "Auto-Resolved",
    cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  },
  MANUAL_REVIEW_REQUIRED: {
    label: "Manual Review",
    cls: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  },
  MANUALLY_RESOLVED: {
    label: "Resolved",
    cls: "bg-teal-500/10 text-teal-600 border-teal-500/20",
  },
  DISMISSED: { label: "Dismissed", cls: "bg-muted text-muted-foreground border-border" },
  FAILED: { label: "Failed", cls: "bg-destructive/10 text-destructive border-destructive/20" },
};

const SEVERITY_MAP: Record<DiscrepancySeverity, { label: string; cls: string }> = {
  LOW: { label: "Low", cls: "bg-slate-500/10 text-slate-600 border-slate-500/20" },
  MEDIUM: { label: "Medium", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  HIGH: { label: "High", cls: "bg-orange-500/10 text-orange-600 border-orange-500/20" },
  CRITICAL: { label: "Critical", cls: "bg-destructive/10 text-destructive border-destructive/30" },
};

export function ReconciliationStatusBadge({ status }: { status: ReconciliationStatus }) {
  const c = STATUS_MAP[status] || STATUS_MAP.OPEN;
  return (
    <Badge variant="outline" className={`text-[11px] font-semibold ${c.cls}`}>
      {c.label}
    </Badge>
  );
}

export function ReconciliationSeverityBadge({ severity }: { severity: DiscrepancySeverity }) {
  const c = SEVERITY_MAP[severity] || SEVERITY_MAP.MEDIUM;
  return (
    <Badge variant="outline" className={`text-[10px] font-semibold ${c.cls}`}>
      {c.label}
    </Badge>
  );
}
