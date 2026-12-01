import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole } from "@/lib/auth/authorization";
import { CustomOrder, CustomOrderDocument } from "@/models/custom-order";
import { ERPIntegrationError } from "@/types/erp/errors";
import {
  CustomOrderDTO,
  CustomOrderListResponseDTO,
  DegradedSummaryDTO,
} from "@/types/custom-orders/custom-order";
import { CustomOrderQueryInput } from "@/types/custom-orders/schemas";
import { buildCustomOrderScopeFilter, toCustomOrderDTO } from "./mappers";

export class CustomOrderQueryService {
  public static async findScopedDoc(
    auth: AuthContext,
    idOrNumber: string
  ): Promise<CustomOrderDocument> {
    const scope = buildCustomOrderScopeFilter(auth);
    const orClauses: Record<string, unknown>[] = [{ customOrderNumber: idOrNumber.trim() }];
    if (mongoose.Types.ObjectId.isValid(idOrNumber)) {
      orClauses.push({ _id: idOrNumber });
    }
    const doc = await CustomOrder.findOne({ $and: [scope, { $or: orClauses }] });
    if (!doc) {
      throw new ERPIntegrationError({
        message: `Custom order '${idOrNumber}' not found in your authorized scope.`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }
    return doc;
  }

  public static async listCustomOrders(
    auth: AuthContext,
    query: CustomOrderQueryInput
  ): Promise<CustomOrderListResponseDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const baseScope = buildCustomOrderScopeFilter(auth, query.dealershipId);
    const andClauses: Record<string, unknown>[] = [baseScope];

    if (query.status && query.status !== "ALL") andClauses.push({ status: query.status });
    if (query.degradedOnly) andClauses.push({ degradedModeCaptured: true });
    if (query.search && query.search.trim().length > 0) {
      const safe = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safe, "i");
      andClauses.push({
        $or: [{ customOrderNumber: regex }, { title: regex }, { dealershipName: regex }],
      });
    }

    const filter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));

    const [total, docs] = await Promise.all([
      CustomOrder.countDocuments(filter),
      CustomOrder.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return {
      success: true,
      data: (docs as CustomOrderDocument[]).map(toCustomOrderDTO),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getCustomOrderById(
    auth: AuthContext,
    idOrNumber: string
  ): Promise<CustomOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const doc = await this.findScopedDoc(auth, idOrNumber);
    return toCustomOrderDTO(doc);
  }

  public static async getDegradedSummary(auth: AuthContext): Promise<DegradedSummaryDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildCustomOrderScopeFilter(auth);
    const docs = (await CustomOrder.find(scope)
      .select("status validationCertainty degradedModeCaptured")
      .lean()) as Array<
      Pick<CustomOrderDocument, "status" | "validationCertainty" | "degradedModeCaptured">
    >;

    const summary: DegradedSummaryDTO = {
      totalCustomOrders: docs.length,
      degradedPendingCount: 0,
      locallyValidatedCount: 0,
      erpValidatedCount: 0,
      approvedCount: 0,
      erpAcceptedCount: 0,
      rejectedOrCancelledCount: 0,
    };

    for (const d of docs) {
      if (d.validationCertainty === "ERP_VALIDATION_PENDING") summary.degradedPendingCount++;
      else if (d.validationCertainty === "LOCALLY_VALIDATED") summary.locallyValidatedCount++;
      else if (d.validationCertainty === "ERP_VALIDATED") summary.erpValidatedCount++;

      if (d.status === "APPROVED") summary.approvedCount++;
      else if (d.status === "ERP_ACCEPTED") summary.erpAcceptedCount++;
      else if (d.status === "REJECTED" || d.status === "ERP_REJECTED" || d.status === "CANCELLED")
        summary.rejectedOrCancelledCount++;
    }

    return summary;
  }
}
