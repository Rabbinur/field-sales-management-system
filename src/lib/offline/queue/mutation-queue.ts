import type { OfflineDatabase } from "../database/rxdb-client";
import type {
  MutationOperationType,
  MutationStatus,
  OfflineMutationDoc,
  PushOutcomeCode,
} from "@/types/offline";

export const OPERATION_DEPENDENCY_ORDER: Record<MutationOperationType, number> = {
  CREATE_VISIT: 1,
  CHECK_IN: 2,
  UPDATE_OUTLET: 3,
  CAPTURE_REGULAR_ORDER: 4,
  CAPTURE_PRE_ORDER_DRAFT: 4,
  CAPTURE_CUSTOM_ORDER: 4,
  CAPTURE_CASH_COLLECTION: 4,
  CHECK_OUT: 5,
};

export const MAX_MUTATION_ATTEMPTS = 5;

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function computeNextRetryIso(attemptCount: number): string {
  const baseMs = Math.min(300_000, 2_000 * Math.pow(2, Math.max(0, attemptCount - 1)));
  const jitterMs = Math.floor(Math.random() * 1_000);
  return new Date(Date.now() + baseMs + jitterMs).toISOString();
}

export interface EnqueueMutationInput {
  entityType: string;
  entityId: string;
  businessId: string;
  dealershipId: string;
  userId: string;
  operationType: MutationOperationType;
  idempotencyKey?: string;
  payload: Record<string, unknown>;
  payloadVersion?: number;
}

export async function enqueueMutation(
  db: OfflineDatabase,
  input: EnqueueMutationInput
): Promise<OfflineMutationDoc> {
  const now = new Date().toISOString();
  const operationId = generateUuid();
  const idempotencyKey =
    input.idempotencyKey ||
    `field-sales:${input.businessId}:${input.dealershipId}:${operationId}`;

  const doc: OfflineMutationDoc = {
    operationId,
    entityType: input.entityType,
    entityId: input.entityId,
    businessId: input.businessId,
    dealershipId: input.dealershipId,
    userId: input.userId,
    operationType: input.operationType,
    idempotencyKey,
    payloadJson: JSON.stringify(input.payload),
    payloadVersion: input.payloadVersion ?? 1,
    clientTimestamp: now,
    status: "QUEUED",
    attemptCount: 0,
    lastAttemptAt: "",
    nextRetryAt: now,
    lastErrorCode: "",
    lastErrorMessage: "",
    serverAckJson: "",
    processingToken: "",
    createdAt: now,
    updatedAt: now,
  };

  await db.mutation_queue.insert(doc);
  return doc;
}

export async function listDueMutations(
  db: OfflineDatabase,
  userId: string,
  limit = 20
): Promise<OfflineMutationDoc[]> {
  const nowIso = new Date().toISOString();
  const docs = await db.mutation_queue
    .find({
      selector: {
        userId,
        status: { $in: ["QUEUED", "RETRY_PENDING"] },
        nextRetryAt: { $lte: nowIso },
      },
    })
    .exec();

  const sorted = docs
    .map((d) => d.toJSON() as OfflineMutationDoc)
    .sort((a, b) => {
      const timeDiff = a.createdAt.localeCompare(b.createdAt);
      if (a.entityId === b.entityId) {
        const orderDiff =
          (OPERATION_DEPENDENCY_ORDER[a.operationType] ?? 99) -
          (OPERATION_DEPENDENCY_ORDER[b.operationType] ?? 99);
        if (orderDiff !== 0) return orderDiff;
      }
      return timeDiff;
    });

  return sorted.slice(0, limit);
}

export async function markMutationsProcessing(
  db: OfflineDatabase,
  operationIds: string[],
  processingToken: string
): Promise<void> {
  const now = new Date().toISOString();
  for (const opId of operationIds) {
    const doc = await db.mutation_queue.findOne(opId).exec();
    if (!doc) continue;
    const currentStatus = doc.status as MutationStatus;
    if (currentStatus !== "QUEUED" && currentStatus !== "RETRY_PENDING") continue;
    await doc.incrementalPatch({
      status: "PROCESSING",
      processingToken,
      lastAttemptAt: now,
      attemptCount: doc.attemptCount + 1,
      updatedAt: now,
    });
  }
}

export async function recoverStaleProcessingMutations(db: OfflineDatabase): Promise<number> {
  const docs = await db.mutation_queue
    .find({ selector: { status: "PROCESSING" } })
    .exec();
  const now = new Date().toISOString();
  let recovered = 0;
  for (const doc of docs) {
    await doc.incrementalPatch({
      status: "RETRY_PENDING",
      processingToken: "",
      nextRetryAt: now,
      updatedAt: now,
    });
    recovered++;
  }
  return recovered;
}

export async function applyMutationOutcome(
  db: OfflineDatabase,
  operationId: string,
  outcome: PushOutcomeCode,
  details: {
    errorMessage?: string;
    serverAck?: Record<string, unknown>;
  }
): Promise<void> {
  const doc = await db.mutation_queue.findOne(operationId).exec();
  if (!doc) return;
  const now = new Date().toISOString();

  let nextStatus: MutationStatus = "FAILED_PERMANENT";
  let nextRetryAt = doc.nextRetryAt;

  if (outcome === "ACCEPTED" || outcome === "ALREADY_PROCESSED") {
    nextStatus = "SYNCED";
  } else if (outcome === "CONFLICT") {
    nextStatus = "CONFLICT";
  } else if (outcome === "UNAUTHORIZED" || outcome === "VALIDATION_FAILED") {
    nextStatus = "REQUIRES_USER_ACTION";
  } else if (outcome === "RETRYABLE_ERROR") {
    if (doc.attemptCount < MAX_MUTATION_ATTEMPTS) {
      nextStatus = "RETRY_PENDING";
      nextRetryAt = computeNextRetryIso(doc.attemptCount);
    } else {
      nextStatus = "FAILED_PERMANENT";
    }
  }

  await doc.incrementalPatch({
    status: nextStatus,
    processingToken: "",
    nextRetryAt,
    lastErrorCode: outcome === "ACCEPTED" || outcome === "ALREADY_PROCESSED" ? "" : outcome,
    lastErrorMessage: details.errorMessage || "",
    serverAckJson: details.serverAck ? JSON.stringify(details.serverAck) : doc.serverAckJson,
    updatedAt: now,
  });
}

export async function retryFailedMutation(db: OfflineDatabase, operationId: string): Promise<boolean> {
  const doc = await db.mutation_queue.findOne(operationId).exec();
  if (!doc) return false;
  if (doc.status === "SYNCED" || doc.status === "PROCESSING") return false;
  const now = new Date().toISOString();
  await doc.incrementalPatch({
    status: "QUEUED",
    nextRetryAt: now,
    lastErrorCode: "",
    lastErrorMessage: "",
    updatedAt: now,
  });
  return true;
}

export async function cancelPendingMutation(db: OfflineDatabase, operationId: string): Promise<boolean> {
  const doc = await db.mutation_queue.findOne(operationId).exec();
  if (!doc) return false;
  if (doc.status !== "QUEUED" && doc.status !== "RETRY_PENDING") {
    return false;
  }
  await doc.remove();
  return true;
}
