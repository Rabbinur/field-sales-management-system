import { CustomOrderStatus } from "@/types/custom-orders/custom-order";
import { UserRole } from "@/types/auth";
import { ERPIntegrationError } from "@/types/erp/errors";
import { ForbiddenError } from "@/lib/auth/errors";

export const TERMINAL_CUSTOM_ORDER_STATUSES: ReadonlySet<CustomOrderStatus> = new Set([
  "ERP_ACCEPTED",
  "ERP_REJECTED",
  "REJECTED",
  "CANCELLED",
]);

export const CUSTOM_ORDER_TRANSITIONS: Record<CustomOrderStatus, readonly CustomOrderStatus[]> = {
  DRAFT: ["SUBMITTED", "PENDING_ERP", "CANCELLED"],
  SUBMITTED: [
    "UNDER_REVIEW",
    "AWAITING_CUSTOMER_CONFIRMATION",
    "APPROVED",
    "REJECTED",
    "CANCELLED",
  ],
  UNDER_REVIEW: ["AWAITING_CUSTOMER_CONFIRMATION", "APPROVED", "REJECTED", "CANCELLED"],
  AWAITING_CUSTOMER_CONFIRMATION: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["PENDING_ERP", "ERP_ACCEPTED", "ERP_REJECTED", "CANCELLED"],
  PENDING_ERP: ["UNDER_REVIEW", "APPROVED", "ERP_ACCEPTED", "ERP_REJECTED", "CANCELLED"],
  ERP_ACCEPTED: [],
  ERP_REJECTED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const ADMIN_ONLY_CUSTOM_TARGETS: ReadonlySet<CustomOrderStatus> = new Set([
  "UNDER_REVIEW",
  "AWAITING_CUSTOMER_CONFIRMATION",
  "APPROVED",
  "REJECTED",
]);

export function assertValidCustomOrderTransition(
  from: CustomOrderStatus,
  to: CustomOrderStatus,
  actorRole: UserRole
): void {
  if (ADMIN_ONLY_CUSTOM_TARGETS.has(to) && actorRole === "SALES_REPRESENTATIVE") {
    throw new ForbiddenError(
      `Sales Representatives are not authorized to transition a custom order to '${to}'.`
    );
  }

  const allowed = CUSTOM_ORDER_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new ERPIntegrationError({
      message: `Invalid custom order status transition from '${from}' to '${to}'.`,
      category: "CONFLICT",
      statusCode: 409,
      isTransient: false,
    });
  }
}
