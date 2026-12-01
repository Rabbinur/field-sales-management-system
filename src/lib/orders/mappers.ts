import crypto from "crypto";
import { AuthContext } from "@/types/auth";
import { ForbiddenError } from "@/lib/auth/errors";
import { OrderDocument } from "@/models/order";
import { OrderDTO } from "@/types/orders/order";

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${randPart}`;
}

export function getAuthorizedBusinessId(auth: AuthContext): string {
  const businessId = auth.membership.businessId;
  if (!businessId || typeof businessId !== "string" || businessId.trim().length === 0) {
    throw new ForbiddenError("User membership is missing an authoritative organization/businessId.");
  }
  return businessId;
}

/**
 * Builds strict MongoDB scope filter enforcing tenant, dealership, and SR ownership boundaries.
 */
export function buildOrderScopeFilter(
  auth: AuthContext,
  requestedDealershipId?: string
): Record<string, unknown> {
  if (auth.role === "SOFTWARE_SUPER_ADMIN") {
    if (!auth.membership.permissions.includes("commercial:diagnostics:override")) {
      throw new ForbiddenError("Software Super Admin role does not have commercial order access.");
    }
  }

  const businessId = getAuthorizedBusinessId(auth);
  const filter: Record<string, unknown> = { businessId };

  if (auth.role === "SALES_REPRESENTATIVE") {
    if (!auth.membership.dealershipId) {
      throw new ForbiddenError("Sales Representative has no assigned dealership.");
    }
    if (requestedDealershipId && requestedDealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError(
        `Sales Representative cannot access orders for dealership '${requestedDealershipId}'.`
      );
    }
    filter.dealershipId = auth.membership.dealershipId;
    filter.salesRepId = auth.user.id;
    return filter;
  }

  if (auth.role === "DEALERSHIP_ADMIN") {
    if (!auth.membership.dealershipId) {
      throw new ForbiddenError("Dealership Admin has no assigned dealership.");
    }
    if (requestedDealershipId && requestedDealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError(
        `Dealership Admin cannot access orders for dealership '${requestedDealershipId}'.`
      );
    }
    filter.dealershipId = auth.membership.dealershipId;
    return filter;
  }

  if (auth.role === "MOTHER_COMPANY_ADMIN") {
    const allowed = auth.membership.allowedDealershipIds || [];
    if (requestedDealershipId) {
      if (!allowed.includes(requestedDealershipId)) {
        throw new ForbiddenError(
          `Mother Company Admin is not authorized for dealership '${requestedDealershipId}'.`
        );
      }
      filter.dealershipId = requestedDealershipId;
    } else {
      filter.dealershipId = { $in: allowed };
    }
    return filter;
  }

  throw new ForbiddenError("Unauthorized role for order access.");
}

export function toOrderDTO(doc: OrderDocument): OrderDTO {
  return {
    id: doc._id.toString(),
    orderNumber: doc.orderNumber,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    dealershipName: doc.dealershipName,
    dealershipCode: doc.dealershipCode,
    erpCustomerId: doc.erpCustomerId,
    salesRepId: doc.salesRepId,
    salesRepName: doc.salesRepName,
    erpOrderId: doc.erpOrderId ?? null,
    idempotencyKey: doc.idempotencyKey,
    source: doc.source,
    items: (doc.items || []).map((item) => ({
      productId: item.productId,
      erpProductId: item.erpProductId,
      sku: item.sku,
      name: item.name,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPercentage: item.discountPercentage,
      discountAmount: item.discountAmount,
      lineSubtotal: item.lineSubtotal,
      lineTotal: item.lineTotal,
    })),
    totalQuantity: doc.totalQuantity,
    subtotal: doc.subtotal,
    totalDiscount: doc.totalDiscount,
    grandTotal: doc.grandTotal,
    currency: doc.currency || "BDT",
    status: doc.status,
    erpSyncStatus: doc.erpSyncStatus,
    notes: doc.notes,
    failureReason: doc.failureReason ?? null,
    erpMessage: doc.erpMessage ?? null,
    isMock: Boolean(doc.isMock),
    submittedAt: doc.submittedAt ? new Date(doc.submittedAt).toISOString() : new Date().toISOString(),
    erpAcceptedAt: doc.erpAcceptedAt ? new Date(doc.erpAcceptedAt).toISOString() : null,
    timeline: doc.timeline || [],
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}
