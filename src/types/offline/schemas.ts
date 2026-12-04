import { z } from "zod";

export const mutationOperationTypeSchema = z.enum([
  "CREATE_VISIT",
  "CHECK_IN",
  "CHECK_OUT",
  "UPDATE_OUTLET",
  "CAPTURE_REGULAR_ORDER",
  "CAPTURE_PRE_ORDER_DRAFT",
  "CAPTURE_CUSTOM_ORDER",
  "CAPTURE_CASH_COLLECTION",
]);

export const pushOperationSchema = z.object({
  operationId: z.string().min(8).max(128),
  entityType: z.string().min(1).max(64),
  entityId: z.string().min(1).max(128),
  operationType: mutationOperationTypeSchema,
  idempotencyKey: z.string().min(8).max(200),
  payloadVersion: z.number().int().min(1).max(100),
  clientTimestamp: z.string().min(10).max(64),
  payload: z.record(z.string(), z.unknown()),
});

export const syncPushRequestSchema = z.object({
  operations: z.array(pushOperationSchema).min(1).max(25),
});

export const syncPullQuerySchema = z.object({
  cursor: z.string().max(128).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const syncAcknowledgeSchema = z.object({
  operationIds: z.array(z.string().min(8).max(128)).min(1).max(100),
  checkpointCursor: z.string().max(128).optional(),
});

export type PushOperationInput = z.infer<typeof pushOperationSchema>;
export type SyncPushRequestInput = z.infer<typeof syncPushRequestSchema>;
export type SyncPullQueryInput = z.infer<typeof syncPullQuerySchema>;
export type SyncAcknowledgeInput = z.infer<typeof syncAcknowledgeSchema>;
