import crypto from "crypto";
import { AuthContext } from "@/types/auth";
import { ForbiddenError } from "@/lib/auth/errors";
import { getAuthorizedBusinessId } from "@/lib/orders/mappers";
import { ReconciliationDocument } from "@/models/reconciliation";
import { ReconciliationRunDocument } from "@/models/reconciliation-run";
import {
  ReconciliationDTO,
  ReconciliationRunDTO,
} from "@/types/reconciliation/reconciliation";

export function generateReconciliationNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `REC-${datePart}-${randPart}`;
}

export function generateRunId(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `RUN-${datePart}-${randPart}`;
}

export function buildReconciliationScopeFilter(
  auth: AuthContext,
  requestedDealershipId?: string
): Record<string, unknown> {
  if (auth.role === "SOFTWARE_SUPER_ADMIN") {
    if (!auth.membership.permissions.includes("commercial:diagnostics:override")) {
      throw new ForbiddenError(
        "Software Super Admin role does not have commercial reconciliation access."
      );
    }
  }

  const businessId = getAuthorizedBusinessId(auth);
  const filter: Record<string, unknown> = { businessId };

  if (auth.role === "SALES_REPRESENTATIVE" || auth.role === "DEALERSHIP_ADMIN") {
    if (!auth.membership.dealershipId) {
      throw new ForbiddenError("User has no assigned dealership.");
    }
    if (requestedDealershipId && requestedDealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError(
        `User cannot access reconciliation records for dealership '${requestedDealershipId}'.`
      );
    }
    filter.dealershipId = auth.membership.dealershipId;
    return filter;
  }

  if (auth.role === "MOTHER_COMPANY_ADMIN") {
    const allowed = [...(auth.membership.allowedDealershipIds || []), "SYSTEM"];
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

  throw new ForbiddenError("Unauthorized role for reconciliation access.");
}

export function toReconciliationDTO(doc: ReconciliationDocument): ReconciliationDTO {
  return {
    id: doc._id.toString(),
    reconciliationNumber: doc.reconciliationNumber,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    sourceType: doc.sourceType,
    sourceRecordId: doc.sourceRecordId,
    sourceReference: doc.sourceReference,
    sourceExternalId: doc.sourceExternalId ?? null,
    idempotencyKey: doc.idempotencyKey ?? null,
    reconciliationType: doc.reconciliationType,
    reconciliationStatus: doc.reconciliationStatus,
    discrepancyType: doc.discrepancyType,
    discrepancySeverity: doc.discrepancySeverity,
    localSnapshot: doc.localSnapshot || {},
    erpSnapshot: doc.erpSnapshot ?? null,
    differenceSummary: doc.differenceSummary,
    suggestedAction: doc.suggestedAction,
    evidenceSource: doc.evidenceSource ?? null,
    runId: doc.runId ?? null,
    attemptCount: doc.attemptCount || 1,
    lastAttemptAt: doc.lastAttemptAt ? new Date(doc.lastAttemptAt).toISOString() : null,
    nextAttemptAt: doc.nextAttemptAt ? new Date(doc.nextAttemptAt).toISOString() : null,
    failureReason: doc.failureReason ?? null,
    resolutionType: doc.resolutionType ?? null,
    resolutionNotes: doc.resolutionNotes ?? null,
    resolvedBy: doc.resolvedBy ?? null,
    detectedAt: doc.detectedAt ? new Date(doc.detectedAt).toISOString() : new Date().toISOString(),
    resolvedAt: doc.resolvedAt ? new Date(doc.resolvedAt).toISOString() : null,
    resolutionHistory: doc.resolutionHistory || [],
    statusHistory: doc.statusHistory || [],
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export function toReconciliationRunDTO(doc: ReconciliationRunDocument): ReconciliationRunDTO {
  return {
    id: doc._id.toString(),
    runId: doc.runId,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId ?? null,
    triggerType: doc.triggerType,
    triggeredBy: doc.triggeredBy,
    status: doc.status,
    recordsChecked: doc.recordsChecked,
    matchedCount: doc.matchedCount,
    discrepanciesDetected: doc.discrepanciesDetected,
    autoResolvedCount: doc.autoResolvedCount,
    manualReviewCount: doc.manualReviewCount,
    failedCount: doc.failedCount,
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : new Date().toISOString(),
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : null,
    durationMs: doc.durationMs ?? null,
    errorMessage: doc.errorMessage ?? null,
  };
}
