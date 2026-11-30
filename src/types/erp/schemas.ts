import { z } from "zod";

export const erpProviderTypeSchema = z.enum(["MOCK", "MOTHER_ERP"]);

export const updateERPConfigSchema = z.object({
  providerType: erpProviderTypeSchema.optional(),
  baseUrl: z.string().url("Valid URL required").optional(),
  syncIntervalMinutes: z.coerce.number().int().min(5).max(1440).optional(),
  syncProductsEnabled: z.boolean().optional(),
  syncCustomersEnabled: z.boolean().optional(),
  syncPricesEnabled: z.boolean().optional(),
  syncStockEnabled: z.boolean().optional(),
  realtimeOrdersEnabled: z.boolean().optional(),
  isMock: z.boolean().optional(),
  apiKey: z.string().min(4).optional(),
  secretKey: z.string().min(4).optional(),
});

export const erpProductQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: z.string().optional(),
  search: z.string().optional(),
  dealershipId: z.string().optional(),
});

export const erpCustomerQuerySchema = z.object({
  search: z.string().optional(),
  phone: z.string().optional(),
  customerCode: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  dealershipId: z.string().optional(),
});

export const erpPriceQuerySchema = z.object({
  sku: z.string().min(1, "SKU is required"),
  customerTier: z.string().optional(),
  quantity: z.coerce.number().int().positive().optional(),
  dealershipId: z.string().optional(),
});
export const erpPriceRequestSchema = erpPriceQuerySchema;

export const erpStockQuerySchema = z.object({
  sku: z.string().min(1, "SKU is required"),
  warehouseId: z.string().optional(),
  dealershipId: z.string().optional(),
});
export const erpStockRequestSchema = erpStockQuerySchema;

export const erpOrderItemSchema = z.object({
  sku: z.string().min(1, "SKU is required"),
  quantity: z.coerce.number().int().positive("Quantity must be positive"),
  unitPrice: z.coerce.number().positive("Unit price must be positive"),
});

export const erpOrderSubmissionSchema = z.object({
  idempotencyKey: z
    .string()
    .min(10, "Idempotency key is required")
    .regex(/^field-sales:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+:[a-zA-Z0-9_-]+$/, "Must follow format field-sales:{businessId}:{dealershipId}:{orderUUID}"),
  externalCustomerId: z.string().min(1, "Customer ID is required"),
  dealershipId: z.string().min(1, "Dealership ID is required"),
  items: z.array(erpOrderItemSchema).min(1, "At least one item is required"),
  totalAmount: z.coerce.number().positive("Total amount must be positive"),
  currency: z.string().default("BDT"),
  notes: z.string().max(500).optional(),
});

export type UpdateERPConfigInput = z.infer<typeof updateERPConfigSchema>;
export type ERPProductQueryInput = z.infer<typeof erpProductQuerySchema>;
export type ERPCustomerQueryInput = z.infer<typeof erpCustomerQuerySchema>;
export type ERPPriceQueryInput = z.infer<typeof erpPriceQuerySchema>;
export type ERPStockQueryInput = z.infer<typeof erpStockQuerySchema>;
export type ERPOrderSubmissionInput = z.infer<typeof erpOrderSubmissionSchema>;
