"use client";

import React, { useState } from "react";
import { RefreshCw, Search, ShieldCheck, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { UserRole } from "@/types/auth";
import {
  useGetReconciliationsQuery,
  useGetReconciliationSummaryQuery,
  useTriggerReconciliationRunMutation,
} from "@/features/reconciliation/api/reconciliation-api";
import { ReconciliationDTO } from "@/types/reconciliation/reconciliation";
import { ReconciliationQueryInput } from "@/types/reconciliation/schemas";
import { ReconciliationSummaryCards } from "./reconciliation-summary-cards";
import {
  ReconciliationSeverityBadge,
  ReconciliationStatusBadge,
} from "./reconciliation-badges";
import { ReconciliationDetailModal } from "./reconciliation-detail-modal";

export function ReconciliationDashboardView({ userRole }: { userRole: UserRole }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ReconciliationQueryInput["status"]>("ALL");
  const [severity, setSeverity] = useState<ReconciliationQueryInput["severity"]>("ALL");
  const [sourceType, setSourceType] = useState<ReconciliationQueryInput["sourceType"]>("ALL");
  const [selected, setSelected] = useState<ReconciliationDTO | null>(null);
  const [runFeedback, setRunFeedback] = useState<string | null>(null);

  const isAdmin = userRole === "MOTHER_COMPANY_ADMIN" || userRole === "DEALERSHIP_ADMIN";

  const { data: summaryRes, isLoading: isSummaryLoading } = useGetReconciliationSummaryQuery();
  const { data, isLoading, isFetching, error, refetch } = useGetReconciliationsQuery({
    page,
    limit: 15,
    search: search.trim() || undefined,
    status,
    severity,
    sourceType,
  });
  const [triggerRun, { isLoading: isRunning }] = useTriggerReconciliationRunMutation();

  const records = data?.data || [];
  const pagination = data?.pagination;

  const handleRun = async () => {
    try {
      setRunFeedback(null);
      const res = await triggerRun().unwrap();
      setRunFeedback(
        `Run ${res.data.runId} ${res.data.status}: checked ${res.data.recordsChecked} records, auto-resolved ${res.data.autoResolvedCount}, manual review ${res.data.manualReviewCount}.`
      );
    } catch {
      setRunFeedback("Failed to execute reconciliation run.");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Automatic Reconciliation</h1>
            <p className="text-sm text-muted-foreground">
              Detect discrepancies between FSMS local state and authoritative ERP records
            </p>
          </div>
        </div>
        {isAdmin && (
          <Button onClick={handleRun} disabled={isRunning} className="gap-2 h-10">
            <RefreshCw className={`h-4 w-4 ${isRunning ? "animate-spin" : ""}`} />
            {isRunning ? "Running Reconciliation..." : "Run Reconciliation"}
          </Button>
        )}
      </div>

      {runFeedback && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs font-medium">
          {runFeedback}
        </div>
      )}

      <ReconciliationSummaryCards summary={summaryRes?.data} isLoading={isSummaryLoading} />

      <div className="rounded-xl border border-border/60 bg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search REC #, order #, or ref..."
            className="pl-9 pr-8 h-10"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ReconciliationQueryInput["status"]);
            setPage(1);
          }}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="MANUAL_REVIEW_REQUIRED">Manual Review Required</option>
          <option value="AUTO_RESOLVED">Auto-Resolved</option>
          <option value="MANUALLY_RESOLVED">Manually Resolved</option>
          <option value="DISMISSED">Dismissed</option>
        </select>

        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value as ReconciliationQueryInput["severity"]);
            setPage(1);
          }}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <select
          aria-label="Filter by source type"
          value={sourceType}
          onChange={(e) => {
            setSourceType(e.target.value as ReconciliationQueryInput["sourceType"]);
            setPage(1);
          }}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">All Sources</option>
          <option value="REGULAR_ORDER">Regular Order</option>
          <option value="OUTBOX_EVENT">Outbox Event</option>
          <option value="CUSTOM_ORDER">Custom Order</option>
          <option value="PRODUCT_SYNC">Product Sync</option>
        </select>
      </div>

      {error ? (
        <ErrorState
          title="Unable to load reconciliation records"
          message="There was an error retrieving discrepancy records."
          onRetry={() => refetch()}
        />
      ) : isLoading || isFetching ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="No Discrepancies Found"
          description="All checked records match or no discrepancies match the current filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch("");
            setStatus("ALL");
            setSeverity("ALL");
            setSourceType("ALL");
            setPage(1);
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="hidden md:block rounded-xl border border-border/60 bg-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/40 text-xs text-muted-foreground uppercase border-b border-border/60">
                <tr>
                  <th className="px-4 py-3">REC #</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Discrepancy</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Detected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {records.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => setSelected(rec)}
                    className="hover:bg-muted/30 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono font-semibold">{rec.reconciliationNumber}</td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold">{rec.sourceReference}</div>
                      <div className="text-muted-foreground">{rec.sourceType}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{rec.discrepancyType}</td>
                    <td className="px-4 py-3">
                      <ReconciliationSeverityBadge severity={rec.discrepancySeverity} />
                    </td>
                    <td className="px-4 py-3">
                      <ReconciliationStatusBadge status={rec.reconciliationStatus} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(rec.detectedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 md:hidden">
            {records.map((rec) => (
              <div
                key={rec.id}
                onClick={() => setSelected(rec)}
                className="rounded-xl border border-border/60 bg-card p-4 space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold">{rec.reconciliationNumber}</span>
                  <ReconciliationStatusBadge status={rec.reconciliationStatus} />
                </div>
                <div className="text-xs font-medium">
                  {rec.sourceReference} ({rec.discrepancyType})
                </div>
                <ReconciliationSeverityBadge severity={rec.discrepancySeverity} />
              </div>
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage(pagination.page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage(pagination.page + 1)}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <ReconciliationDetailModal
        record={selected}
        isAdmin={isAdmin}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
