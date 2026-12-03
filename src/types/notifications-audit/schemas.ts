import { z } from "zod";

export const notificationCategorySchema = z.enum([
  "ORDERS",
  "PRE_ORDERS",
  "CUSTOM_ORDERS",
  "FIELD_OPERATIONS",
  "ERP",
  "RECONCILIATION",
  "TARGETS",
  "SYSTEM",
  "SECURITY",
]);

export const notificationListQuerySchema = z.object({
  status: z.enum(["ALL", "UNREAD", "READ", "ARCHIVED"]).default("ALL"),
  category: z.union([z.literal("ALL"), notificationCategorySchema]).default("ALL"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const updateNotificationPrefsSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  enabledCategories: z.array(notificationCategorySchema).min(1).optional(),
  mutedEventTypes: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
});

export const auditQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  actorUserId: z.string().trim().optional(),
  actorRole: z.string().trim().optional(),
  action: z.string().trim().optional(),
  resourceType: z.string().trim().optional(),
  resourceId: z.string().trim().optional(),
  outcome: z.enum(["SUCCESS", "FAILURE", "DENIED"]).optional(),
  dealershipId: z.string().trim().optional(),
  correlationId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
