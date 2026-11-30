import { z } from "zod";

// ==========================================
// OUTLET SCHEMAS & TYPES
// ==========================================

export type OutletStatus = "ACTIVE" | "INACTIVE";

export const createOutletSchema = z.object({
  name: z.string().trim().min(2, "Outlet name must be at least 2 characters").max(100),
  outletCode: z
    .string()
    .trim()
    .min(2, "Outlet code must be at least 2 characters")
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Outlet code may only contain alphanumeric characters, hyphens, and underscores"),
  ownerName: z.string().trim().min(2, "Owner name must be at least 2 characters").max(100),
  phone: z.string().trim().min(6, "Phone number must be at least 6 characters").max(20),
  email: z.string().trim().email("Invalid email address").optional().or(z.literal("")),
  address: z.string().trim().min(3, "Address must be at least 3 characters").max(250),
  dealershipId: z.string().trim().min(1, "Dealership ID is required"),
  assignedSrId: z.string().trim().optional().or(z.literal("")),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const updateOutletSchema = createOutletSchema.partial().omit({
  dealershipId: true, // Dealership ownership cannot be modified by SR or arbitrary edit
});

export const outletQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional(),
  dealershipId: z.string().trim().optional(),
  assignedSrId: z.string().trim().optional(),
  nearLng: z.coerce.number().min(-180).max(180).optional(),
  nearLat: z.coerce.number().min(-90).max(90).optional(),
  maxDistanceMeters: z.coerce.number().positive().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateOutletInput = z.infer<typeof createOutletSchema>;
export type UpdateOutletInput = z.infer<typeof updateOutletSchema>;
export type OutletQueryInput = z.infer<typeof outletQuerySchema>;

export interface OutletDTO {
  id: string;
  outletId: string;
  outletCode: string;
  name: string;
  ownerName: string;
  phone: string;
  email?: string;
  address: string;
  dealershipId: string;
  businessId: string;
  assignedSrId?: string;
  assignedSrName?: string;
  latitude?: number | null;
  longitude?: number | null;
  location?: { type: "Point"; coordinates: [number, number] } | null;
  status: OutletStatus;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// BEAT SCHEMAS & TYPES
// ==========================================

export type BeatStatus = "ACTIVE" | "INACTIVE";

export const WeekDayEnum = z.enum([
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);
export type WeekDay = z.infer<typeof WeekDayEnum>;

export const createBeatSchema = z.object({
  name: z.string().trim().min(2, "Beat name must be at least 2 characters").max(100),
  beatCode: z
    .string()
    .trim()
    .min(2, "Beat code must be at least 2 characters")
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Beat code may only contain alphanumeric characters, hyphens, and underscores"),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  dealershipId: z.string().trim().min(1, "Dealership ID is required"),
  assignedSrId: z.string().trim().optional().or(z.literal("")),
  plannedVisitDays: z.array(WeekDayEnum).min(1, "Select at least one planned visit day"),
  outletIds: z.array(z.string().trim()).default([]),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const updateBeatSchema = createBeatSchema.partial().omit({
  dealershipId: true,
});

export const beatQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional(),
  dealershipId: z.string().trim().optional(),
  assignedSrId: z.string().trim().optional(),
  day: WeekDayEnum.optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateBeatInput = z.infer<typeof createBeatSchema>;
export type UpdateBeatInput = z.infer<typeof updateBeatSchema>;
export type BeatQueryInput = z.infer<typeof beatQuerySchema>;

export interface BeatDTO {
  id: string;
  beatId: string;
  beatCode: string;
  name: string;
  description?: string;
  dealershipId: string;
  businessId: string;
  assignedSrId?: string;
  assignedSrName?: string;
  plannedVisitDays: WeekDay[];
  outletIds: string[];
  outletCount: number;
  status: BeatStatus;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// ROUTE SCHEMAS & TYPES
// ==========================================

export type RouteStatus = "ACTIVE" | "INACTIVE";

export const routeStopSchema = z.object({
  outletId: z.string().trim().min(1, "Outlet ID is required"),
  sequenceOrder: z.coerce.number().int().min(1, "Sequence order must be at least 1"),
  stopName: z.string().trim().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

export const createRouteSchema = z.object({
  name: z.string().trim().min(2, "Route name must be at least 2 characters").max(100),
  routeCode: z
    .string()
    .trim()
    .min(2, "Route code must be at least 2 characters")
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Route code may only contain alphanumeric characters, hyphens, and underscores"),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  dealershipId: z.string().trim().min(1, "Dealership ID is required"),
  beatId: z.string().trim().optional().or(z.literal("")),
  assignedSrId: z.string().trim().optional().or(z.literal("")),
  outlets: z.array(routeStopSchema).default([]),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const updateRouteSchema = createRouteSchema.partial().omit({
  dealershipId: true,
});

export const routeQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ALL"]).optional(),
  dealershipId: z.string().trim().optional(),
  assignedSrId: z.string().trim().optional(),
  beatId: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export type UpdateRouteInput = z.infer<typeof updateRouteSchema>;
export type RouteQueryInput = z.infer<typeof routeQuerySchema>;

export interface RouteStopDTO {
  outletId: string;
  outletName?: string;
  outletCode?: string;
  sequenceOrder: number;
  stopName?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface RouteDTO {
  id: string;
  routeId: string;
  routeCode: string;
  name: string;
  description?: string;
  dealershipId: string;
  businessId: string;
  beatId?: string;
  beatName?: string;
  assignedSrId?: string;
  assignedSrName?: string;
  outlets: RouteStopDTO[];
  status: RouteStatus;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// VISIT SCHEMAS & TYPES
// ==========================================

export type VisitStatus = "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "MISSED";

export const VisitOutcomeEnum = z.enum([
  "ORDER_COLLECTED",
  "NO_ORDER",
  "OUTLET_CLOSED",
  "FOLLOW_UP_REQUIRED",
  "INQUIRY",
  "OTHER",
]);
export type VisitOutcome = z.infer<typeof VisitOutcomeEnum>;

export const createVisitSchema = z.object({
  outletId: z.string().trim().min(1, "Outlet ID is required"),
  dealershipId: z.string().trim().min(1, "Dealership ID is required"),
  srId: z.string().trim().min(1, "Sales Representative ID is required"),
  beatId: z.string().trim().optional().or(z.literal("")),
  routeId: z.string().trim().optional().or(z.literal("")),
  plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Planned date must be in YYYY-MM-DD format"),
  notes: z.string().trim().max(1000).optional().default(""),
});

export const checkInSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  accuracy: z.coerce.number().min(0).optional().nullable(),
});

export const checkOutSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  accuracy: z.coerce.number().min(0).optional().nullable(),
  notes: z.string().trim().max(2000, "Notes cannot exceed 2000 characters").optional().default(""),
  outcome: VisitOutcomeEnum.default("ORDER_COLLECTED"),
});

export const cancelVisitSchema = z.object({
  cancellationReason: z.string().trim().min(3, "Cancellation reason is required").max(500),
});

export const visitQuerySchema = z.object({
  outletId: z.string().trim().optional(),
  dealershipId: z.string().trim().optional(),
  srId: z.string().trim().optional(),
  beatId: z.string().trim().optional(),
  routeId: z.string().trim().optional(),
  status: z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "MISSED", "ALL"]).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be in YYYY-MM-DD format").optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be in YYYY-MM-DD format").optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export type CreateVisitInput = z.infer<typeof createVisitSchema>;
export type CheckInInput = z.infer<typeof checkInSchema>;
export type CheckOutInput = z.infer<typeof checkOutSchema>;
export type CancelVisitInput = z.infer<typeof cancelVisitSchema>;
export type VisitQueryInput = z.infer<typeof visitQuerySchema>;

export interface VisitLocationStamp {
  timestamp: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  verified?: boolean;
}

export interface VisitDTO {
  id: string;
  visitId: string;
  outletId: string;
  outletName?: string;
  outletCode?: string;
  outletAddress?: string;
  dealershipId: string;
  businessId: string;
  srId: string;
  srName?: string;
  beatId?: string;
  beatName?: string;
  routeId?: string;
  routeName?: string;
  plannedDate: string;
  status: VisitStatus;
  checkIn?: VisitLocationStamp | null;
  checkOut?: VisitLocationStamp | null;
  durationMinutes: number;
  notes: string;
  outcome?: VisitOutcome | null;
  cancellationReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// SR DASHBOARD & WORKFLOW DTOs
// ==========================================

export interface SrDashboardSummaryDTO {
  srId: string;
  srName: string;
  dealershipId: string;
  dealershipName?: string;
  todayDate: string;
  metrics: {
    todayPlannedCount: number;
    completedCount: number;
    inProgressCount: number;
    pendingCount: number;
  };
  activeVisit: VisitDTO | null;
  assignedBeats: BeatDTO[];
  todayVisits: VisitDTO[];
}
