import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole } from "@/lib/auth/authorization";
import { ERPService } from "@/lib/erp/erp-service";
import { IdempotencyService } from "@/lib/erp/idempotency-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { ERPIntegrationError } from "@/types/erp/errors";
import { roundCurrency } from "@/lib/orders/mappers";
import { CustomOrderDTO } from "@/types/custom-orders/custom-order";
import { isTransientErpFailure } from "./degraded-detector";
import { assertValidCustomOrderTransition, TERMINAL_CUSTOM_ORDER_STATUSES } from "./lifecycle";
import { toCustomOrderDTO } from "./mappers";
import { CustomOrderQueryService } from "./query-service";

export async function submitDraftCustomOrder(
  auth: AuthContext,
  id: string
): Promise<CustomOrderDTO> {
  await connectDB();
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
  const doc = await CustomOrderQueryService.findScopedDoc(auth, id);
  assertValidCustomOrderTransition(doc.status, "SUBMITTED", auth.role);

  const now = new Date();
  const prev = doc.status;
  doc.status = doc.degradedModeCaptured ? "PENDING_ERP" : "SUBMITTED";
  doc.submittedAt = now;
  doc.statusHistory.push({
    status: doc.status,
    previousStatus: prev,
    validationCertainty: doc.validationCertainty,
    note: "Draft custom order submitted for review.",
    actorId: auth.user.id,
    actorName: auth.user.name,
    actorRole: auth.role,
    timestamp: now.toISOString(),
  });
  await doc.save();
  return toCustomOrderDTO(doc);
}

export async function retryCustomOrderValidation(
  auth: AuthContext,
  id: string
): Promise<CustomOrderDTO> {
  await connectDB();
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
  const doc = await CustomOrderQueryService.findScopedDoc(auth, id);

  if (TERMINAL_CUSTOM_ORDER_STATUSES.has(doc.status)) {
    throw new ERPIntegrationError({
      message: "Cannot retry a finalized custom order.",
      category: "CONFLICT",
      statusCode: 409,
      isTransient: false,
    });
  }

  await IdempotencyService.beginRequest({
    key: `field-sales:${doc.businessId}:${doc.dealershipId}:retry-${doc._id.toString()}-${doc.retryCount + 1}`,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    payload: { id: doc._id.toString(), retry: doc.retryCount + 1 },
  });

  doc.retryCount += 1;
  doc.lastRetryAt = new Date();

  try {
    const provider = await ERPService.getProvider(doc.businessId, doc.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(doc.businessId, provider.providerType);
    const ctx = {
      businessId: doc.businessId,
      dealershipId: doc.dealershipId,
      correlationId: `retry-${crypto.randomUUID()}`,
    };

    if (doc.referenceSku) {
      const price = await breaker.execute(() =>
        provider.getPrice(ctx, { sku: doc.referenceSku!, quantity: doc.requestedQuantity })
      );
      doc.estimatedUnitPrice = price.effectivePrice;
      doc.estimatedTotal = roundCurrency(price.effectivePrice * doc.requestedQuantity);
      doc.pricingStatus = "ESTIMATED";
    } else {
      await breaker.execute(() => provider.checkHealth(ctx));
    }

    const prev = doc.status;
    doc.validationCertainty = "ERP_VALIDATED";
    doc.erpSyncStatus = "UNSUPPORTED_CAPABILITY";
    doc.status = "UNDER_REVIEW";
    doc.failureReason = null;
    doc.statusHistory.push({
      status: "UNDER_REVIEW",
      previousStatus: prev,
      validationCertainty: "ERP_VALIDATED",
      note: "ERP connectivity recovered; reference validation completed and queued for admin review.",
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: new Date().toISOString(),
    });
  } catch (err: unknown) {
    if (!isTransientErpFailure(err)) {
      doc.validationCertainty = "VALIDATION_FAILED";
    }
    doc.failureReason = err instanceof Error ? err.message : String(err);
    doc.statusHistory.push({
      status: doc.status,
      validationCertainty: doc.validationCertainty,
      note: `Retry #${doc.retryCount} failed: ${doc.failureReason}`,
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: new Date().toISOString(),
    });
  }

  await doc.save();
  return toCustomOrderDTO(doc);
}

export async function rejectCustomOrderAction(
  auth: AuthContext,
  id: string,
  reason: string
): Promise<CustomOrderDTO> {
  await connectDB();
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
  const doc = await CustomOrderQueryService.findScopedDoc(auth, id);
  assertValidCustomOrderTransition(doc.status, "REJECTED", auth.role);

  const prev = doc.status;
  doc.status = "REJECTED";
  doc.rejectionReason = reason;
  doc.statusHistory.push({
    status: "REJECTED",
    previousStatus: prev,
    validationCertainty: doc.validationCertainty,
    note: `Rejected: ${reason}`,
    actorId: auth.user.id,
    actorName: auth.user.name,
    actorRole: auth.role,
    timestamp: new Date().toISOString(),
  });
  await doc.save();
  return toCustomOrderDTO(doc);
}

export async function cancelCustomOrderAction(
  auth: AuthContext,
  id: string,
  reason: string
): Promise<CustomOrderDTO> {
  await connectDB();
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
  const doc = await CustomOrderQueryService.findScopedDoc(auth, id);
  assertValidCustomOrderTransition(doc.status, "CANCELLED", auth.role);

  const prev = doc.status;
  doc.status = "CANCELLED";
  doc.cancellationReason = reason;
  doc.statusHistory.push({
    status: "CANCELLED",
    previousStatus: prev,
    validationCertainty: doc.validationCertainty,
    note: `Cancelled: ${reason}`,
    actorId: auth.user.id,
    actorName: auth.user.name,
    actorRole: auth.role,
    timestamp: new Date().toISOString(),
  });
  await doc.save();
  return toCustomOrderDTO(doc);
}
