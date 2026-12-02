import type { OfflineDatabase } from "../database/rxdb-client";
import type {
  ConflictResolutionDecision,
  ConflictType,
  OfflineConflictDoc,
} from "@/types/offline";
import { generateUuid, retryFailedMutation } from "../queue/mutation-queue";

export interface RecordConflictInput {
  operationId: string;
  userId: string;
  businessId: string;
  dealershipId: string;
  entityType: string;
  entityId: string;
  conflictType: ConflictType;
  reason: string;
  localPayload: Record<string, unknown>;
  serverSnapshot: Record<string, unknown> | null;
}

export async function recordSyncConflict(
  db: OfflineDatabase,
  input: RecordConflictInput
): Promise<OfflineConflictDoc> {
  const existing = await db.conflicts
    .findOne({ selector: { operationId: input.operationId, status: "PENDING" } })
    .exec();

  const now = new Date().toISOString();
  if (existing) {
    const history = JSON.parse(existing.historyJson || "[]") as Array<Record<string, unknown>>;
    history.push({ event: "REDETECTED", reason: input.reason, timestamp: now });
    await existing.incrementalPatch({
      reason: input.reason,
      serverSnapshotJson: JSON.stringify(input.serverSnapshot ?? {}),
      historyJson: JSON.stringify(history),
    });
    return existing.toJSON() as OfflineConflictDoc;
  }

  const conflict: OfflineConflictDoc = {
    conflictId: generateUuid(),
    operationId: input.operationId,
    userId: input.userId,
    businessId: input.businessId,
    dealershipId: input.dealershipId,
    entityType: input.entityType,
    entityId: input.entityId,
    conflictType: input.conflictType,
    reason: input.reason,
    localPayloadJson: JSON.stringify(input.localPayload),
    serverSnapshotJson: JSON.stringify(input.serverSnapshot ?? {}),
    status: "PENDING",
    resolutionDecision: "",
    resolvedBy: "",
    resolvedAt: "",
    detectedAt: now,
    historyJson: JSON.stringify([
      {
        event: "DETECTED",
        conflictType: input.conflictType,
        reason: input.reason,
        timestamp: now,
      },
    ]),
  };

  await db.conflicts.insert(conflict);
  return conflict;
}

export async function resolveSyncConflict(
  db: OfflineDatabase,
  conflictId: string,
  decision: ConflictResolutionDecision,
  actorId: string
): Promise<OfflineConflictDoc | null> {
  const conflictDoc = await db.conflicts.findOne(conflictId).exec();
  if (!conflictDoc || conflictDoc.status === "RESOLVED") return null;

  const now = new Date().toISOString();
  const history = JSON.parse(conflictDoc.historyJson || "[]") as Array<Record<string, unknown>>;
  history.push({
    event: "RESOLVED",
    decision,
    actorId,
    timestamp: now,
  });

  await conflictDoc.incrementalPatch({
    status: "RESOLVED",
    resolutionDecision: decision,
    resolvedBy: actorId,
    resolvedAt: now,
    historyJson: JSON.stringify(history),
  });

  const mutDoc = await db.mutation_queue.findOne(conflictDoc.operationId).exec();

  if (decision === "ACCEPT_SERVER" || decision === "DISCARD_LOCAL") {
    if (mutDoc) {
      await mutDoc.incrementalPatch({
        status: "SYNCED",
        lastErrorCode: "",
        lastErrorMessage: `Resolved via ${decision}`,
        updatedAt: now,
      });
    }
    if (conflictDoc.entityType === "OUTLET") {
      const serverSnap = JSON.parse(conflictDoc.serverSnapshotJson || "{}") as Record<string, unknown>;
      const outletDoc = await db.outlets.findOne(conflictDoc.entityId).exec();
      if (outletDoc && serverSnap.name) {
        await outletDoc.incrementalPatch({
          notes: typeof serverSnap.notes === "string" ? serverSnap.notes : outletDoc.notes,
          phone: typeof serverSnap.phone === "string" ? serverSnap.phone : outletDoc.phone,
          localDirty: false,
        });
      }
    }
    if (conflictDoc.entityType === "ORDER") {
      const draftDoc = await db.order_drafts.findOne(conflictDoc.entityId).exec();
      if (draftDoc) {
        await draftDoc.incrementalPatch({
          syncStatus: "FAILED_PERMANENT",
          lastError: `Discarded after conflict (${decision})`,
          updatedAt: now,
        });
      }
    }
  } else if (decision === "CONFIRM_PRICE_CHANGE" || decision === "KEEP_LOCAL_RETRY") {
    if (mutDoc) {
      const payload = JSON.parse(mutDoc.payloadJson || "{}") as Record<string, unknown>;
      if (decision === "CONFIRM_PRICE_CHANGE") {
        payload.confirmPriceChange = true;
        await mutDoc.incrementalPatch({
          payloadJson: JSON.stringify(payload),
        });
      }
      await retryFailedMutation(db, conflictDoc.operationId);
    }
  }

  const updatedConflict = await db.conflicts.findOne(conflictId).exec();
  return updatedConflict ? (updatedConflict.toJSON() as OfflineConflictDoc) : null;
}
