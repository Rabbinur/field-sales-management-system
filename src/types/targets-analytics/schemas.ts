import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const targetLevelSchema = z.enum(["COMPANY", "DEALERSHIP", "SALES_REPRESENTATIVE"]);
export const targetMetricSchema = z.enum([
  "SALES_REVENUE",
  "ORDER_COUNT",
  "PRODUCT_QUANTITY",
  "VISIT_COUNT",
  "UNIQUE_OUTLET_VISITS",
]);
export const targetPeriodTypeSchema = z.enum([
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
  "CUSTOM",
]);

export const createTargetSchema = z.object({
  targetName: z.string().trim().min(3).max(150),
  targetLevel: targetLevelSchema,
  targetMetric: targetMetricSchema,
  periodType: targetPeriodTypeSchema,
  periodStart: z.string().regex(dateRegex, "periodStart must be YYYY-MM-DD"),
  periodEnd: z.string().regex(dateRegex, "periodEnd must be YYYY-MM-DD"),
  timezone: z.string().trim().min(2).max(64).default("Asia/Dhaka"),
  targetValue: z.number().positive("targetValue must be greater than zero"),
  dealershipId: z.string().trim().optional(),
  srId: z.string().trim().optional(),
  parentTargetId: z.string().trim().optional(),
  activateImmediately: z.boolean().default(true),
  notes: z.string().trim().max(500).optional(),
});

export const updateTargetSchema = z.object({
  targetName: z.string().trim().min(3).max(150).optional(),
  targetValue: z.number().positive().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const assignTargetSchema = z.object({
  targetLevel: z.enum(["DEALERSHIP", "SALES_REPRESENTATIVE"]),
  dealershipId: z.string().trim().min(1),
  srId: z.string().trim().optional(),
  targetValue: z.number().positive(),
  targetName: z.string().trim().min(3).max(150).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const targetReasonSchema = z.object({
  reason: z.string().trim().min(3).max(300).optional(),
});

export const targetListQuerySchema = z.object({
  targetLevel: targetLevelSchema.optional(),
  targetMetric: targetMetricSchema.optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "CANCELLED", "EXPIRED"]).optional(),
  dealershipId: z.string().trim().optional(),
  srId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const analyticsQuerySchema = z.object({
  startDate: z.string().regex(dateRegex).optional(),
  endDate: z.string().regex(dateRegex).optional(),
  timezone: z.string().trim().max(64).default("Asia/Dhaka"),
  dealershipId: z.string().trim().optional(),
  srId: z.string().trim().optional(),
  sku: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  beatId: z.string().trim().optional(),
  routeId: z.string().trim().optional(),
  granularity: z.enum(["DAY", "WEEK", "MONTH"]).default("DAY"),
});
