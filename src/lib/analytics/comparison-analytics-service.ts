import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership, Order, SalesTarget, User, Visit } from "@/models";
import type { AuthContext } from "@/types/auth";
import type {
  AnalyticsFilterInput,
  DealershipPerformanceDTO,
  SrPerformanceDTO,
} from "@/types/targets-analytics";
import {
  computeAchievementPercentage,
  computeAverageOrderValue,
  roundFinancial,
} from "@/lib/targets/calculations";
import { resolveAnalyticsScope } from "./analytics-helpers";

export class ComparisonAnalyticsService {
  public static async getDealershipComparison(
    auth: AuthContext,
    filters: Partial<AnalyticsFilterInput>
  ): Promise<DealershipPerformanceDTO[]> {
    await connectToDatabase();
    const s = resolveAnalyticsScope(auth, filters);

    const [dealerships, orderRows, visitRows, targets] = await Promise.all([
      Dealership.find({ businessId: s.businessId, dealershipId: s.dealershipFilter }).lean(),
      Order.aggregate([
        {
          $match: {
            businessId: s.businessId,
            dealershipId: s.dealershipFilter,
            status: "ERP_ACCEPTED",
            submittedAt: { $gte: s.startUtc, $lte: s.endUtc },
          },
        },
        {
          $group: {
            _id: "$dealershipId",
            salesValue: { $sum: "$grandTotal" },
            orderCount: { $sum: 1 },
            orderedQuantity: { $sum: "$totalQuantity" },
          },
        },
      ]),
      Visit.aggregate([
        {
          $match: {
            businessId: s.businessId,
            dealershipId: s.dealershipFilter,
            status: "COMPLETED",
            plannedDate: { $gte: s.startDate, $lte: s.endDate },
          },
        },
        { $group: { _id: "$dealershipId", completedVisits: { $sum: 1 } } },
      ]),
      SalesTarget.find({
        businessId: s.businessId,
        targetLevel: "DEALERSHIP",
        targetMetric: "SALES_REVENUE",
        status: "ACTIVE",
        dealershipId: s.dealershipFilter,
        periodStart: { $lte: s.endDate },
        periodEnd: { $gte: s.startDate },
      }).lean(),
    ]);

    const orderMap = new Map(orderRows.map((r) => [String(r._id), r]));
    const visitMap = new Map(visitRows.map((r) => [String(r._id), r.completedVisits ?? 0]));
    const targetMap = new Map<string, number>();
    for (const t of targets) {
      if (t.dealershipId) {
        targetMap.set(t.dealershipId, (targetMap.get(t.dealershipId) || 0) + t.targetValue);
      }
    }

    return dealerships
      .map((d) => {
        const o = orderMap.get(d.dealershipId);
        const salesValue = roundFinancial(o?.salesValue ?? 0);
        const orderCount = o?.orderCount ?? 0;
        const targetValue = roundFinancial(targetMap.get(d.dealershipId) ?? 0);
        return {
          dealershipId: d.dealershipId,
          dealershipName: d.name,
          dealershipCode: d.code,
          salesValue,
          orderCount,
          orderedQuantity: o?.orderedQuantity ?? 0,
          averageOrderValue: computeAverageOrderValue(salesValue, orderCount),
          targetValue,
          achievedValue: salesValue,
          achievementPercentage: computeAchievementPercentage(salesValue, targetValue),
          completedVisits: visitMap.get(d.dealershipId) ?? 0,
        };
      })
      .sort((a, b) => b.salesValue - a.salesValue);
  }

  public static async getSrPerformance(
    auth: AuthContext,
    filters: Partial<AnalyticsFilterInput>
  ): Promise<SrPerformanceDTO[]> {
    await connectToDatabase();
    const s = resolveAnalyticsScope(auth, filters);

    const orderMatch: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      status: "ERP_ACCEPTED",
      submittedAt: { $gte: s.startUtc, $lte: s.endUtc },
    };
    const visitMatch: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      plannedDate: { $gte: s.startDate, $lte: s.endDate },
    };
    if (s.srFilter) {
      orderMatch.salesRepId = s.srFilter;
      visitMatch.srId = s.srFilter;
    }

    const [orderRows, visitRows, targets] = await Promise.all([
      Order.aggregate([
        { $match: orderMatch },
        {
          $group: {
            _id: "$salesRepId",
            srName: { $first: "$salesRepName" },
            dealershipId: { $first: "$dealershipId" },
            salesValue: { $sum: "$grandTotal" },
            orderCount: { $sum: 1 },
            orderedQuantity: { $sum: "$totalQuantity" },
          },
        },
      ]),
      Visit.aggregate([
        { $match: visitMatch },
        {
          $group: {
            _id: "$srId",
            dealershipId: { $first: "$dealershipId" },
            totalVisits: { $sum: 1 },
            completedVisits: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
            uniqueOutlets: { $addToSet: { $cond: [{ $eq: ["$status", "COMPLETED"] }, "$outletId", "$$REMOVE"] } },
          },
        },
      ]),
      SalesTarget.find({
        businessId: s.businessId,
        targetLevel: "SALES_REPRESENTATIVE",
        targetMetric: "SALES_REVENUE",
        status: "ACTIVE",
        ...(s.srFilter ? { srId: s.srFilter } : { dealershipId: s.dealershipFilter }),
        periodStart: { $lte: s.endDate },
        periodEnd: { $gte: s.startDate },
      }).lean(),
    ]);

    const srIds = new Set<string>([
      ...orderRows.map((r) => String(r._id)),
      ...visitRows.map((r) => String(r._id)),
      ...targets.filter((t) => t.srId).map((t) => String(t.srId)),
    ]);

    const users = srIds.size
      ? await User.find({ _id: { $in: Array.from(srIds) } }).lean().catch(() => [])
      : [];
    const userMap = new Map(users.map((u) => [String(u._id), u.name]));
    const orderMap = new Map(orderRows.map((r) => [String(r._id), r]));
    const visitMap = new Map(visitRows.map((r) => [String(r._id), r]));
    const targetMap = new Map<string, number>();
    for (const t of targets) {
      if (t.srId) targetMap.set(t.srId, (targetMap.get(t.srId) || 0) + t.targetValue);
    }

    return Array.from(srIds)
      .map((srId) => {
        const o = orderMap.get(srId);
        const v = visitMap.get(srId);
        const salesValue = roundFinancial(o?.salesValue ?? 0);
        const orderCount = o?.orderCount ?? 0;
        const totalVisits = v?.totalVisits ?? 0;
        const completedVisits = v?.completedVisits ?? 0;
        const targetValue = roundFinancial(targetMap.get(srId) ?? 0);
        return {
          srId,
          srName: o?.srName || userMap.get(srId) || srId,
          dealershipId: o?.dealershipId || v?.dealershipId || "",
          salesValue,
          orderCount,
          orderedQuantity: o?.orderedQuantity ?? 0,
          averageOrderValue: computeAverageOrderValue(salesValue, orderCount),
          totalVisits,
          completedVisits,
          uniqueOutletsVisited: Array.isArray(v?.uniqueOutlets) ? v.uniqueOutlets.length : 0,
          visitCompletionRate: computeAchievementPercentage(completedVisits, totalVisits),
          targetValue,
          achievementPercentage: computeAchievementPercentage(salesValue, targetValue),
        };
      })
      .sort((a, b) => b.salesValue - a.salesValue);
  }
}
