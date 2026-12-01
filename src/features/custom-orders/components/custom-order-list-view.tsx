"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles, Plus, Search, ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useGetCustomOrdersQuery,
  useGetDegradedSummaryQuery,
} from "@/features/custom-orders/api/custom-orders-api";
import { CustomOrderQueryInput } from "@/types/custom-orders/schemas";
import { ErpStatusBanner } from "./erp-status-banner";
import {
  CustomOrderStatusBadge,
  DegradedCaptureBadge,
  ValidationCertaintyBadge,
} from "./custom-order-badges";

export function CustomOrderListView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CustomOrderQueryInput["status"]>("ALL");
  const [degradedOnly, setDegradedOnly] = useState(false);

  const { data: summaryRes } = useGetDegradedSummaryQuery();
  const { data, isLoading, isFetching, error, refetch } = useGetCustomOrdersQuery({
    page,
    limit: 15,
    search: search.trim() || undefined,
    status,
    degradedOnly,
  });

  const orders = data?.data || [];
  const pagination = data?.pagination;
  const summary = summaryRes?.data;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Custom Orders & Degraded Mode
            </h1>
            <p className="text-sm text-muted-foreground">
              Non-standard commercial requests and local capture fallback when ERP is unavailable
            </p>
          </div>
        </div>
        <Link href="/custom-orders/new">
          <Button className="gap-2 w-full sm:w-auto h-10">
            <Plus className="h-4 w-4" />
            New Custom Order
          </Button>
        </Link>
      </div>

      <ErpStatusBanner />

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-border/60 bg-card p-4">
            <span className="text-xs text-muted-foreground block">Total Custom Orders</span>
            <span className="text-2xl font-bold mt-1 block">{summary.totalCustomOrders}</span>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
            <span className="text-xs text-amber-700 dark:text-amber-300 block">
              Degraded / Pending ERP Validation
            </span>
            <span className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1 block">
              {summary.degradedPendingCount}
            </span>
          </div>
          <div className="rounded-xl border border-border/60 bg-card p-4">
            <span className="text-xs text-muted-foreground block">Approved</span>
            <span className="text-2xl font-bold text-emerald-600 mt-1 block">
              {summary.approvedCount}
            </span>
          </div>
          <div className="rounded-xl border border-border/60 bg-card p-4">
            <span className="text-xs text-muted-foreground block">ERP Validated</span>
            <span className="text-2xl font-bold mt-1 block">{summary.erpValidatedCount}</span>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/60 bg-card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search custom order #, title, or dealership..."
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
            setStatus(e.target.value as CustomOrderQueryInput["status"]);
            setPage(1);
          }}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="PENDING_ERP">Pending ERP</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        <label className="flex items-center gap-2 text-xs font-medium px-3 h-10 rounded-md border border-input bg-background cursor-pointer">
          <input
            type="checkbox"
            checked={degradedOnly}
            onChange={(e) => {
              setDegradedOnly(e.target.checked);
              setPage(1);
            }}
          />
          Degraded Captures Only
        </label>
      </div>

      {error ? (
        <ErrorState
          title="Unable to load custom orders"
          message="There was an error retrieving custom orders."
          onRetry={() => refetch()}
        />
      ) : isLoading || isFetching ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No Custom Orders Found"
          description="No custom orders match your filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch("");
            setStatus("ALL");
            setDegradedOnly(false);
            setPage(1);
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="hidden md:block rounded-xl border border-border/60 bg-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/40 text-xs text-muted-foreground uppercase border-b border-border/60">
                <tr>
                  <th className="px-4 py-3">Custom Order #</th>
                  <th className="px-4 py-3">Request Title</th>
                  <th className="px-4 py-3">Dealership</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Workflow Status</th>
                  <th className="px-4 py-3">Validation / Mode</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold">
                      <Link href={`/custom-orders/${ord.id}`} className="hover:text-primary">
                        {ord.customOrderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium">{ord.title}</td>
                    <td className="px-4 py-3 text-xs">{ord.dealershipName}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {ord.requestedQuantity} {ord.unit}
                    </td>
                    <td className="px-4 py-3">
                      <CustomOrderStatusBadge status={ord.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <ValidationCertaintyBadge certainty={ord.validationCertainty} />
                        {ord.degradedModeCaptured && (
                          <DegradedCaptureBadge erpSyncStatus={ord.erpSyncStatus} />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/custom-orders/${ord.id}`}>
                        <Button variant="ghost" size="sm" className="gap-1 h-8">
                          View <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 md:hidden">
            {orders.map((ord) => (
              <Link
                key={ord.id}
                href={`/custom-orders/${ord.id}`}
                className="block rounded-xl border border-border/60 bg-card p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold">{ord.customOrderNumber}</span>
                  <CustomOrderStatusBadge status={ord.status} />
                </div>
                <div className="text-sm font-medium">{ord.title}</div>
                <div className="flex flex-wrap gap-1.5">
                  <ValidationCertaintyBadge certainty={ord.validationCertainty} />
                  {ord.degradedModeCaptured && (
                    <DegradedCaptureBadge erpSyncStatus={ord.erpSyncStatus} />
                  )}
                </div>
              </Link>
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
    </div>
  );
}
