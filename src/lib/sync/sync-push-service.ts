import { connectToDatabase } from "@/lib/db/mongodb";
import { IdempotencyRecord } from "@/models/idempotency-record";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/auth/errors";
import { ERPIntegrationError } from "@/types/erp/errors";
import { resolveTenantScope } from "@/lib/auth/tenant";
import type { AuthContext } from "@/types/auth";
import type { ConflictType, PushOperationInput } from "@/types/offline";
import { executeSyncOperation, type PushHandlerOutcome } from "./sync-push-handlers";

function mapErrorToOutcome(op: PushOperationInput, err: unknown): PushHandlerOutcome {
  if (err instanceof ForbiddenError) {
    return { operationId: op.operationId, outcome: "UNAUTHORIZED", conflictType: "PERMISSION_CHANGED", message: err.message };
  }
  if (err instanceof ConflictError) {
    const lower = err.message.toLowerCase();
    let conflictType: ConflictType = "INVALID_VISIT_SEQUENCE";
    if (lower.includes("already checked in")) conflictType = "DUPLICATE_CHECK_IN";
    else if (lower.includes("already checked out")) conflictType = "DUPLICATE_CHECK_OUT";
    return { operationId: op.operationId, outcome: "CONFLICT", conflictType, message: err.message };
  }
  if (err instanceof NotFoundError) {
    return { operationId: op.operationId, outcome: "CONFLICT", conflictType: "ENTITY_DELETED_OR_INACTIVE", message: err.message };
  }
  if (err instanceof ValidationError) {
    return { operationId: op.operationId, outcome: "VALIDATION_FAILED", message: err.message };
  }
  if (err instanceof ERPIntegrationError) {
    return {
      operationId: op.operationId,
      outcome: err.isTransient ? "RETRYABLE_ERROR" : "VALIDATION_FAILED",
      message: err.message,
    };
  }
  return {
    operationId: op.operationId,
    outcome: "RETRYABLE_ERROR",
    message: err instanceof Error ? err.message : "Transient server error.",
  };
}

export class SyncPushService {
  public static async processBatch(
    auth: AuthContext,
    operations: PushOperationInput[]
  ): Promise<{ results: PushHandlerOutcome[] }> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);
    const allowedDealershipIds = auth.membership.allowedDealershipIds || [];
    const dealershipId = auth.membership.dealershipId || allowedDealershipIds[0] || "ALL";
    const visitIdMap = new Map<string, string>();
    const results: PushHandlerOutcome[] = [];

    for (const op of operations) {
      const syncIdemKey = `sync:${scope.businessId}:${auth.user.id}:${op.operationId}`;
      const existing = await IdempotencyRecord.findOne({ key: syncIdemKey }).lean();
      if (existing && existing.status === "COMPLETED") {
        const cachedAck = existing.response ?? undefined;
        if (op.operationType === "CREATE_VISIT" && cachedAck?.visitId) {
          visitIdMap.set(op.entityId, String(cachedAck.visitId));
        }
        results.push({
          operationId: op.operationId,
          outcome: "ALREADY_PROCESSED",
          message: "Operation already processed by server.",
          serverAck: cachedAck,
        });
        continue;
      }

      try {
        const outcome = await executeSyncOperation(auth, op, visitIdMap);
        if (outcome.outcome === "ACCEPTED" || outcome.outcome === "ALREADY_PROCESSED") {
          await IdempotencyRecord.findOneAndUpdate(
            { key: syncIdemKey },
            {
              $set: {
                key: syncIdemKey,
                businessId: scope.businessId,
                dealershipId,
                requestHash: op.operationId,
                status: "COMPLETED",
                response: outcome.serverAck || {},
                expiresAt: new Date(Date.now() + 14 * 86400 * 1000),
              },
            },
            { upsert: true }
          );
        }
        results.push(outcome);
      } catch (err) {
        results.push(mapErrorToOutcome(op, err));
      }
    }

    return { results };
  }
}
