import crypto from "crypto";
import { AuthContext } from "@/types/auth";
import { ForbiddenError } from "@/lib/auth/errors";
import { getAuthorizedBusinessId } from "@/lib/orders/mappers";
import { CustomOrderDocument } from "@/models/custom-order";
import { CustomOrderDTO } from "@/types/custom-orders/custom-order";

export function generateCustomOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CUS-${datePart}-${randPart}`;
}

export function buildCustomOrderScopeFilter(
  auth: AuthContext,
  requestedDealershipId?: string
): Record<string, unknown> {
  if (auth.role === "SOFTWARE_SUPER_ADMIN") {
    if (!auth.membership.permissions.includes("commercial:diagnostics:override")) {
      throw new ForbiddenError(
        "Software Super Admin role does not have commercial custom-order access."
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
        `Sales Representative cannot access custom orders for dealership '${requestedDealershipId}'.`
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
        `Dealership Admin cannot access custom orders for dealership '${requestedDealershipId}'.`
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

  throw new ForbiddenError("Unauthorized role for custom-order access.");
}

export function toCustomOrderDTO(doc: CustomOrderDocument): CustomOrderDTO {
  return {
    id: doc._id.toString(),
    customOrderNumber: doc.customOrderNumber,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    dealershipName: doc.dealershipName,
    dealershipCode: doc.dealershipCode,
    createdBy: doc.createdBy,
    createdByName: doc.createdByName,
    idempotencyKey: doc.idempotencyKey,
    source: doc.source,
    customerReference: doc.customerReference,
    title: doc.title,
    description: doc.description,
    specifications: doc.specifications,
    referenceSku: doc.referenceSku,
    requestedQuantity: doc.requestedQuantity,
    unit: doc.unit,
    customerNotes: doc.customerNotes,
    internalNotes: doc.internalNotes,
    pricingStatus: doc.pricingStatus,
    estimatedUnitPrice: doc.estimatedUnitPrice ?? null,
    confirmedUnitPrice: doc.confirmedUnitPrice ?? null,
    estimatedTotal: doc.estimatedTotal ?? null,
    confirmedTotal: doc.confirmedTotal ?? null,
    currency: doc.currency || "BDT",
    status: doc.status,
    validationCertainty: doc.validationCertainty,
    erpSyncStatus: doc.erpSyncStatus,
    degradedModeCaptured: Boolean(doc.degradedModeCaptured),
    degradedReason: doc.degradedReason ?? null,
    erpOrderId: doc.erpOrderId ?? null,
    retryCount: doc.retryCount || 0,
    lastRetryAt: doc.lastRetryAt ? new Date(doc.lastRetryAt).toISOString() : null,
    failureReason: doc.failureReason ?? null,
    rejectionReason: doc.rejectionReason ?? null,
    cancellationReason: doc.cancellationReason ?? null,
    submittedAt: doc.submittedAt ? new Date(doc.submittedAt).toISOString() : null,
    approvedAt: doc.approvedAt ? new Date(doc.approvedAt).toISOString() : null,
    erpAcceptedAt: doc.erpAcceptedAt ? new Date(doc.erpAcceptedAt).toISOString() : null,
    statusHistory: doc.statusHistory || [],
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}
