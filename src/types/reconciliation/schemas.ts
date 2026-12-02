import { z } from "zod";

export const triggerReconciliationSchema = z.object({
  dealershipId: z.string().trim().optional(),
  batchSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const resolveReconciliationSchema = z.object({
  resolutionType: z.enum([
    "MANUAL_CONFIRM_SYNC",
    "MANUAL_MARK_RESOLVED",
    "MANUAL_DISMISS",
  ]),
  notes: z.string().trim().min(3, "Resolution notes must be at least 3 characters").max(500),
});

export const reconciliationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z
    .enum([
      "ALL",
      "OPEN",
      "AUTO_RESOLVED",
      "MANUAL_REVIEW_REQUIRED",
      "MANUALLY_RESOLVED",
      "DISMISSED",
      "FAILED",
    ])
    .default("ALL"),
  severity: z.enum(["ALL", "LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("ALL"),
  sourceType: z
    .enum(["ALL", "REGULAR_ORDER", "OUTBOX_EVENT", "CUSTOM_ORDER", "PRODUCT_SYNC"])
    .default("ALL"),
  dealershipId: z.string().trim().optional(),
});

export type TriggerReconciliationInput = z.infer<typeof triggerReconciliationSchema>;
export type ResolveReconciliationInput = z.infer<typeof resolveReconciliationSchema>;
export type ReconciliationQueryInput = z.infer<typeof reconciliationQuerySchema>;
