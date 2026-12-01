import { z } from "zod";

export const catalogProductQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
  inStockOnly: z
    .union([z.boolean(), z.string().transform((val) => val === "true" || val === "1")])
    .optional(),
  dealershipId: z.string().trim().optional(),
});

export const triggerSyncSchema = z.object({
  dealershipId: z.string().trim().optional(),
  forceFullSync: z.boolean().default(false),
});

export type CatalogProductQueryInput = z.infer<typeof catalogProductQuerySchema>;
export type TriggerSyncInput = z.infer<typeof triggerSyncSchema>;
