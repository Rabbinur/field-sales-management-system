import { connectToDatabase } from "@/lib/db/mongodb";
import { Order, Outlet, Product, Visit } from "@/models";
import type { AuthContext } from "@/types/auth";
import type {
  AnalyticsFilterInput,
  CategoryPerformanceDTO,
  ProductPerformanceDTO,
  VisitAnalyticsDTO,
} from "@/types/targets-analytics";
import { computeAchievementPercentage, roundFinancial } from "@/lib/targets/calculations";
import { resolveAnalyticsScope } from "./analytics-helpers";

export class VisitProductAnalyticsService {
  public static async getVisitAnalytics(
    auth: AuthContext,
    filters: Partial<AnalyticsFilterInput>
  ): Promise<VisitAnalyticsDTO> {
    await connectToDatabase();
    const s = resolveAnalyticsScope(auth, filters);

    const visitMatch: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      plannedDate: { $gte: s.startDate, $lte: s.endDate },
    };
    if (s.srFilter) visitMatch.srId = s.srFilter;
    if (filters.beatId) visitMatch.beatId = filters.beatId;
    if (filters.routeId) visitMatch.routeId = filters.routeId;

    const outletMatch: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      status: "ACTIVE",
    };
    if (s.srFilter) outletMatch.assignedSrId = s.srFilter;

    const [summaryAgg, trendAgg, totalAssignedOutlets] = await Promise.all([
      Visit.aggregate([
        { $match: visitMatch },
        {
          $group: {
            _id: null,
            totalVisits: { $sum: 1 },
            completedVisits: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
            cancelledVisits: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
            missedVisits: { $sum: { $cond: [{ $eq: ["$status", "MISSED"] }, 1, 0] } },
            checkInCount: { $sum: { $cond: [{ $ifNull: ["$checkIn.timestamp", false] }, 1, 0] } },
            checkOutCount: { $sum: { $cond: [{ $ifNull: ["$checkOut.timestamp", false] }, 1, 0] } },
            uniqueOutlets: { $addToSet: { $cond: [{ $eq: ["$status", "COMPLETED"] }, "$outletId", "$$REMOVE"] } },
            avgDuration: {
              $avg: {
                $cond: [
                  { $and: [{ $eq: ["$status", "COMPLETED"] }, { $gt: ["$durationMinutes", 0] }] },
                  "$durationMinutes",
                  null,
                ],
              },
            },
          },
        },
      ]),
      Visit.aggregate([
        { $match: visitMatch },
        {
          $group: {
            _id: "$plannedDate",
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Outlet.countDocuments(outletMatch),
    ]);

    const row = summaryAgg[0] || {};
    const totalVisits = row.totalVisits ?? 0;
    const completedVisits = row.completedVisits ?? 0;
    const uniqueOutletsVisited = Array.isArray(row.uniqueOutlets) ? row.uniqueOutlets.length : 0;

    return {
      totalVisits,
      completedVisits,
      cancelledVisits: row.cancelledVisits ?? 0,
      missedVisits: row.missedVisits ?? 0,
      checkInCount: row.checkInCount ?? 0,
      checkOutCount: row.checkOutCount ?? 0,
      uniqueOutletsVisited,
      totalAssignedOutlets,
      outletCoveragePercentage: computeAchievementPercentage(uniqueOutletsVisited, totalAssignedOutlets),
      visitCompletionRate: computeAchievementPercentage(completedVisits, totalVisits),
      averageVisitDurationMinutes: roundFinancial(row.avgDuration ?? 0),
      trends: trendAgg.map((t) => ({
        date: String(t._id),
        total: t.total ?? 0,
        completed: t.completed ?? 0,
      })),
    };
  }

  public static async getProductAnalytics(
    auth: AuthContext,
    filters: Partial<AnalyticsFilterInput>
  ): Promise<{ products: ProductPerformanceDTO[]; categories: CategoryPerformanceDTO[] }> {
    await connectToDatabase();
    const s = resolveAnalyticsScope(auth, filters);

    const match: Record<string, unknown> = {
      businessId: s.businessId,
      dealershipId: s.dealershipFilter,
      status: "ERP_ACCEPTED",
      submittedAt: { $gte: s.startUtc, $lte: s.endUtc },
    };
    if (s.srFilter) match.salesRepId = s.srFilter;

    const itemRows = await Order.aggregate([
      { $match: match },
      { $unwind: "$items" },
      ...(filters.sku ? [{ $match: { "items.sku": filters.sku.toUpperCase() } }] : []),
      {
        $group: {
          _id: "$items.sku",
          productName: { $first: "$items.name" },
          orderedQuantity: { $sum: "$items.quantity" },
          salesValue: { $sum: "$items.lineTotal" },
          orderIds: { $addToSet: "$orderNumber" },
        },
      },
      { $sort: { salesValue: -1 } },
      { $limit: 50 },
    ]);

    const skus = itemRows.map((r) => String(r._id));
    const catalogProducts = skus.length
      ? await Product.find({ businessId: s.businessId, sku: { $in: skus } }).lean()
      : [];
    const catMap = new Map(
      catalogProducts.map((p) => {
        const cat = p.category || "General";
        return [p.sku, { categoryId: cat, categoryName: cat }];
      })
    );

    const totalRevenue = itemRows.reduce((sum, r) => sum + (r.salesValue ?? 0), 0);
    const products: ProductPerformanceDTO[] = itemRows
      .map((r) => {
        const sku = String(r._id);
        const cat = catMap.get(sku) || { categoryId: "uncategorized", categoryName: "General" };
        const salesValue = roundFinancial(r.salesValue ?? 0);
        return {
          sku,
          productName: String(r.productName || sku),
          categoryId: cat.categoryId,
          categoryName: cat.categoryName,
          orderedQuantity: r.orderedQuantity ?? 0,
          salesValue,
          orderCount: Array.isArray(r.orderIds) ? r.orderIds.length : 0,
          revenueSharePercentage: computeAchievementPercentage(salesValue, totalRevenue),
        };
      })
      .filter((p) => !filters.categoryId || p.categoryId === filters.categoryId);

    const categoryAgg = new Map<string, CategoryPerformanceDTO>();
    for (const p of products) {
      const existing = categoryAgg.get(p.categoryId);
      if (existing) {
        existing.orderedQuantity += p.orderedQuantity;
        existing.salesValue = roundFinancial(existing.salesValue + p.salesValue);
      } else {
        categoryAgg.set(p.categoryId, {
          categoryId: p.categoryId,
          categoryName: p.categoryName,
          orderedQuantity: p.orderedQuantity,
          salesValue: p.salesValue,
          revenueSharePercentage: 0,
        });
      }
    }

    const categories = Array.from(categoryAgg.values())
      .map((c) => ({
        ...c,
        revenueSharePercentage: computeAchievementPercentage(c.salesValue, totalRevenue),
      }))
      .sort((a, b) => b.salesValue - a.salesValue);

    return { products, categories };
  }
}
