"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  User,
  Calendar,
  CheckCircle2,
  XCircle,
  Send,
  AlertTriangle,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { UserRole } from "@/types/auth";
import {
  useCancelPreOrderMutation,
  useConfirmPreOrderMutation,
  useGetPreOrderByIdQuery,
  useRejectPreOrderMutation,
  useSubmitPreOrderMutation,
  useUpdatePreOrderMutation,
} from "@/features/pre-orders/api/pre-orders-api";
import { PreOrderStatusBadge } from "./pre-order-status-badge";
import { PreOrderItemsAndHistory } from "./pre-order-items-history";

interface PreOrderDetailViewProps {
  preOrderId: string;
  userRole: UserRole;
}

export function PreOrderDetailView({ preOrderId, userRole }: PreOrderDetailViewProps) {
  const { data, isLoading, error, refetch } = useGetPreOrderByIdQuery(preOrderId);
  const [submitPreOrder, { isLoading: isSubmitting }] = useSubmitPreOrderMutation();
  const [confirmPreOrder, { isLoading: isConfirming }] = useConfirmPreOrderMutation();
  const [rejectPreOrder, { isLoading: isRejecting }] = useRejectPreOrderMutation();
  const [cancelPreOrder, { isLoading: isCancelling }] = useCancelPreOrderMutation();
  const [updatePreOrder, { isLoading: isUpdating }] = useUpdatePreOrderMutation();

  const [reasonMode, setReasonMode] = useState<"REJECT" | "CANCEL" | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  if (error || !data?.data) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <ErrorState
          title="Pre-Order Not Found"
          message="This pre-order could not be loaded or you do not have permission to view it."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const po = data.data;
  const isAdmin = userRole === "MOTHER_COMPANY_ADMIN" || userRole === "DEALERSHIP_ADMIN";
  const isTerminal =
    po.status === "READY_FOR_FULFILLMENT" || po.status === "CANCELLED" || po.status === "REJECTED";
  const isBusy = isSubmitting || isConfirming || isRejecting || isCancelling || isUpdating;

  const runAction = async (fn: () => Promise<unknown>) => {
    try {
      setActionError(null);
      await fn();
      setReasonMode(null);
      setReasonText("");
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "data" in err
          ? (err as { data?: { error?: string } }).data?.error || "Action failed."
          : "Action failed.";
      setActionError(msg);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/60">
        <div className="flex items-center gap-3">
          <Link
            href="/pre-orders"
            className="h-9 w-9 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-mono text-foreground">
                {po.preOrderNumber}
              </h1>
              <PreOrderStatusBadge status={po.status} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Created {new Date(po.createdAt).toLocaleString()} • Local Pre-Order Workflow
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {po.status === "DRAFT" && (
            <Button disabled={isBusy} onClick={() => runAction(() => submitPreOrder(po.id).unwrap())} className="gap-1.5">
              <Send className="h-4 w-4" /> Submit Pre-Order
            </Button>
          )}
          {isAdmin && (po.status === "SUBMITTED" || po.status === "UNDER_REVIEW" || po.status === "PARTIALLY_AVAILABLE") && (
            <Button
              disabled={isBusy}
              onClick={() =>
                runAction(() =>
                  confirmPreOrder({
                    id: po.id,
                    body: expectedDate ? { expectedAvailabilityDate: expectedDate } : undefined,
                  }).unwrap()
                )
              }
              className="gap-1.5"
            >
              <CheckCircle2 className="h-4 w-4" /> Confirm Pre-Order
            </Button>
          )}
          {isAdmin && po.status === "SUBMITTED" && (
            <Button
              variant="outline"
              disabled={isBusy}
              onClick={() =>
                runAction(() => updatePreOrder({ id: po.id, body: { status: "UNDER_REVIEW" } }).unwrap())
              }
            >
              Mark Under Review
            </Button>
          )}
          {isAdmin && po.status === "CONFIRMED" && (
            <Button
              variant="outline"
              disabled={isBusy}
              onClick={() =>
                runAction(() =>
                  updatePreOrder({ id: po.id, body: { status: "READY_FOR_FULFILLMENT" } }).unwrap()
                )
              }
            >
              Mark Ready for Fulfillment
            </Button>
          )}
          {isAdmin && (po.status === "SUBMITTED" || po.status === "UNDER_REVIEW") && (
            <Button variant="destructive" disabled={isBusy} onClick={() => setReasonMode("REJECT")} className="gap-1.5">
              <XCircle className="h-4 w-4" /> Reject
            </Button>
          )}
          {!isTerminal && (
            <Button variant="outline" disabled={isBusy} onClick={() => setReasonMode("CANCEL")}>
              Cancel Pre-Order
            </Button>
          )}
        </div>
      </div>

      {reasonMode && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="text-sm font-semibold">
            {reasonMode === "REJECT" ? "Reject Pre-Order" : "Cancel Pre-Order"} — Provide Reason
          </div>
          <Input
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder="Enter reason (minimum 3 characters)..."
          />
          <div className="flex gap-2">
            <Button
              variant={reasonMode === "REJECT" ? "destructive" : "default"}
              disabled={reasonText.trim().length < 3 || isBusy}
              onClick={() =>
                runAction(() =>
                  reasonMode === "REJECT"
                    ? rejectPreOrder({ id: po.id, body: { reason: reasonText.trim() } }).unwrap()
                    : cancelPreOrder({ id: po.id, body: { reason: reasonText.trim() } }).unwrap()
                )
              }
            >
              Confirm {reasonMode === "REJECT" ? "Rejection" : "Cancellation"}
            </Button>
            <Button variant="ghost" onClick={() => setReasonMode(null)}>
              Close
            </Button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {(po.rejectionReason || po.cancellationReason) && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
          <strong>{po.rejectionReason ? "Rejection Reason: " : "Cancellation Reason: "}</strong>
          {po.rejectionReason || po.cancellationReason}
        </div>
      )}

      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          ERP Boundary: Advance demand is managed locally in FSMS (ERP Sync: <strong>{po.erpSyncStatus}</strong>).
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-1 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
            <Building2 className="h-4 w-4 text-primary" /> Dealership
          </div>
          <div className="text-sm font-bold">{po.dealershipName}</div>
          <div className="font-mono text-muted-foreground">{po.dealershipCode}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-1 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
            <User className="h-4 w-4 text-primary" /> Created By
          </div>
          <div className="text-sm font-bold">{po.createdByName}</div>
          <div className="font-mono text-muted-foreground">{po.source}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
            <Calendar className="h-4 w-4 text-primary" /> Expected Availability
          </div>
          <div className="text-sm font-bold">
            {po.expectedAvailabilityDate
              ? new Date(po.expectedAvailabilityDate).toLocaleDateString()
              : "To Be Determined"}
          </div>
          {isAdmin && !isTerminal && (
            <div className="flex gap-1.5 pt-1">
              <Input
                type="date"
                aria-label="Update expected availability date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="h-8 text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={!expectedDate || isBusy}
                onClick={() =>
                  runAction(() =>
                    updatePreOrder({ id: po.id, body: { expectedAvailabilityDate: expectedDate } }).unwrap()
                  )
                }
                className="h-8 text-xs"
              >
                Save
              </Button>
            </div>
          )}
        </div>
      </div>

      <PreOrderItemsAndHistory po={po} />
    </div>
  );
}
