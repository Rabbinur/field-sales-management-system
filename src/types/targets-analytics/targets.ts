export type TargetLevel = "COMPANY" | "DEALERSHIP" | "SALES_REPRESENTATIVE";

export type TargetMetric =
  | "SALES_REVENUE"
  | "ORDER_COUNT"
  | "PRODUCT_QUANTITY"
  | "VISIT_COUNT"
  | "UNIQUE_OUTLET_VISITS";

export type TargetPeriodType =
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "YEARLY"
  | "CUSTOM";

export type TargetStatus =
  | "DRAFT"
  | "ACTIVE"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED";

export interface TargetHistoryEventDTO {
  event: string;
  fromStatus?: TargetStatus;
  toStatus?: TargetStatus;
  note: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface TargetAchievementDTO {
  targetId: string;
  targetValue: number;
  achievedValue: number;
  remainingValue: number;
  achievementPercentage: number;
  unit: string;
  currency: string;
  eligibleOrderCount: number;
  eligibleVisitCount: number;
  computedAt: string;
}

export interface SalesTargetDTO {
  targetId: string;
  targetNumber: string;
  businessId: string;
  parentTargetId?: string | null;
  targetLevel: TargetLevel;
  dealershipId?: string | null;
  dealershipName?: string | null;
  srId?: string | null;
  srName?: string | null;
  targetName: string;
  targetMetric: TargetMetric;
  periodType: TargetPeriodType;
  periodStart: string;
  periodEnd: string;
  timezone: string;
  targetValue: number;
  allocatedValue: number;
  unallocatedValue: number;
  unit: string;
  currency: string;
  status: TargetStatus;
  notes: string;
  createdBy: string;
  createdByName: string;
  history: TargetHistoryEventDTO[];
  achievement?: TargetAchievementDTO;
  createdAt: string;
  updatedAt: string;
}
