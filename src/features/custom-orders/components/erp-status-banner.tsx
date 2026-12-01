"use client";

import React from "react";
import { Wifi, WifiOff, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useGetErpOperationalStatusQuery } from "@/features/custom-orders/api/custom-orders-api";

export function ErpStatusBanner() {
  const { data } = useGetErpOperationalStatusQuery();
  const status = data?.data;
  if (!status) return null;

  const isUnavailable = status.operationalState === "UNAVAILABLE";
  const isDegraded = status.operationalState === "DEGRADED";

  const containerClass = isUnavailable
    ? "border-destructive/40 bg-destructive/10 text-destructive"
    : isDegraded
    ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
    : "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300";

  return (
    <div
      data-testid="erp-operational-banner"
      className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${containerClass}`}
    >
      <div className="flex items-center gap-2.5">
        {isUnavailable ? (
          <WifiOff className="h-4 w-4 shrink-0" />
        ) : isDegraded ? (
          <AlertTriangle className="h-4 w-4 shrink-0" />
        ) : (
          <Wifi className="h-4 w-4 shrink-0" />
        )}
        <div>
          <span className="font-semibold">
            {isUnavailable
              ? "ERP Temporarily Unavailable (Degraded Mode Active): "
              : isDegraded
              ? "ERP Gateway Degraded: "
              : "ERP Gateway Available: "}
          </span>
          <span>{status.message}</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Badge variant="outline" className="text-[10px] font-mono">
          {status.providerType} • Breaker: {status.circuitBreakerState}
        </Badge>
      </div>
    </div>
  );
}
