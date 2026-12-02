import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole } from "@/lib/auth/authorization";
import { Order } from "@/models/order";
import { IntegrationOutbox } from "@/models/integration-outbox";
import { ReconciliationDocument } from "@/models/reconciliation";
import { ERPIntegrationError } from "@/types/erp/errors";
import { ResolveReconciliationInput } from "@/types/reconciliation/schemas";
import { ComparisonEvaluation } from "./comparator";
import { acquireDiscrepancyLock, releaseDiscrepancyLock } from "./lock-service";

/**
 * Executes ONLY policy-approved, non-destructive automatic resolutions backed by
 * authoritative ERP or linked confirmation evidence.
 */
export async function executeSafeAutoResolution(
  doc: ReconciliationDocument,
  evaluation: ComparisonEvaluation,
  runId: string,
  actorId = "RECONCILIATION_ENGINE"
): Promise<boolean> {
  if (!evaluation.autoResolvable || !evaluation.resolutionRule) {
    return false;
  }

  const now = new Date();
  const ts = now.toISOString();
  let previousState = "";
  let newState = "";

  switch (evaluation.resolutionRule) {
    case "AUTO_SYNC_LOCAL_STATUS": {
      const erpOrderId = evaluation.erpSnapshot?.externalOrderId as string | undefined;
      if (!erpOrderId) return false;
      const order = await Order.findOne({ _id: doc.sourceRecordId, businessId: doc.businessId });
      if (!order || order.status !== "PENDING_ERP") return false;
      previousState = `${order.status}/${order.erpSyncStatus}`;
      order.status = "ERP_ACCEPTED";
      order.erpSyncStatus = "ACCEPTED";
      order.erpOrderId = erpOrderId;
      order.erpAcceptedAt = now;
      order.failureReason = null;
      order.timeline.push({
        status: "ERP_ACCEPTED",
        erpSyncStatus: "ACCEPTED",
        message: `Auto-reconciled (${runId}): verified ERP acceptance (${erpOrderId}).`,
        timestamp: ts,
        actorId,
      });
      await order.save();
      newState = "ERP_ACCEPTED/ACCEPTED";
      break;
    }

    case "AUTO_RECORD_ERP_REJECTION": {
      const order = await Order.findOne({ _id: doc.sourceRecordId, businessId: doc.businessId });
      if (!order || order.status !== "PENDING_ERP") return false;
      previousState = `${order.status}/${order.erpSyncStatus}`;
      order.status = "ERP_REJECTED";
      order.erpSyncStatus = "REJECTED";
      order.failureReason = "Confirmed REJECTED by ERP during reconciliation.";
      order.timeline.push({
        status: "ERP_REJECTED",
        erpSyncStatus: "REJECTED",
        message: `Auto-reconciled (${runId}): recorded ERP rejection.`,
        timestamp: ts,
        actorId,
      });
      await order.save();
      newState = "ERP_REJECTED/REJECTED";
      break;
    }

    case "AUTO_MARK_OUTBOX_SUCCEEDED": {
      const evt = await IntegrationOutbox.findOne({
        _id: doc.sourceRecordId,
        businessId: doc.businessId,
      });
      if (!evt || (evt.status !== "PENDING" && evt.status !== "FAILED")) return false;
      previousState = evt.status;
      evt.status = "SUCCEEDED";
      evt.completedAt = now;
      evt.leasedUntil = null;
      evt.leaseWorkerId = null;
      await evt.save();
      newState = "SUCCEEDED";
      break;
    }

    case "AUTO_RESET_EXPIRED_LEASE": {
      const evt = await IntegrationOutbox.findOne({
        _id: doc.sourceRecordId,
        businessId: doc.businessId,
        status: "PROCESSING",
      });
      if (!evt) return false;
      previousState = "PROCESSING (LEASE_EXPIRED)";
      evt.status = "FAILED";
      evt.leasedUntil = null;
      evt.leaseWorkerId = null;
      evt.nextRetryAt = now;
      await evt.save();
      newState = "FAILED (READY_FOR_RETRY)";
      break;
    }

    default:
      return false;
  }

  doc.reconciliationStatus = "AUTO_RESOLVED";
  doc.resolutionType = evaluation.resolutionRule;
  doc.resolutionNotes = `Automatically resolved via ${evaluation.resolutionRule}.`;
  doc.resolvedBy = actorId;
  doc.resolvedAt = now;
  doc.resolutionHistory.push({
    previousState,
    newState,
    evidenceSource: evaluation.evidenceSource,
    runId,
    resolutionRule: evaluation.resolutionRule,
    actorId,
    timestamp: ts,
  });
  doc.statusHistory.push({
    status: "AUTO_RESOLVED",
    note: doc.resolutionNotes,
    actorId,
    rule: evaluation.resolutionRule,
    runId,
    timestamp: ts,
  });
  await doc.save();
  return true;
}

export async function executeManualResolution(
  auth: AuthContext,
  id: string,
  businessId: string,
  input: ResolveReconciliationInput
): Promise<ReconciliationDocument> {
  await connectDB();
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

  const workerId = `manual-${auth.user.id}`;
  const locked = await acquireDiscrepancyLock(id, businessId, workerId);
  if (!locked) {
    throw new ERPIntegrationError({
      message: "Discrepancy not found or currently locked by another worker.",
      category: "CONFLICT",
      statusCode: 409,
      isTransient: false,
    });
  }

  try {
    const prev = locked.reconciliationStatus;
    const nextStatus =
      input.resolutionType === "MANUAL_DISMISS" ? "DISMISSED" : "MANUALLY_RESOLVED";
    const now = new Date();

    locked.reconciliationStatus = nextStatus;
    locked.resolutionType = input.resolutionType;
    locked.resolutionNotes = input.notes;
    locked.resolvedBy = auth.user.id;
    locked.resolvedAt = now;
    locked.resolutionHistory.push({
      previousState: prev,
      newState: nextStatus,
      evidenceSource: `Manual resolution by ${auth.role}`,
      resolutionRule: input.resolutionType,
      actorId: auth.user.id,
      timestamp: now.toISOString(),
    });
    locked.statusHistory.push({
      status: nextStatus,
      note: input.notes,
      actorId: auth.user.id,
      rule: input.resolutionType,
      timestamp: now.toISOString(),
    });
    await locked.save();
    return locked;
  } finally {
    await releaseDiscrepancyLock(id, workerId);
  }
}
