"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Clock, Plus, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAuthorizedDealershipsQuery } from "@/features/orders/api/orders-api";
import {
  useGetPreOrdersQuery,
  useGetPreOrderSummaryQuery,
} from "@/features/pre-orders/api/pre-orders-api";
import { PreOrderQueryInput } from "@/types/pre-orders/schemas";
import { PreOrderSummaryCards } from "./pre-order-summary-cards";
import { PreOrderFiltersBar } from "./pre-order-filters-bar";
import { PreOrderStatusBadge } from "./pre-order-status-badge";

export function PreOrderListView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PreOrderQueryInput["status"]>("ALL");
  const [dealershipId, setDealershipId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const { data: summaryRes, isLoading: isSummaryLoading } = useGetPreOrderSummaryQuery();
  const { data: dealershipsRes } = useGetAuthorizedDealershipsQuery();
  const { data, isLoading, isFetching, error, refetch } = useGetPreOrdersQuery({
    page,
    limit: 15,
    search: search.trim() || undefined,
    status,
    dealershipId: dealershipId || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  });

  const preOrders = data?.data || [];
  const pagination = data?.pagination;
  const dealerships = dealershipsRes?.data || [];

  const handleReset = () => {
    setSearch("");
    setStatus("ALL");
    setDealershipId("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Pre-Orders</h1>
            <p className="text-sm text-muted-foreground">
              Manage advance demand for out-of-stock or upcoming replenishment items
            </p>
          </div>
        </div>
        <Link href="/pre-orders/new">
          <Button className="gap-2 w-full sm:w-auto h-10">
            <Plus className="h-4 w-4" />
            New Pre-Order
          </Button>
        </Link>
      </div>

      <PreOrderSummaryCards summary={summaryRes?.data} isLoading={isSummaryLoading} />

      <PreOrderFiltersBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        status={status}
        onStatusChange={(val) => {
          setStatus(val);
          setPage(1);
        }}
        dealershipId={dealershipId}
        onDealershipChange={(val) => {
          setDealershipId(val);
          setPage(1);
        }}
        dealerships={dealerships}
        fromDate={fromDate}
        onFromDateChange={(val) => {
          setFromDate(val);
          setPage(1);
        }}
        toDate={toDate}
        onToDateChange={(val) => {
          setToDate(val);
          setPage(1);
        }}
      />

      {error ? (
        <ErrorState
          title="Unable to load pre-orders"
          message="There was an error retrieving pre-orders."
          onRetry={() => refetch()}
        />
      ) : isLoading || isFetching ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : preOrders.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title="No Pre-Orders Found"
          description="No pre-orders match your filters. Create a new pre-order or clear filters."
          actionLabel="Reset Filters"
          onAction={handleReset}
        />
      ) : (
        <div className="space-y-4">
          <div className="hidden md:block rounded-xl border border-border/60 bg-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/40 text-xs text-muted-foreground uppercase border-b border-border/60">
                <tr>
                  <th className="px-4 py-3">Pre-Order #</th>
                  <th className="px-4 py-3">Dealership</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expected Availability</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {preOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-foreground">
                      <Link href={`/pre-orders/${po.id}`} className="hover:text-primary">
                        {po.preOrderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{po.dealershipName}</div>
                      <div className="text-xs text-muted-foreground">{po.dealershipCode}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(po.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{po.totalQuantity}</td>
                    <td className="px-4 py-3 text-right font-semibold text-foreground">
                      {po.currency} {po.totalAmount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <PreOrderStatusBadge status={po.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {po.expectedAvailabilityDate
                        ? new Date(po.expectedAvailabilityDate).toLocaleDateString()
                        : "TBD"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/pre-orders/${po.id}`}>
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
            {preOrders.map((po) => (
              <Link
                key={po.id}
                href={`/pre-orders/${po.id}`}
                className="block rounded-xl border border-border/60 bg-card p-4 space-y-3 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-foreground">
                    {po.preOrderNumber}
                  </span>
                  <PreOrderStatusBadge status={po.status} />
                </div>
                <div className="text-xs text-muted-foreground flex justify-between">
                  <span className="font-medium text-foreground">{po.dealershipName}</span>
                  <span>{new Date(po.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs">
                  <span>
                    Qty: <strong className="text-foreground">{po.totalQuantity}</strong>
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {po.currency} {po.totalAmount.toLocaleString()}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} pre-orders)
              </span>
              <div className="flex items-center gap-2">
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
