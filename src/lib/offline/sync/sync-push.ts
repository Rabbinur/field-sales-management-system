import type { OfflineDatabase } from "../database/rxdb-client";
import type { ConflictType, OfflineMutationDoc, PushOutcomeCode } from "@/types/offline";
import {
  applyMutationOutcome,
  generateUuid,
  listDueMutations,
  markMutationsProcessing,
} from "../queue/mutation-queue";
import { recordSyncConflict } from "../conflicts/conflict-service";

export interface PushOutcomeItem {
  operationId: string;
  outcome: PushOutcomeCode;
  conflictType?: ConflictType;
  message: string;
  serverAck?: Record<string, unknown>;
  serverSnapshot?: Record<string, unknown>;
}

async function updateLocalEntityOnAck(
  db: OfflineDatabase,
  mut: OfflineMutationDoc,
  outcome: PushOutcomeItem
): Promise<void> {
  const isSuccess = outcome.outcome === "ACCEPTED" || outcome.outcome === "ALREADY_PROCESSED";

  if (mut.entityType === "VISIT" && isSuccess) {
    const visitDoc = await db.visits.findOne(mut.entityId).exec();
    if (visitDoc) {
      const serverVisitId = outcome.serverAck?.visitId ? String(outcome.serverAck.visitId) : "";
      if (mut.operationType === "CREATE_VISIT" && serverVisitId && serverVisitId !== mut.entityId) {
        const cloned = { ...visitDoc.toJSON(), visitId: serverVisitId, localOnly: false, localDirty: false };
        await db.visits.upsert(cloned);
        await visitDoc.remove();
        // Update any queued CHECK_IN / CHECK_OUT for this client visitId
        const dependentOps = await db.mutation_queue
          .find({ selector: { entityId: mut.entityId, userId: mut.userId } })
          .exec();
        for (const dep of dependentOps) {
          if (dep.operationId !== mut.operationId) {
            await dep.incrementalPatch({ entityId: serverVisitId });
          }
        }
      } else {
        await visitDoc.incrementalPatch({ localOnly: false, localDirty: false });
      }
    }
  }

  if (mut.entityType === "OUTLET" && isSuccess) {
    const outletDoc = await db.outlets.findOne(mut.entityId).exec();
    if (outletDoc) {
      await outletDoc.incrementalPatch({ localDirty: false });
    }
  }

  if (mut.entityType === "ORDER") {
    const draftDoc = await db.order_drafts.findOne(mut.entityId).exec();
    if (draftDoc) {
      const serverOrderNumber = String(
        outcome.serverAck?.orderNumber ||
          outcome.serverAck?.preOrderNumber ||
          outcome.serverAck?.customOrderNumber ||
          ""
      );
      await draftDoc.incrementalPatch({
        syncStatus: isSuccess
          ? "SYNCED"
          : outcome.outcome === "CONFLICT"
          ? "CONFLICT"
          : outcome.outcome === "RETRYABLE_ERROR"
          ? "RETRY_PENDING"
          : "REQUIRES_USER_ACTION",
        erpValidationStatus: isSuccess && draftDoc.orderKind === "REGULAR_ORDER" ? "VALIDATED" : draftDoc.erpValidationStatus,
        serverOrderNumber: serverOrderNumber || draftDoc.serverOrderNumber,
        lastError: isSuccess ? "" : outcome.message,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  if (mut.entityType === "CASH_COLLECTION") {
    const colDoc = await db.cash_collections.findOne(mut.entityId).exec();
    if (colDoc) {
      const serverCollectionId = String(outcome.serverAck?.collectionId || colDoc.serverCollectionId || "");
      const officialReceiptNumber = String(
        outcome.serverAck?.officialReceiptNumber || colDoc.officialReceiptNumber || ""
      );
      const isValidationReject =
        outcome.outcome === "VALIDATION_FAILED" || outcome.outcome === "PERMANENT_ERROR";
      await colDoc.incrementalPatch({
        syncStatus: isSuccess
          ? "synced"
          : outcome.outcome === "CONFLICT"
          ? "conflict"
          : outcome.outcome === "RETRYABLE_ERROR"
          ? "pending_sync"
          : "sync_failed",
        localStatus: isSuccess
          ? outcome.serverAck?.erpVerificationStatus === "VERIFIED"
            ? "VERIFIED"
            : "SUBMITTED"
          : isValidationReject
          ? "REJECTED"
          : colDoc.localStatus,
        erpVerificationStatus: isSuccess
          ? ((outcome.serverAck?.erpVerificationStatus as
              | "PENDING_VERIFICATION"
              | "VERIFIED"
              | "REJECTED") || "PENDING_VERIFICATION")
          : isValidationReject
          ? "REJECTED"
          : colDoc.erpVerificationStatus,
        serverCollectionId,
        officialReceiptNumber,
        attemptCount: colDoc.attemptCount + 1,
        lastError: isSuccess ? "" : outcome.message,
        updatedAt: new Date().toISOString(),
      });
    }
  }
}

export async function runPushSync(
  db: OfflineDatabase,
  userId: string,
  fetcher: typeof fetch = fetch
): Promise<{ processed: number; succeeded: number; conflicts: number; failed: number }> {
  const due = await listDueMutations(db, userId, 15);
  if (due.length === 0) {
    return { processed: 0, succeeded: 0, conflicts: 0, failed: 0 };
  }

  const token = generateUuid();
  const opIds = due.map((m) => m.operationId);
  await markMutationsProcessing(db, opIds, token);

  for (const m of due) {
    if (m.entityType === "CASH_COLLECTION") {
      const colDoc = await db.cash_collections.findOne(m.entityId).exec();
      if (colDoc) {
        await colDoc.incrementalPatch({ syncStatus: "syncing", updatedAt: new Date().toISOString() });
      }
    }
  }

  let responseData: { success: boolean; results?: PushOutcomeItem[]; error?: string };
  try {
    const res = await fetcher("/api/sync/push", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operations: due.map((m) => ({
          operationId: m.operationId,
          entityType: m.entityType,
          entityId: m.entityId,
          operationType: m.operationType,
          idempotencyKey: m.idempotencyKey,
          payloadVersion: m.payloadVersion,
          clientTimestamp: m.clientTimestamp,
          payload: JSON.parse(m.payloadJson || "{}") as Record<string, unknown>,
        })),
      }),
    });

    if (!res.ok) {
      const retryOutcome: PushOutcomeCode = res.status === 401 || res.status === 403 ? "UNAUTHORIZED" : "RETRYABLE_ERROR";
      for (const m of due) {
        const errMsg = `Sync push HTTP ${res.status}`;
        await applyMutationOutcome(db, m.operationId, retryOutcome, {
          errorMessage: errMsg,
        });
        await updateLocalEntityOnAck(db, m, {
          operationId: m.operationId,
          outcome: retryOutcome,
          message: errMsg,
        });
      }
      return { processed: due.length, succeeded: 0, conflicts: 0, failed: due.length };
    }

    responseData = (await res.json()) as { success: boolean; results?: PushOutcomeItem[]; error?: string };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error during sync push";
    for (const m of due) {
      await applyMutationOutcome(db, m.operationId, "RETRYABLE_ERROR", { errorMessage: msg });
      await updateLocalEntityOnAck(db, m, {
        operationId: m.operationId,
        outcome: "RETRYABLE_ERROR",
        message: msg,
      });
    }
    return { processed: due.length, succeeded: 0, conflicts: 0, failed: due.length };
  }

  const resultsMap = new Map((responseData.results || []).map((r) => [r.operationId, r]));
  let succeeded = 0;
  let conflicts = 0;
  let failed = 0;

  for (const m of due) {
    const outcome = resultsMap.get(m.operationId) ?? {
      operationId: m.operationId,
      outcome: "RETRYABLE_ERROR" as PushOutcomeCode,
      message: "Missing server acknowledgement for operation.",
    };

    await applyMutationOutcome(db, m.operationId, outcome.outcome, {
      errorMessage: outcome.message,
      serverAck: outcome.serverAck,
    });
    await updateLocalEntityOnAck(db, m, outcome);

    if (outcome.outcome === "ACCEPTED" || outcome.outcome === "ALREADY_PROCESSED") {
      succeeded++;
    } else if (outcome.outcome === "CONFLICT") {
      conflicts++;
      await recordSyncConflict(db, {
        operationId: m.operationId,
        userId: m.userId,
        businessId: m.businessId,
        dealershipId: m.dealershipId,
        entityType: m.entityType,
        entityId: m.entityId,
        conflictType: outcome.conflictType || "STALE_SERVER_SNAPSHOT",
        reason: outcome.message,
        localPayload: JSON.parse(m.payloadJson || "{}") as Record<string, unknown>,
        serverSnapshot: outcome.serverSnapshot || null,
      });
    } else {
      failed++;
    }
  }

  return { processed: due.length, succeeded, conflicts, failed };
}
