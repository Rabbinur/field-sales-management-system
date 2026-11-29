import { z } from "zod";

export type DealershipStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";

export type CleanupStatus = "PENDING_CLEANUP" | "FAILED" | "IN_PROGRESS" | "RESOLVED";

export interface IDealershipRecovery {
  _id: string;
  dealershipId: string;
  dealershipDocId: string;
  businessId: string;
  failureReason: string;
  cleanupStatus: CleanupStatus;
  attemptCount: number;
  lastAttemptedAt: Date;
  errorDetails?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDealership {
  _id: string;
  dealershipId: string;
  name: string;
  legalName?: string;
  code: string;
  businessId: string;
  erpDealershipCode?: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  district: string;
  region: string;
  status: DealershipStatus;
  metadata?: Record<string, any>;
  createdBy?: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOrganization {
  _id: string;
  organizationId: string;
  name: string;
  code: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: Date;
  updatedAt: Date;
}

// Zod schemas for validated API inputs with strict mass-assignment defense

export const createDealershipSchema = z
  .object({
    name: z.string().trim().min(2, "Dealership name must be at least 2 characters").max(120),
    legalName: z.string().trim().max(150).optional(),
    code: z
      .string()
      .trim()
      .min(3, "Code must be at least 3 characters")
      .max(20)
      .regex(
        /^[A-Z0-9_-]+$/,
        "Code must contain only uppercase letters, numbers, hyphens, and underscores"
      ),
    contactPerson: z.string().trim().min(2, "Contact person is required").max(100),
    phone: z.string().trim().min(6, "Valid phone number is required").max(20),
    email: z.string().trim().toLowerCase().email("Valid email address is required"),
    address: z.string().trim().min(5, "Address must be at least 5 characters").max(250),
    city: z.string().trim().min(2, "City is required").max(60),
    district: z.string().trim().min(2, "District is required").max(60),
    region: z.string().trim().min(2, "Region is required").max(60),
    erpDealershipCode: z.string().trim().max(30).optional(),
  })
  .strict();

export const updateDealershipSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    legalName: z.string().trim().max(150).optional(),
    contactPerson: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(6).max(20).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    address: z.string().trim().min(5).max(250).optional(),
    city: z.string().trim().min(2).max(60).optional(),
    district: z.string().trim().min(2).max(60).optional(),
    region: z.string().trim().min(2).max(60).optional(),
    erpDealershipCode: z.string().trim().max(30).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Update payload cannot be empty. At least one field must be provided.",
  });

export const changeDealershipStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"], {
      errorMap: () => ({ message: "Status must be ACTIVE, INACTIVE, or SUSPENDED" }),
    }),
    reason: z
      .string({
        required_error: "A mandatory audit reason is required for lifecycle status transitions.",
        invalid_type_error: "Audit reason must be a valid string.",
      })
      .trim()
      .min(5, "Audit reason must be at least 5 characters.")
      .max(250, "Audit reason cannot exceed 250 characters."),
  })
  .strict();

export const dealershipQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"], {
      errorMap: () => ({ message: "Status filter must be ACTIVE, INACTIVE, or SUSPENDED" }),
    }).optional(),
    page: z.coerce.number().int("Page must be an integer").positive("Page must be positive").default(1),
    limit: z.coerce.number().int("Limit must be an integer").min(1, "Limit must be at least 1").max(50, "Limit cannot exceed 50").default(10),
  })
  .strict();

export type CreateDealershipInput = z.infer<typeof createDealershipSchema>;
export type UpdateDealershipInput = z.infer<typeof updateDealershipSchema>;
export type ChangeDealershipStatusInput = z.infer<typeof changeDealershipStatusSchema>;
export type DealershipQueryInput = z.infer<typeof dealershipQuerySchema>;

export interface DealershipPaginationResult {
  items: IDealership[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasMore: boolean;
  };
}
