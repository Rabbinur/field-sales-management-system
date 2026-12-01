import { z } from "zod";

export const orderItemInputSchema = z.object({
  sku: z.string().trim().min(1, "Product SKU is required").max(64),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(100000, "Quantity exceeds maximum single-line limit"),
  expectedUnitPrice: z.number().nonnegative().optional(),
});

export const validateOrderCartSchema = z.object({
  dealershipId: z.string().trim().min(1, "Dealership selection is required"),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Order must contain at least one product")
    .max(100, "Order cannot exceed 100 line items"),
});

export const createOrderSchema = z.object({
  dealershipId: z.string().trim().min(1, "Dealership selection is required"),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Order must contain at least one product")
    .max(100, "Order cannot exceed 100 line items"),
  notes: z.string().trim().max(500).optional(),
  source: z.enum(["WEB_PORTAL", "SR_MOBILE"]).default("WEB_PORTAL"),
  idempotencyKey: z.string().trim().min(10).max(160).optional(),
  expectedTotalAmount: z.number().nonnegative().optional(),
  confirmPriceUpdate: z.boolean().default(false),
});

export const orderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z
    .enum([
      "ALL",
      "DRAFT",
      "SUBMITTED",
      "PENDING_ERP",
      "ERP_ACCEPTED",
      "ERP_REJECTED",
      "HELD_FOR_CREDIT",
      "FAILED",
    ])
    .default("ALL"),
  dealershipId: z.string().trim().optional(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
});

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type ValidateOrderCartInput = z.infer<typeof validateOrderCartSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type OrderQueryInput = z.infer<typeof orderQuerySchema>;
