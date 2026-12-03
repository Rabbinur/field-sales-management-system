import type { SalesTargetDTO, TargetMetric } from "@/types/targets-analytics";
import type { SalesTargetDocument } from "@/models/sales-target";
import { roundFinancial } from "./calculations";

export function defaultUnitForMetric(metric: TargetMetric): string {
  if (metric === "SALES_REVENUE") return "BDT";
  if (metric === "ORDER_COUNT") return "ORDERS";
  if (metric === "PRODUCT_QUANTITY") return "UNITS";
  if (metric === "VISIT_COUNT") return "VISITS";
  return "OUTLETS";
}

export function toTargetDTO(
  doc: SalesTargetDocument,
  achievement?: SalesTargetDTO["achievement"]
): SalesTargetDTO {
  return {
    targetId: doc.targetId,
    targetNumber: doc.targetNumber,
    businessId: doc.businessId,
    parentTargetId: doc.parentTargetId,
    targetLevel: doc.targetLevel,
    dealershipId: doc.dealershipId,
    dealershipName: doc.dealershipName,
    srId: doc.srId,
    srName: doc.srName,
    targetName: doc.targetName,
    targetMetric: doc.targetMetric,
    periodType: doc.periodType,
    periodStart: doc.periodStart,
    periodEnd: doc.periodEnd,
    timezone: doc.timezone,
    targetValue: doc.targetValue,
    allocatedValue: doc.allocatedValue,
    unallocatedValue: roundFinancial(Math.max(doc.targetValue - doc.allocatedValue, 0)),
    unit: doc.unit,
    currency: doc.currency,
    status: doc.status,
    notes: doc.notes,
    createdBy: doc.createdBy,
    createdByName: doc.createdByName,
    history: doc.history || [],
    achievement,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
