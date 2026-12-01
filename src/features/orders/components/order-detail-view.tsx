"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Building2,
  User,
  Server,
  Clock,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import {
  useGetOrderByIdQuery,
  useRetryOrderMutation,
} from "@/features/orders/api/orders-api";
import { OrderStatusBadge, ErpSyncStatusBadge } from "./order-status-badge";

export function OrderDetailView({ orderId }: { orderId: string }) {
  const { data, isLoading, error, refetch } = useGetOrderByIdQuery(orderId);
  const [retryOrder, { isLoading: isRetrying }] = useRetryOrderMutation();
  const [retryFeedback, setRetryFeedback] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !data?.data) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <ErrorState
          title="Order Not Found"
          message="This order could not be loaded or you do not have permission to view it."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const order = data.data;
  const canRetry = order.status === "PENDING_ERP" || order.status === "FAILED";

  const handleRetry = async () => {
    try {
      setRetryFeedback(null);
      await retryOrder(order.id).unwrap();
      setRetryFeedback("ERP submission retried successfully.");
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "data" in err
          ? (err as { data?: { error?: string } }).data?.error || "Retry failed."
          : "Failed to retry ERP submission.";
      setRetryFeedback(msg);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="flex items-center gap-3">
          <Link
            href="/orders"
            className="h-9 w-9 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-mono text-foreground">
                {order.orderNumber}
              </h1>
              <OrderStatusBadge status={order.status} />
              <ErpSyncStatusBadge status={order.erpSyncStatus} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Submitted {new Date(order.submittedAt).toLocaleString()} • Source: {order.source}
            </p>
          </div>
        </div>

        {canRetry && (
          <Button onClick={handleRetry} disabled={isRetrying} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />
            {isRetrying ? "Retrying ERP..." : "Retry ERP Submission"}
          </Button>
        )}
      </div>

      {retryFeedback && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-sm flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
          <span>{retryFeedback}</span>
        </div>
      )}

      {order.failureReason && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive flex items-start gap-2.5">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">ERP / Submission Notice</div>
            <div className="text-xs mt-0.5">{order.failureReason}</div>
          </div>
        </div>
      )}

      {/* Identity Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
            <Building2 className="h-4 w-4 text-primary" /> Dealership
          </div>
          <div className="text-sm font-bold text-foreground">{order.dealershipName}</div>
          <div className="font-mono text-muted-foreground">
            {order.dealershipCode} • ERP: {order.erpCustomerId}
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
            <User className="h-4 w-4 text-primary" /> Sales Representative
          </div>
          <div className="text-sm font-bold text-foreground">{order.salesRepName}</div>
          <div className="font-mono text-muted-foreground">ID: {order.salesRepId}</div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
            <Server className="h-4 w-4 text-primary" /> ERP Reference
          </div>
          <div className="text-sm font-bold font-mono text-foreground">
            {order.erpOrderId || "Pending Assignment"}
          </div>
          <div className="text-muted-foreground truncate" title={order.idempotencyKey}>
            Key: {order.idempotencyKey}
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 font-semibold text-sm">
          Order Line Items ({order.items.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/40 text-xs text-muted-foreground uppercase border-b border-border/60">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Discount</th>
                <th className="px-4 py-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {order.items.map((item) => (
                <tr key={item.sku}>
                  <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                  <td className="px-4 py-3 font-medium">
                    {item.name}
                    <span className="text-xs text-muted-foreground ml-1.5">({item.unit})</span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{item.quantity}</td>
                  <td className="px-4 py-3 text-right">
                    {order.currency} {item.unitPrice.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-600">
                    {item.discountAmount > 0
                      ? `-${order.currency} ${item.discountAmount.toLocaleString()} (${item.discountPercentage}%)`
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-bold">
                    {order.currency} {item.lineTotal.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-border/60 bg-muted/20 flex flex-col items-end space-y-1 text-sm">
          <div className="flex justify-between w-full sm:w-64 text-muted-foreground">
            <span>Subtotal</span>
            <span>
              {order.currency} {order.subtotal.toLocaleString()}
            </span>
          </div>
          {order.totalDiscount > 0 && (
            <div className="flex justify-between w-full sm:w-64 text-emerald-600">
              <span>Total Discount</span>
              <span>
                -{order.currency} {order.totalDiscount.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex justify-between w-full sm:w-64 text-base font-bold text-foreground pt-1 border-t border-border/50">
            <span>Grand Total</span>
            <span>
              {order.currency} {order.grandTotal.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Submission Timeline */}
      <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Clock className="h-4 w-4 text-primary" /> Submission Timeline
        </div>
        <div className="space-y-3">
          {order.timeline.map((evt, idx) => (
            <div key={idx} className="flex items-start gap-3 text-xs border-l-2 border-primary/30 pl-3 py-1">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <OrderStatusBadge status={evt.status} />
                  <span className="text-muted-foreground">
                    {new Date(evt.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-foreground mt-1">{evt.message}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
