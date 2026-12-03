import { NotificationDispatcher } from "./notification-dispatcher";

export async function notifyOrderEvent(params: {
  businessId: string;
  dealershipId: string;
  orderNumber: string;
  salesRepId?: string;
  eventType: "ORDER_SUBMITTED" | "ORDER_ERP_ACCEPTED" | "ORDER_ERP_REJECTED" | "ORDER_REQUIRES_ATTENTION";
  title: string;
  message: string;
}) {
  return NotificationDispatcher.dispatch({
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    recipientUserIds: params.salesRepId ? [params.salesRepId] : [],
    targetRoles: ["DEALERSHIP_ADMIN"],
    deduplicationKey: `order:${params.orderNumber}:${params.eventType}`,
    notificationType: params.eventType,
    category: "ORDERS",
    title: params.title,
    message: params.message,
    actionUrl: `/orders`,
    actionLabel: "View Orders",
    sourceType: "ORDER",
    sourceId: params.orderNumber,
  });
}

export async function notifyReconciliationEvent(params: {
  businessId: string;
  dealershipId?: string | null;
  reconciliationNumber: string;
  eventType: "DISCREPANCY_DETECTED" | "DISCREPANCY_RESOLVED";
  title: string;
  message: string;
}) {
  return NotificationDispatcher.dispatch({
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    targetRoles: ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"],
    deduplicationKey: `recon:${params.reconciliationNumber}:${params.eventType}`,
    notificationType: params.eventType,
    category: "RECONCILIATION",
    title: params.title,
    message: params.message,
    actionUrl: "/reconciliation",
    actionLabel: "Review Reconciliation",
    sourceType: "RECONCILIATION",
    sourceId: params.reconciliationNumber,
    isMandatory: params.eventType === "DISCREPANCY_DETECTED",
  });
}

export async function notifyTargetEvent(params: {
  businessId: string;
  dealershipId?: string | null;
  srId?: string | null;
  targetId: string;
  targetNumber: string;
  eventType: "TARGET_ASSIGNED" | "TARGET_UPDATED" | "TARGET_PAUSED" | "TARGET_CANCELLED";
  title: string;
  message: string;
}) {
  return NotificationDispatcher.dispatch({
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    recipientUserIds: params.srId ? [params.srId] : [],
    targetRoles: params.srId ? [] : ["DEALERSHIP_ADMIN"],
    deduplicationKey: `target:${params.targetId}:${params.eventType}`,
    notificationType: params.eventType,
    category: "TARGETS",
    title: params.title,
    message: params.message,
    actionUrl: `/targets/${params.targetId}`,
    actionLabel: "View Target",
    sourceType: "TARGET",
    sourceId: params.targetId,
  });
}
