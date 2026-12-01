import { z } from "zod";

export const preOrderItemInputSchema = z.object({
  sku: z.string().trim().min(1, "Product SKU is required").max(64),
  requestedQuantity: z
    .number()
    .int("Requested quantity must be a whole number")
    .min(1, "Requested quantity must be at least 1")
    .max(100000, "Requested quantity exceeds maximum limit"),
});

export const createPreOrderSchema = z.object({
  dealershipId: z.string().trim().min(1, "Dealership selection is required"),
  items: z
    .array(preOrderItemInputSchema)
    .min(1, "Pre-order must contain at least one product")
    .max(100, "Pre-order cannot exceed 100 line items"),
  notes: z.string().trim().max(500).optional(),
  expectedAvailabilityDate: z.string().trim().optional(),
  submitImmediately: z.boolean().default(true),
  source: z.enum(["WEB_PORTAL", "SR_MOBILE"]).default("WEB_PORTAL"),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
});

export const updatePreOrderSchema = z.object({
  items: z.array(preOrderItemInputSchema).min(1).max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  internalNotes: z.string().trim().max(500).optional(),
  expectedAvailabilityDate: z.string().trim().nullable().optional(),
  status: z
    .enum(["UNDER_REVIEW", "PARTIALLY_AVAILABLE", "READY_FOR_FULFILLMENT"])
    .optional(),
  statusNote: z.string().trim().max(300).optional(),
});

export const confirmPreOrderSchema = z.object({
  expectedAvailabilityDate: z.string().trim().optional(),
  note: z.string().trim().max(300).optional(),
});

export const reasonActionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters")
    .max(400),
});

export const preOrderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z
    .enum([
      "ALL",
      "DRAFT",
      "SUBMITTED",
      "UNDER_REVIEW",
      "CONFIRMED",
      "PARTIALLY_AVAILABLE",
      "READY_FOR_FULFILLMENT",
      "CANCELLED",
      "REJECTED",
    ])
    .default("ALL"),
  dealershipId: z.string().trim().optional(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
});

export type PreOrderItemInput = z.infer<typeof preOrderItemInputSchema>;
export type CreatePreOrderInput = z.infer<typeof createPreOrderSchema>;
export type UpdatePreOrderInput = z.infer<typeof updatePreOrderSchema>;
export type ConfirmPreOrderInput = z.infer<typeof confirmPreOrderSchema>;
export type ReasonActionInput = z.infer<typeof reasonActionSchema>;
export type PreOrderQueryInput = z.infer<typeof preOrderQuerySchema>;
