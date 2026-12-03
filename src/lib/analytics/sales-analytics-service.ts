import { connectToDatabase } from "@/lib/db/mongodb";
import { Order, SalesTarget, Visit } from "@/models";
import type { AuthContext } from "@/types/auth";
import type {
  AnalyticsFilterInput,
  SalesOverviewKpisDTO,
  SalesTrendPointDTO,
} from "@/types/targets-analytics";
import {
  computeAchievementPercentage,
  computeAverageOrderValue,
  computeGrowthPercentage,
  computeRemainingTarget,
  roundFinancial,
} from "@/lib/targets/calculations";
import { getPreviousPeriodDates, toUtcDateRange } from "@/lib/targets/period-utils";
import { TargetAchievementService } from "@/lib/targets/target-achievement-service";
import {
  getCachedAnalytics,
  resolveAnalyticsScope,
  setCachedAnalytics,
} from "./analytics-helpers";

export class SalesAnalyticsService {
  public static async getOverview(
    auth: AuthContext,
    filters: Partial<AnalyticsFilterInput>
  ): Promise<SalesOverviewKpisDTO> {
    await connectToDatabase();
    const s = resolveAnalyticsScope(auth, filters);
    const cacheKey = `overview:${s.businessId}:${JSON.stringify(s.dealershipFilter)}:${s.srFilter || ""}:${s.startDate}:${s.endDate}`;
    const cached = getCachedAnalytics<SalesOverviewKpisDTO>(cacheKey);
    if (cached) return cached;

    const orderMatch: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      status: "ERP_ACCEPTED",
      submittedAt: { $gte: s.startUtc, $lte: s.endUtc },
    };
    if (s.srFilter) orderMatch.salesRepId = s.srFilter;

    const { prevStart, prevEnd } = getPreviousPeriodDates(s.startDate, s.endDate);
    const { startUtc: prevStartUtc, endUtc: prevEndUtc } = toUtcDateRange(prevStart, prevEnd, s.timezone);
    const prevOrderMatch: Record<string, unknown> = {
      ...orderMatch,
      submittedAt: { $gte: prevStartUtc, $lte: prevEndUtc },
    };

    const visitMatch: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      plannedDate: { $gte: s.startDate, $lte: s.endDate },
    };
    if (s.srFilter) visitMatch.srId = s.srFilter;

    const targetMatch: Record<string, unknown> = {
      businessId: s.businessId,
      status: "ACTIVE",
      targetMetric: "SALES_REVENUE",
      periodStart: { $lte: s.endDate },
      periodEnd: { $gte: s.startDate },
    };
    if (s.srFilter) {
      targetMatch.targetLevel = "SALES_REPRESENTATIVE";
      targetMatch.srId = s.srFilter;
    } else if (typeof s.dealershipFilter === "string") {
      targetMatch.targetLevel = "DEALERSHIP";
      targetMatch.dealershipId = s.dealershipFilter;
    } else {
      targetMatch.targetLevel = "COMPANY";
    }

    const [currAgg, prevAgg, visitAgg, activeTargets] = await Promise.all([
      Order.aggregate([
        { $match: orderMatch },
        {
          $group: {
            _id: null,
            salesValue: { $sum: "$grandTotal" },
            orderCount: { $sum: 1 },
            orderedQuantity: { $sum: "$totalQuantity" },
          },
        },
      ]),
      Order.aggregate([
        { $match: prevOrderMatch },
        { $group: { _id: null, salesValue: { $sum: "$grandTotal" } } },
      ]),
      Visit.aggregate([
        { $match: visitMatch },
        {
          $group: {
            _id: null,
            totalVisits: { $sum: 1 },
            completedVisits: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
            uniqueOutlets: { $addToSet: { $cond: [{ $eq: ["$status", "COMPLETED"] }, "$outletId", "$$REMOVE"] } },
          },
        },
      ]),
      SalesTarget.find(targetMatch).lean(),
    ]);

    const curr = currAgg[0] || {};
    const prev = prevAgg[0] || {};
    const vis = visitAgg[0] || {};

    const eligibleSalesValue = roundFinancial(curr.salesValue ?? 0);
    const eligibleOrderCount = curr.orderCount ?? 0;
    const totalOrderedQuantity = curr.orderedQuantity ?? 0;
    const previousPeriodSalesValue = roundFinancial(prev.salesValue ?? 0);

    const activeTargetTotalValue = roundFinancial(
      activeTargets.reduce((sum, t) => sum + t.targetValue, 0)
    );
    let activeTargetAchievedValue = 0;
    if (activeTargets.length > 0) {
      const achs = await Promise.all(
        activeTargets.map((t) => TargetAchievementService.computeTargetAchievement(t))
      );
      activeTargetAchievedValue = roundFinancial(
        achs.reduce((sum, a) => sum + a.achievedValue, 0)
      );
    }

    const totalVisits = vis.totalVisits ?? 0;
    const completedVisits = vis.completedVisits ?? 0;

    const result: SalesOverviewKpisDTO = {
      periodStart: s.startDate,
      periodEnd: s.endDate,
      timezone: s.timezone,
      currency: "BDT",
      eligibleSalesValue,
      eligibleOrderCount,
      totalOrderedQuantity,
      averageOrderValue: computeAverageOrderValue(eligibleSalesValue, eligibleOrderCount),
      previousPeriodSalesValue,
      salesGrowthPercentage: computeGrowthPercentage(eligibleSalesValue, previousPeriodSalesValue),
      activeTargetTotalValue,
      activeTargetAchievedValue,
      activeTargetAchievementPercentage: computeAchievementPercentage(
        activeTargetAchievedValue,
        activeTargetTotalValue
      ),
      activeTargetRemainingValue: computeRemainingTarget(
        activeTargetTotalValue,
        activeTargetAchievedValue
      ),
      totalVisits,
      completedVisits,
      uniqueOutletsVisited: Array.isArray(vis.uniqueOutlets) ? vis.uniqueOutlets.length : 0,
      visitCompletionRate: computeAchievementPercentage(completedVisits, totalVisits),
      computedAt: new Date().toISOString(),
    };

    setCachedAnalytics(cacheKey, result);
    return result;
  }

  public static async getSalesTrends(
    auth: AuthContext,
    filters: Partial<AnalyticsFilterInput>
  ): Promise<SalesTrendPointDTO[]> {
    await connectToDatabase();
    const s = resolveAnalyticsScope(auth, filters);
    const format = filters.granularity === "MONTH" ? "%Y-%m" : "%Y-%m-%d";

    const match: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      status: "ERP_ACCEPTED",
      submittedAt: { $gte: s.startUtc, $lte: s.endUtc },
    };
    if (s.srFilter) match.salesRepId = s.srFilter;

    const rows = await Order.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format, date: "$submittedAt", timezone: s.timezone } },
          salesValue: { $sum: "$grandTotal" },
          orderCount: { $sum: 1 },
          orderedQuantity: { $sum: "$totalQuantity" },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return rows.map((r) => ({
      bucket: String(r._id),
      salesValue: roundFinancial(r.salesValue ?? 0),
      orderCount: r.orderCount ?? 0,
      orderedQuantity: r.orderedQuantity ?? 0,
    }));
  }
}
