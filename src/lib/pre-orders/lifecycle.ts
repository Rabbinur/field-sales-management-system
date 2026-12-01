import { PreOrderStatus } from "@/types/pre-orders/pre-order";
import { UserRole } from "@/types/auth";
import { ERPIntegrationError } from "@/types/erp/errors";
import { ForbiddenError } from "@/lib/auth/errors";

export const TERMINAL_PRE_ORDER_STATUSES: ReadonlySet<PreOrderStatus> = new Set([
  "READY_FOR_FULFILLMENT",
  "CANCELLED",
  "REJECTED",
]);

export const PRE_ORDER_TRANSITIONS: Record<PreOrderStatus, readonly PreOrderStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"],
  SUBMITTED: ["UNDER_REVIEW", "CONFIRMED", "PARTIALLY_AVAILABLE", "REJECTED", "CANCELLED"],
  UNDER_REVIEW: ["CONFIRMED", "PARTIALLY_AVAILABLE", "REJECTED", "CANCELLED"],
  PARTIALLY_AVAILABLE: ["CONFIRMED", "READY_FOR_FULFILLMENT", "CANCELLED"],
  CONFIRMED: ["READY_FOR_FULFILLMENT", "CANCELLED"],
  READY_FOR_FULFILLMENT: [],
  CANCELLED: [],
  REJECTED: [],
};

export const ADMIN_ONLY_PRE_ORDER_TARGETS: ReadonlySet<PreOrderStatus> = new Set([
  "UNDER_REVIEW",
  "CONFIRMED",
  "PARTIALLY_AVAILABLE",
  "READY_FOR_FULFILLMENT",
  "REJECTED",
]);

export function isValidPreOrderTransition(from: PreOrderStatus, to: PreOrderStatus): boolean {
  const allowed = PRE_ORDER_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

export function assertValidPreOrderTransition(
  from: PreOrderStatus,
  to: PreOrderStatus,
  actorRole: UserRole
): void {
  if (ADMIN_ONLY_PRE_ORDER_TARGETS.has(to) && actorRole === "SALES_REPRESENTATIVE") {
    throw new ForbiddenError(
      `Sales Representatives are not authorized to transition a pre-order to '${to}'.`
    );
  }

  if (!isValidPreOrderTransition(from, to)) {
    throw new ERPIntegrationError({
      message: `Invalid pre-order status transition from '${from}' to '${to}'.`,
      category: "CONFLICT",
      statusCode: 409,
      isTransient: false,
    });
  }
}
