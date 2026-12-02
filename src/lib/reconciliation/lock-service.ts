import { connectDB } from "@/lib/db";
import { Reconciliation, ReconciliationDocument } from "@/models/reconciliation";
import { ReconciliationRun, ReconciliationRunDocument } from "@/models/reconciliation-run";
import { ERPIntegrationError } from "@/types/erp/errors";
import { generateRunId } from "./mappers";

export async function acquireTenantRunLock(params: {
  businessId: string;
  dealershipId?: string;
  triggerType: "MANUAL" | "SCHEDULED";
  triggeredBy: string;
  workerId: string;
  leaseMs?: number;
}): Promise<ReconciliationRunDocument> {
  await connectDB();
  const now = new Date();
  const leaseMs = params.leaseMs ?? 120_000;

  const activeRun = await ReconciliationRun.findOne({
    businessId: params.businessId,
    status: "RUNNING",
    leaseUntil: { $gt: now },
  });

  if (activeRun) {
    throw new ERPIntegrationError({
      message: `A reconciliation run (${activeRun.runId}) is already in progress for this organization.`,
      category: "CONFLICT",
      statusCode: 409,
      isTransient: false,
    });
  }

  return ReconciliationRun.create({
    runId: generateRunId(),
    businessId: params.businessId,
    dealershipId: params.dealershipId || null,
    triggerType: params.triggerType,
    triggeredBy: params.triggeredBy,
    status: "RUNNING",
    startedAt: now,
    leaseUntil: new Date(now.getTime() + leaseMs),
    workerId: params.workerId,
  });
}

export async function acquireDiscrepancyLock(
  id: string,
  businessId: string,
  workerId: string,
  leaseMs = 30_000
): Promise<ReconciliationDocument | null> {
  await connectDB();
  const now = new Date();
  return Reconciliation.findOneAndUpdate(
    {
      _id: id,
      businessId,
      $or: [{ processingLockUntil: null }, { processingLockUntil: { $lte: now } }],
    },
    {
      $set: {
        processingLockUntil: new Date(now.getTime() + leaseMs),
        processingOwner: workerId,
      },
    },
    { returnDocument: "after" }
  );
}

export async function releaseDiscrepancyLock(
  id: string,
  workerId: string
): Promise<void> {
  await Reconciliation.updateOne(
    { _id: id, processingOwner: workerId },
    { $set: { processingLockUntil: null, processingOwner: null } }
  );
}
