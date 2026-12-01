import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole } from "@/lib/auth/authorization";
import { PreOrder, PreOrderDocument } from "@/models/pre-order";
import { ERPIntegrationError } from "@/types/erp/errors";
import {
  PreOrderDTO,
  PreOrderListResponseDTO,
  PreOrderSummaryDTO,
} from "@/types/pre-orders/pre-order";
import { PreOrderQueryInput } from "@/types/pre-orders/schemas";
import { buildPreOrderScopeFilter, toPreOrderDTO } from "./mappers";

export class PreOrderQueryService {
  public static async findScopedDoc(
    auth: AuthContext,
    idOrNumber: string
  ): Promise<PreOrderDocument> {
    const scope = buildPreOrderScopeFilter(auth);
    const orClauses: Record<string, unknown>[] = [{ preOrderNumber: idOrNumber.trim() }];
    if (mongoose.Types.ObjectId.isValid(idOrNumber)) {
      orClauses.push({ _id: idOrNumber });
    }
    const doc = await PreOrder.findOne({ $and: [scope, { $or: orClauses }] });
    if (!doc) {
      throw new ERPIntegrationError({
        message: `Pre-order '${idOrNumber}' not found in your authorized scope.`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }
    return doc;
  }

  public static async listPreOrders(
    auth: AuthContext,
    query: PreOrderQueryInput
  ): Promise<PreOrderListResponseDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const baseScope = buildPreOrderScopeFilter(auth, query.dealershipId);
    const andClauses: Record<string, unknown>[] = [baseScope];

    if (query.status && query.status !== "ALL") andClauses.push({ status: query.status });
    if (query.search && query.search.trim().length > 0) {
      const safe = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safe, "i");
      andClauses.push({ $or: [{ preOrderNumber: regex }, { dealershipName: regex }] });
    }
    if (query.fromDate || query.toDate) {
      const range: Record<string, Date> = {};
      if (query.fromDate) range.$gte = new Date(query.fromDate);
      if (query.toDate) range.$lte = new Date(query.toDate);
      andClauses.push({ createdAt: range });
    }

    const filter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const [total, docs] = await Promise.all([
      PreOrder.countDocuments(filter),
      PreOrder.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ]);

    return {
      success: true,
      data: (docs as PreOrderDocument[]).map(toPreOrderDTO),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getPreOrderById(
    auth: AuthContext,
    idOrNumber: string
  ): Promise<PreOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const doc = await this.findScopedDoc(auth, idOrNumber);
    return toPreOrderDTO(doc);
  }

  public static async getPreOrderSummary(auth: AuthContext): Promise<PreOrderSummaryDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildPreOrderScopeFilter(auth);
    const agg = await PreOrder.aggregate<{ _id: string; count: number; totalAmount: number }>([
      { $match: scope },
      { $group: { _id: "$status", count: { $sum: 1 }, totalAmount: { $sum: "$totalAmount" } } },
    ]);

    const summary: PreOrderSummaryDTO = {
      totalPreOrders: 0,
      draftCount: 0,
      submittedOrReviewCount: 0,
      confirmedOrReadyCount: 0,
      cancelledOrRejectedCount: 0,
      totalAmount: 0,
      currency: "BDT",
    };

    for (const row of agg) {
      summary.totalPreOrders += row.count;
      summary.totalAmount += row.totalAmount;
      if (row._id === "DRAFT") summary.draftCount += row.count;
      else if (
        row._id === "SUBMITTED" ||
        row._id === "UNDER_REVIEW" ||
        row._id === "PARTIALLY_AVAILABLE"
      )
        summary.submittedOrReviewCount += row.count;
      else if (row._id === "CONFIRMED" || row._id === "READY_FOR_FULFILLMENT")
        summary.confirmedOrReadyCount += row.count;
      else if (row._id === "CANCELLED" || row._id === "REJECTED")
        summary.cancelledOrRejectedCount += row.count;
    }

    return summary;
  }
}
