import { connectToDatabase } from "@/lib/db/mongodb";
import { Order, Visit } from "@/models";
import type { TargetAchievementDTO } from "@/types/targets-analytics";
import type { SalesTargetDocument } from "@/models/sales-target";
import { toUtcDateRange } from "./period-utils";
import {
  computeAchievementPercentage,
  computeRemainingTarget,
  roundFinancial,
} from "./calculations";

export class TargetAchievementService {
  public static async computeTargetAchievement(
    target: Pick<
      SalesTargetDocument,
      | "targetId"
      | "businessId"
      | "targetLevel"
      | "dealershipId"
      | "srId"
      | "targetMetric"
      | "periodStart"
      | "periodEnd"
      | "timezone"
      | "targetValue"
      | "unit"
      | "currency"
    >
  ): Promise<TargetAchievementDTO> {
    await connectToDatabase();
    const { startUtc, endUtc } = toUtcDateRange(
      target.periodStart,
      target.periodEnd,
      target.timezone || "Asia/Dhaka"
    );

    const orderMatch: Record<string, unknown> = {
      businessId: target.businessId,
      status: "ERP_ACCEPTED",
      submittedAt: { $gte: startUtc, $lte: endUtc },
    };

    const visitMatch: Record<string, unknown> = {
      businessId: target.businessId,
      status: "COMPLETED",
      plannedDate: { $gte: target.periodStart, $lte: target.periodEnd },
    };

    if (target.targetLevel === "DEALERSHIP" && target.dealershipId) {
      orderMatch.dealershipId = target.dealershipId;
      visitMatch.dealershipId = target.dealershipId;
    } else if (target.targetLevel === "SALES_REPRESENTATIVE" && target.srId) {
      if (target.dealershipId) {
        orderMatch.dealershipId = target.dealershipId;
        visitMatch.dealershipId = target.dealershipId;
      }
      orderMatch.salesRepId = target.srId;
      visitMatch.srId = target.srId;
    }

    const [orderAgg, visitAgg] = await Promise.all([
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
      Visit.aggregate([
        { $match: visitMatch },
        {
          $group: {
            _id: null,
            visitCount: { $sum: 1 },
            uniqueOutlets: { $addToSet: "$outletId" },
          },
        },
      ]),
    ]);

    const orderRow = orderAgg[0] as
      | { salesValue?: number; orderCount?: number; orderedQuantity?: number }
      | undefined;
    const visitRow = visitAgg[0] as
      | { visitCount?: number; uniqueOutlets?: string[] }
      | undefined;

    const eligibleOrderCount = orderRow?.orderCount ?? 0;
    const eligibleVisitCount = visitRow?.visitCount ?? 0;

    let achievedValue = 0;
    if (target.targetMetric === "SALES_REVENUE") {
      achievedValue = roundFinancial(orderRow?.salesValue ?? 0);
    } else if (target.targetMetric === "ORDER_COUNT") {
      achievedValue = eligibleOrderCount;
    } else if (target.targetMetric === "PRODUCT_QUANTITY") {
      achievedValue = orderRow?.orderedQuantity ?? 0;
    } else if (target.targetMetric === "VISIT_COUNT") {
      achievedValue = eligibleVisitCount;
    } else if (target.targetMetric === "UNIQUE_OUTLET_VISITS") {
      achievedValue = visitRow?.uniqueOutlets?.length ?? 0;
    }

    return {
      targetId: target.targetId,
      targetValue: roundFinancial(target.targetValue),
      achievedValue,
      remainingValue: computeRemainingTarget(target.targetValue, achievedValue),
      achievementPercentage: computeAchievementPercentage(achievedValue, target.targetValue),
      unit: target.unit || "BDT",
      currency: target.currency || "BDT",
      eligibleOrderCount,
      eligibleVisitCount,
      computedAt: new Date().toISOString(),
    };
  }
}
