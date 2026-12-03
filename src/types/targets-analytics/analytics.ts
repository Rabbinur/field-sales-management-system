export interface AnalyticsFilterInput {
  startDate: string;
  endDate: string;
  timezone?: string;
  dealershipId?: string;
  srId?: string;
  sku?: string;
  categoryId?: string;
  beatId?: string;
  routeId?: string;
  granularity?: "DAY" | "WEEK" | "MONTH";
}

export interface SalesOverviewKpisDTO {
  periodStart: string;
  periodEnd: string;
  timezone: string;
  currency: string;
  eligibleSalesValue: number;
  eligibleOrderCount: number;
  totalOrderedQuantity: number;
  averageOrderValue: number;
  previousPeriodSalesValue: number;
  salesGrowthPercentage: number | null;
  activeTargetTotalValue: number;
  activeTargetAchievedValue: number;
  activeTargetAchievementPercentage: number;
  activeTargetRemainingValue: number;
  totalVisits: number;
  completedVisits: number;
  uniqueOutletsVisited: number;
  visitCompletionRate: number;
  computedAt: string;
}

export interface SalesTrendPointDTO {
  bucket: string;
  salesValue: number;
  orderCount: number;
  orderedQuantity: number;
}

export interface DealershipPerformanceDTO {
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  salesValue: number;
  orderCount: number;
  orderedQuantity: number;
  averageOrderValue: number;
  targetValue: number;
  achievedValue: number;
  achievementPercentage: number;
  completedVisits: number;
}

export interface SrPerformanceDTO {
  srId: string;
  srName: string;
  dealershipId: string;
  salesValue: number;
  orderCount: number;
  orderedQuantity: number;
  averageOrderValue: number;
  totalVisits: number;
  completedVisits: number;
  uniqueOutletsVisited: number;
  visitCompletionRate: number;
  targetValue: number;
  achievementPercentage: number;
}

export interface VisitAnalyticsDTO {
  totalVisits: number;
  completedVisits: number;
  cancelledVisits: number;
  missedVisits: number;
  checkInCount: number;
  checkOutCount: number;
  uniqueOutletsVisited: number;
  totalAssignedOutlets: number;
  outletCoveragePercentage: number;
  visitCompletionRate: number;
  averageVisitDurationMinutes: number;
  trends: Array<{
    date: string;
    total: number;
    completed: number;
  }>;
}

export interface ProductPerformanceDTO {
  sku: string;
  productName: string;
  categoryId: string;
  categoryName: string;
  orderedQuantity: number;
  salesValue: number;
  orderCount: number;
  revenueSharePercentage: number;
}

export interface CategoryPerformanceDTO {
  categoryId: string;
  categoryName: string;
  orderedQuantity: number;
  salesValue: number;
  revenueSharePercentage: number;
}
