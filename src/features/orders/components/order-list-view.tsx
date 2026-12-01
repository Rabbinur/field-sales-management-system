"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Plus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useGetOrdersQuery,
  useGetOrderSummaryQuery,
  useGetAuthorizedDealershipsQuery,
} from "@/features/orders/api/orders-api";
import { OrderSummaryCards } from "./order-summary-cards";
import { OrderFiltersBar } from "./order-filters-bar";
import { OrderStatusBadge, ErpSyncStatusBadge } from "./order-status-badge";
import { OrderQueryInput } from "@/types/orders/schemas";

export function OrderListView() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OrderQueryInput["status"]>("ALL");
  const [dealershipId, setDealershipId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const { data: summaryRes, isLoading: isSummaryLoading } = useGetOrderSummaryQuery();
  const { data: dealershipsRes } = useGetAuthorizedDealershipsQuery();
  const {
    data: ordersRes,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetOrdersQuery({
    page,
    limit: 15,
    search: search.trim() || undefined,
    status,
    dealershipId: dealershipId || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  });

  const orders = ordersRes?.data || [];
  const pagination = ordersRes?.pagination;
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
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Regular Orders</h1>
            <p className="text-sm text-muted-foreground">
              Manage field sales orders, ERP price verification, and submission status
            </p>
          </div>
        </div>
        <Link href="/orders/new">
          <Button className="gap-2 w-full sm:w-auto h-10">
            <Plus className="h-4 w-4" />
            New Regular Order
          </Button>
        </Link>
      </div>

      <OrderSummaryCards summary={summaryRes?.data} isLoading={isSummaryLoading} />

      <OrderFiltersBar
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
          title="Unable to load orders"
          message="There was an error fetching orders."
          onRetry={() => refetch()}
        />
      ) : isLoading || isFetching ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No Orders Found"
          description="No regular orders match your filters. Create a new order or clear filters."
          actionLabel="Reset Filters"
          onAction={handleReset}
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-border/60 bg-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/40 text-xs text-muted-foreground uppercase border-b border-border/60">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Dealership</th>
                  <th className="px-4 py-3">Sales Rep</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Order Status</th>
                  <th className="px-4 py-3">ERP Status / Ref</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-foreground">
                      <Link href={`/orders/${ord.id}`} className="hover:text-primary">
                        {ord.orderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{ord.dealershipName}</div>
                      <div className="text-xs text-muted-foreground">{ord.dealershipCode}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{ord.salesRepName}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(ord.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{ord.totalQuantity}</td>
                    <td className="px-4 py-3 text-right font-semibold text-foreground">
                      {ord.currency} {ord.grandTotal.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={ord.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <ErpSyncStatusBadge status={ord.erpSyncStatus} />
                        {ord.erpOrderId && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {ord.erpOrderId}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/orders/${ord.id}`}>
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

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {orders.map((ord) => (
              <Link
                key={ord.id}
                href={`/orders/${ord.id}`}
                className="block rounded-xl border border-border/60 bg-card p-4 space-y-3 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-foreground">
                    {ord.orderNumber}
                  </span>
                  <OrderStatusBadge status={ord.status} />
                </div>
                <div className="text-xs text-muted-foreground flex justify-between">
                  <span className="font-medium text-foreground">{ord.dealershipName}</span>
                  <span>{new Date(ord.submittedAt).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs">
                  <span>
                    Qty: <strong className="text-foreground">{ord.totalQuantity}</strong>
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {ord.currency} {ord.grandTotal.toLocaleString()}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} orders)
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
