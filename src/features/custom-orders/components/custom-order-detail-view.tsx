"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Send,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { UserRole } from "@/types/auth";
import {
  useApproveCustomOrderMutation,
  useCancelCustomOrderMutation,
  useGetCustomOrderByIdQuery,
  useRejectCustomOrderMutation,
  useRetryCustomOrderMutation,
  useSubmitCustomOrderMutation,
  useUpdateCustomOrderMutation,
} from "@/features/custom-orders/api/custom-orders-api";
import {
  CustomOrderStatusBadge,
  DegradedCaptureBadge,
  ValidationCertaintyBadge,
} from "./custom-order-badges";
import { CustomOrderSpecsTimeline } from "./custom-order-specs-timeline";

export function CustomOrderDetailView({
  customOrderId,
  userRole,
}: {
  customOrderId: string;
  userRole: UserRole;
}) {
  const { data, isLoading, error, refetch } = useGetCustomOrderByIdQuery(customOrderId);
  const [submitOrder, { isLoading: isSubmitting }] = useSubmitCustomOrderMutation();
  const [approveOrder, { isLoading: isApproving }] = useApproveCustomOrderMutation();
  const [rejectOrder, { isLoading: isRejecting }] = useRejectCustomOrderMutation();
  const [cancelOrder, { isLoading: isCancelling }] = useCancelCustomOrderMutation();
  const [retryOrder, { isLoading: isRetrying }] = useRetryCustomOrderMutation();
  const [updateOrder, { isLoading: isUpdating }] = useUpdateCustomOrderMutation();

  const [reasonMode, setReasonMode] = useState<"REJECT" | "CANCEL" | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [confirmedPrice, setConfirmedPrice] = useState("");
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
          title="Custom Order Not Found"
          message="This custom order could not be loaded or you do not have permission to view it."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const ord = data.data;
  const isAdmin = userRole === "MOTHER_COMPANY_ADMIN" || userRole === "DEALERSHIP_ADMIN";
  const isTerminal =
    ord.status === "ERP_ACCEPTED" ||
    ord.status === "ERP_REJECTED" ||
    ord.status === "REJECTED" ||
    ord.status === "CANCELLED";
  const isBusy =
    isSubmitting || isApproving || isRejecting || isCancelling || isRetrying || isUpdating;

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
            href="/custom-orders"
            className="h-9 w-9 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-mono">{ord.customOrderNumber}</h1>
              <CustomOrderStatusBadge status={ord.status} />
              <ValidationCertaintyBadge certainty={ord.validationCertainty} />
              {ord.degradedModeCaptured && <DegradedCaptureBadge erpSyncStatus={ord.erpSyncStatus} />}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {ord.dealershipName} ({ord.dealershipCode}) • Created by {ord.createdByName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {ord.status === "DRAFT" && (
            <Button disabled={isBusy} onClick={() => runAction(() => submitOrder(ord.id).unwrap())} className="gap-1.5">
              <Send className="h-4 w-4" /> Submit
            </Button>
          )}
          {!isTerminal && (ord.status === "PENDING_ERP" || ord.validationCertainty === "ERP_VALIDATION_PENDING") && (
            <Button disabled={isBusy} onClick={() => runAction(() => retryOrder(ord.id).unwrap())} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`} />
              Retry ERP Validation
            </Button>
          )}
          {isAdmin && ord.status === "SUBMITTED" && (
            <Button
              variant="outline"
              disabled={isBusy}
              onClick={() =>
                runAction(() => updateOrder({ id: ord.id, body: { status: "UNDER_REVIEW" } }).unwrap())
              }
            >
              Mark Under Review
            </Button>
          )}
          {isAdmin &&
            (ord.status === "SUBMITTED" ||
              ord.status === "UNDER_REVIEW" ||
              ord.status === "AWAITING_CUSTOMER_CONFIRMATION" ||
              ord.status === "PENDING_ERP") && (
              <Button
                disabled={isBusy}
                onClick={() =>
                  runAction(() =>
                    approveOrder({
                      id: ord.id,
                      body: {
                        confirmedUnitPrice:
                          confirmedPrice.trim() ? Number(confirmedPrice) : undefined,
                        attemptErpSubmission: true,
                      },
                    }).unwrap()
                  )
                }
                className="gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" /> Approve
              </Button>
            )}
          {isAdmin && !isTerminal && ord.status !== "APPROVED" && (
            <Button variant="destructive" disabled={isBusy} onClick={() => setReasonMode("REJECT")} className="gap-1.5">
              <XCircle className="h-4 w-4" /> Reject
            </Button>
          )}
          {!isTerminal && (
            <Button variant="outline" disabled={isBusy} onClick={() => setReasonMode("CANCEL")}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      {ord.degradedModeCaptured && ord.validationCertainty === "ERP_VALIDATION_PENDING" && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
          <WifiOff className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              Captured Locally in Degraded Mode — This request has not yet been accepted by ERP.
            </div>
            <div className="mt-0.5">
              ERP validation is pending ({ord.degradedReason || "ERP unavailable"}). Use &quot;Retry ERP Validation&quot; once connectivity is restored.
            </div>
          </div>
        </div>
      )}

      {ord.erpSyncStatus === "UNSUPPORTED_CAPABILITY" && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3.5 text-xs text-blue-700 dark:text-blue-300">
          ERP Capability Notice: The active ERP provider does not support automated custom-order submission. This custom order is managed through local administrative approval.
        </div>
      )}

      {reasonMode && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="text-sm font-semibold">
            {reasonMode === "REJECT" ? "Reject Custom Order" : "Cancel Custom Order"}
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
                    ? rejectOrder({ id: ord.id, body: { reason: reasonText.trim() } }).unwrap()
                    : cancelOrder({ id: ord.id, body: { reason: reasonText.trim() } }).unwrap()
                )
              }
            >
              Confirm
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

      <CustomOrderSpecsTimeline
        ord={ord}
        isAdmin={isAdmin}
        isTerminal={isTerminal}
        confirmedPrice={confirmedPrice}
        onConfirmedPriceChange={setConfirmedPrice}
      />
    </div>
  );
}
