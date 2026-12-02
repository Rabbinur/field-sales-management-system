import { OrderDocument } from "@/models/order";
import { IntegrationOutboxDocument } from "@/models/integration-outbox";
import { ERPOrderDTO, ERPOrderStatusResult } from "@/types/erp/contracts";
import {
  DiscrepancySeverity,
  DiscrepancyType,
  ResolutionType,
} from "@/types/reconciliation/reconciliation";

export interface ComparisonEvaluation {
  hasDiscrepancy: boolean;
  discrepancyType?: DiscrepancyType;
  severity?: DiscrepancySeverity;
  differenceSummary: string;
  suggestedAction: string;
  autoResolvable: boolean;
  resolutionRule?: ResolutionType;
  requiresManualReview: boolean;
  evidenceSource: string;
  localSnapshot: Record<string, unknown>;
  erpSnapshot: Record<string, unknown> | null;
}

export function compareRegularOrderState(
  order: Pick<
    OrderDocument,
    "orderNumber" | "status" | "erpSyncStatus" | "erpOrderId" | "grandTotal" | "currency"
  >,
  erpOrder: ERPOrderDTO | null,
  erpStatus: ERPOrderStatusResult | null
): ComparisonEvaluation {
  const localSnapshot = {
    orderNumber: order.orderNumber,
    status: order.status,
    erpSyncStatus: order.erpSyncStatus,
    erpOrderId: order.erpOrderId ?? null,
    grandTotal: order.grandTotal,
    currency: order.currency,
  };

  if (!order.erpOrderId && order.status === "PENDING_ERP") {
    return {
      hasDiscrepancy: true,
      discrepancyType: "UNCERTAIN_SUBMISSION",
      severity: "HIGH",
      differenceSummary:
        "Local order is PENDING_ERP without an external ERP order reference. Must verify before retrying.",
      suggestedAction: "Inspect outbox event or manually verify in ERP before re-submitting.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "Local Order & Missing ERP Reference",
      localSnapshot,
      erpSnapshot: null,
    };
  }

  if (order.erpOrderId && !erpOrder && !erpStatus) {
    return {
      hasDiscrepancy: true,
      discrepancyType: "ERP_RECORD_NOT_FOUND",
      severity: "HIGH",
      differenceSummary: `Local order references ERP ID '${order.erpOrderId}', but ERP returned no record.`,
      suggestedAction: "Verify ERP ledger manually before changing local status.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "ERP OrderProvider.getOrderByExternalId",
      localSnapshot,
      erpSnapshot: null,
    };
  }

  const erpSnapshot: Record<string, unknown> = {
    externalOrderId: erpOrder?.externalOrderId || erpStatus?.externalOrderId,
    erpOrderStatus: erpOrder?.status || null,
    erpFulfillmentStatus: erpStatus?.status || null,
    totalAmount: erpOrder?.totalAmount ?? null,
  };

  if (erpOrder && Math.abs(order.grandTotal - erpOrder.totalAmount) > 0.01) {
    return {
      hasDiscrepancy: true,
      discrepancyType: "LOCAL_DATA_MISMATCH",
      severity: "CRITICAL",
      differenceSummary: `Grand total mismatch: local ${order.grandTotal} vs ERP ${erpOrder.totalAmount}.`,
      suggestedAction: "Financial discrepancy requires administrative manual review.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "ERP OrderProvider.getOrderByExternalId",
      localSnapshot,
      erpSnapshot,
    };
  }

  if (order.status === "PENDING_ERP" && erpOrder?.status === "ACCEPTED") {
    return {
      hasDiscrepancy: true,
      discrepancyType: "STATUS_MISMATCH",
      severity: "HIGH",
      differenceSummary: `Order is PENDING_ERP locally, but ERP confirmed ACCEPTED (${erpOrder.externalOrderId}).`,
      suggestedAction: "Safely update local order status to ERP_ACCEPTED.",
      autoResolvable: true,
      resolutionRule: "AUTO_SYNC_LOCAL_STATUS",
      requiresManualReview: false,
      evidenceSource: "ERP OrderProvider.getOrderByExternalId",
      localSnapshot,
      erpSnapshot,
    };
  }

  if (order.status === "PENDING_ERP" && erpOrder?.status === "REJECTED") {
    return {
      hasDiscrepancy: true,
      discrepancyType: "ERP_REJECTED",
      severity: "MEDIUM",
      differenceSummary: "Order is PENDING_ERP locally, but ERP status is REJECTED.",
      suggestedAction: "Record verified ERP rejection on local order.",
      autoResolvable: true,
      resolutionRule: "AUTO_RECORD_ERP_REJECTION",
      requiresManualReview: false,
      evidenceSource: "ERP OrderProvider.getOrderByExternalId",
      localSnapshot,
      erpSnapshot,
    };
  }

  if (order.status === "ERP_ACCEPTED" && erpStatus?.status === "CANCELLED") {
    return {
      hasDiscrepancy: true,
      discrepancyType: "STATUS_MISMATCH",
      severity: "HIGH",
      differenceSummary: "Local order is ERP_ACCEPTED, but ERP fulfillment status is CANCELLED.",
      suggestedAction: "Requires manual review; terminal local status is never overridden automatically.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "ERP OrderProvider.getOrderStatus",
      localSnapshot,
      erpSnapshot,
    };
  }

  return {
    hasDiscrepancy: false,
    differenceSummary: "Local order state matches authoritative ERP state.",
    suggestedAction: "No action required.",
    autoResolvable: false,
    requiresManualReview: false,
    evidenceSource: "ERP OrderProvider",
    localSnapshot,
    erpSnapshot,
  };
}

export function compareOutboxEventState(
  event: Pick<
    IntegrationOutboxDocument,
    "eventId" | "eventType" | "status" | "retryCount" | "leasedUntil" | "idempotencyKey"
  >,
  linkedOrder: Pick<OrderDocument, "orderNumber" | "status" | "erpOrderId"> | null,
  now = new Date()
): ComparisonEvaluation {
  const localSnapshot = {
    eventId: event.eventId,
    eventType: event.eventType,
    status: event.status,
    retryCount: event.retryCount,
    leasedUntil: event.leasedUntil ? new Date(event.leasedUntil).toISOString() : null,
    linkedOrderStatus: linkedOrder?.status ?? null,
    linkedErpOrderId: linkedOrder?.erpOrderId ?? null,
  };

  if (event.status === "PROCESSING" && event.leasedUntil && new Date(event.leasedUntil) < now) {
    return {
      hasDiscrepancy: true,
      discrepancyType: "OUTBOX_LEASE_EXPIRED",
      severity: "MEDIUM",
      differenceSummary: `Outbox event ${event.eventId} has an expired processing lease.`,
      suggestedAction: "Release expired lease and return event to FAILED state for safe retry.",
      autoResolvable: true,
      resolutionRule: "AUTO_RESET_EXPIRED_LEASE",
      requiresManualReview: false,
      evidenceSource: "IntegrationOutbox Lease Check",
      localSnapshot,
      erpSnapshot: null,
    };
  }

  if (
    (event.status === "PENDING" || event.status === "FAILED") &&
    linkedOrder?.status === "ERP_ACCEPTED" &&
    linkedOrder.erpOrderId
  ) {
    return {
      hasDiscrepancy: true,
      discrepancyType: "OUTBOX_STALE",
      severity: "MEDIUM",
      differenceSummary: `Outbox event ${event.eventId} is ${event.status}, but linked order is already ERP_ACCEPTED (${linkedOrder.erpOrderId}).`,
      suggestedAction: "Mark outbox event SUCCEEDED without re-submitting to ERP.",
      autoResolvable: true,
      resolutionRule: "AUTO_MARK_OUTBOX_SUCCEEDED",
      requiresManualReview: false,
      evidenceSource: "Linked Order ERP_ACCEPTED Confirmation",
      localSnapshot,
      erpSnapshot: { externalOrderId: linkedOrder.erpOrderId, status: "ACCEPTED" },
    };
  }

  if (event.status === "DEAD_LETTER") {
    return {
      hasDiscrepancy: true,
      discrepancyType: "OUTBOX_STALE",
      severity: "HIGH",
      differenceSummary: `Outbox event ${event.eventId} reached DEAD_LETTER after ${event.retryCount} retries.`,
      suggestedAction: "Administrative review required for dead-letter outbox event.",
      autoResolvable: false,
      requiresManualReview: true,
      evidenceSource: "IntegrationOutbox Dead-Letter Queue",
      localSnapshot,
      erpSnapshot: null,
    };
  }

  return {
    hasDiscrepancy: false,
    differenceSummary: "Outbox event state is consistent.",
    suggestedAction: "No action required.",
    autoResolvable: false,
    requiresManualReview: false,
    evidenceSource: "IntegrationOutbox",
    localSnapshot,
    erpSnapshot: null,
  };
}

export {
  compareCustomOrderState,
  compareProductSyncState,
} from "./catalog-custom-comparator";
