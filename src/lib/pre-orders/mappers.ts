import crypto from "crypto";
import { AuthContext } from "@/types/auth";
import { ForbiddenError } from "@/lib/auth/errors";
import { getAuthorizedBusinessId } from "@/lib/orders/mappers";
import { PreOrderDocument } from "@/models/pre-order";
import { PreOrderDTO } from "@/types/pre-orders/pre-order";

export function generatePreOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PRE-${datePart}-${randPart}`;
}

/**
 * Enforces strict tenant, dealership, and SR ownership boundaries for pre-orders.
 */
export function buildPreOrderScopeFilter(
  auth: AuthContext,
  requestedDealershipId?: string
): Record<string, unknown> {
  if (auth.role === "SOFTWARE_SUPER_ADMIN") {
    if (!auth.membership.permissions.includes("commercial:diagnostics:override")) {
      throw new ForbiddenError(
        "Software Super Admin role does not have commercial pre-order access."
      );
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
        `Sales Representative cannot access pre-orders for dealership '${requestedDealershipId}'.`
      );
    }
    filter.dealershipId = auth.membership.dealershipId;
    filter.createdBy = auth.user.id;
    return filter;
  }

  if (auth.role === "DEALERSHIP_ADMIN") {
    if (!auth.membership.dealershipId) {
      throw new ForbiddenError("Dealership Admin has no assigned dealership.");
    }
    if (requestedDealershipId && requestedDealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError(
        `Dealership Admin cannot access pre-orders for dealership '${requestedDealershipId}'.`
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

  throw new ForbiddenError("Unauthorized role for pre-order access.");
}

export function toPreOrderDTO(doc: PreOrderDocument): PreOrderDTO {
  return {
    id: doc._id.toString(),
    preOrderNumber: doc.preOrderNumber,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    dealershipName: doc.dealershipName,
    dealershipCode: doc.dealershipCode,
    createdBy: doc.createdBy,
    createdByName: doc.createdByName,
    idempotencyKey: doc.idempotencyKey,
    source: doc.source,
    items: (doc.items || []).map((i) => ({
      productId: i.productId,
      erpProductId: i.erpProductId,
      sku: i.sku,
      productName: i.productName,
      unit: i.unit,
      requestedQuantity: i.requestedQuantity,
      unitPrice: i.unitPrice,
      discountPercentage: i.discountPercentage,
      discountAmount: i.discountAmount,
      lineSubtotal: i.lineSubtotal,
      lineTotal: i.lineTotal,
    })),
    totalQuantity: doc.totalQuantity,
    subtotal: doc.subtotal,
    totalDiscount: doc.totalDiscount,
    totalAmount: doc.totalAmount,
    currency: doc.currency || "BDT",
    status: doc.status,
    erpSyncStatus: doc.erpSyncStatus || "NOT_APPLICABLE",
    expectedAvailabilityDate: doc.expectedAvailabilityDate
      ? new Date(doc.expectedAvailabilityDate).toISOString()
      : null,
    notes: doc.notes,
    internalNotes: doc.internalNotes,
    cancellationReason: doc.cancellationReason ?? null,
    rejectionReason: doc.rejectionReason ?? null,
    submittedAt: doc.submittedAt ? new Date(doc.submittedAt).toISOString() : null,
    confirmedAt: doc.confirmedAt ? new Date(doc.confirmedAt).toISOString() : null,
    statusHistory: doc.statusHistory || [],
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}
