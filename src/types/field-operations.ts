export * from "./field-operations-schemas";
import {
  OutletStatus,
  BeatStatus,
  WeekDay,
  RouteStatus,
  VisitStatus,
  VisitOutcome,
} from "./field-operations-schemas";

export type { OutletStatus, BeatStatus, RouteStatus, VisitStatus };

// ==========================================
// OUTLET DTOs
// ==========================================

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
// BEAT DTOs
// ==========================================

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
// ROUTE DTOs
// ==========================================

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
// VISIT DTOs
// ==========================================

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
// SR DASHBOARD DTOs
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
