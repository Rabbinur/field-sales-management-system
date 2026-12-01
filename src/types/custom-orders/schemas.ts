import { z } from "zod";

export const createCustomOrderSchema = z.object({
  dealershipId: z.string().trim().min(1, "Dealership selection is required"),
  customerReference: z.string().trim().max(100).optional(),
  title: z.string().trim().min(3, "Request title must be at least 3 characters").max(120),
  description: z
    .string()
    .trim()
    .min(5, "Description must be at least 5 characters")
    .max(1000),
  specifications: z
    .string()
    .trim()
    .min(3, "Custom specifications are required")
    .max(2000),
  referenceSku: z.string().trim().max(64).optional(),
  requestedQuantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(1000000),
  unit: z.string().trim().min(1, "Unit is required").max(32),
  customerNotes: z.string().trim().max(500).optional(),
  estimatedUnitPrice: z.number().nonnegative().optional(),
  validateWithErp: z.boolean().default(false),
  submitImmediately: z.boolean().default(true),
  source: z.enum(["WEB_PORTAL", "SR_MOBILE"]).default("WEB_PORTAL"),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
});

export const updateCustomOrderSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(5).max(1000).optional(),
  specifications: z.string().trim().min(3).max(2000).optional(),
  requestedQuantity: z.number().int().min(1).max(1000000).optional(),
  unit: z.string().trim().min(1).max(32).optional(),
  customerNotes: z.string().trim().max(500).optional(),
  internalNotes: z.string().trim().max(500).optional(),
  confirmedUnitPrice: z.number().nonnegative().optional(),
  status: z
    .enum(["UNDER_REVIEW", "AWAITING_CUSTOMER_CONFIRMATION"])
    .optional(),
  statusNote: z.string().trim().max(300).optional(),
});

export const approveCustomOrderSchema = z.object({
  confirmedUnitPrice: z.number().nonnegative().optional(),
  note: z.string().trim().max(300).optional(),
  attemptErpSubmission: z.boolean().default(false),
});

export const customReasonSchema = z.object({
  reason: z.string().trim().min(3, "Reason must be at least 3 characters").max(400),
});

export const customOrderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z
    .enum([
      "ALL",
      "DRAFT",
      "SUBMITTED",
      "UNDER_REVIEW",
      "AWAITING_CUSTOMER_CONFIRMATION",
      "APPROVED",
      "PENDING_ERP",
      "ERP_ACCEPTED",
      "ERP_REJECTED",
      "REJECTED",
      "CANCELLED",
    ])
    .default("ALL"),
  degradedOnly: z
    .string()
    .optional()
    .transform((v) => v === "true" || v === "1"),
  dealershipId: z.string().trim().optional(),
});

export type CreateCustomOrderInput = z.infer<typeof createCustomOrderSchema>;
export type UpdateCustomOrderInput = z.infer<typeof updateCustomOrderSchema>;
export type ApproveCustomOrderInput = z.infer<typeof approveCustomOrderSchema>;
export type CustomReasonInput = z.infer<typeof customReasonSchema>;
export type CustomOrderQueryInput = z.infer<typeof customOrderQuerySchema>;
