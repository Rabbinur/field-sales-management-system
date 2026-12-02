import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireDealershipAccess, requireRole } from "@/lib/auth/authorization";
import { getAuthorizedBusinessId } from "@/lib/orders/mappers";
import { Reconciliation, ReconciliationDocument } from "@/models/reconciliation";
import { ReconciliationRun, ReconciliationRunDocument } from "@/models/reconciliation-run";
import { IntegrationOutbox } from "@/models/integration-outbox";
import { ERPIntegrationError } from "@/types/erp/errors";
import {
  ReconciliationDTO,
  ReconciliationListResponseDTO,
  ReconciliationRunDTO,
  ReconciliationSummaryDTO,
} from "@/types/reconciliation/reconciliation";
import {
  ReconciliationQueryInput,
  ResolveReconciliationInput,
  TriggerReconciliationInput,
} from "@/types/reconciliation/schemas";
import {
  buildReconciliationScopeFilter,
  toReconciliationDTO,
  toReconciliationRunDTO,
} from "./mappers";
import { ReconciliationEngine } from "./reconciliation-engine";
import { executeManualResolution } from "./resolver";

export class ReconciliationService {
  public static async triggerManualRun(
    auth: AuthContext,
    input: TriggerReconciliationInput
  ): Promise<ReconciliationRunDTO> {
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const businessId = getAuthorizedBusinessId(auth);

    let dealershipId = input.dealershipId;
    if (auth.role === "DEALERSHIP_ADMIN") {
      dealershipId = auth.membership.dealershipId;
    } else if (dealershipId) {
      requireDealershipAccess(auth, dealershipId);
    }

    return ReconciliationEngine.runReconciliation({
      businessId,
      dealershipId,
      triggerType: "MANUAL",
      triggeredBy: auth.user.id,
      batchSize: input.batchSize,
    });
  }

  public static async listReconciliations(
    auth: AuthContext,
    query: ReconciliationQueryInput
  ): Promise<ReconciliationListResponseDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const baseScope = buildReconciliationScopeFilter(auth, query.dealershipId);
    const andClauses: Record<string, unknown>[] = [baseScope];

    if (query.status && query.status !== "ALL") andClauses.push({ reconciliationStatus: query.status });
    if (query.severity && query.severity !== "ALL") andClauses.push({ discrepancySeverity: query.severity });
    if (query.sourceType && query.sourceType !== "ALL") andClauses.push({ sourceType: query.sourceType });
    if (query.search && query.search.trim().length > 0) {
      const safe = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safe, "i");
      andClauses.push({
        $or: [
          { reconciliationNumber: regex },
          { sourceReference: regex },
          { sourceExternalId: regex },
        ],
      });
    }

    const filter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));

    const [total, docs] = await Promise.all([
      Reconciliation.countDocuments(filter),
      Reconciliation.find(filter)
        .sort({ detectedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return {
      success: true,
      data: (docs as ReconciliationDocument[]).map(toReconciliationDTO),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getReconciliationById(
    auth: AuthContext,
    idOrNumber: string
  ): Promise<ReconciliationDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildReconciliationScopeFilter(auth);
    const orClauses: Record<string, unknown>[] = [{ reconciliationNumber: idOrNumber.trim() }];
    if (mongoose.Types.ObjectId.isValid(idOrNumber)) {
      orClauses.push({ _id: idOrNumber });
    }

    const doc = (await Reconciliation.findOne({
      $and: [scope, { $or: orClauses }],
    }).lean()) as ReconciliationDocument | null;

    if (!doc) {
      throw new ERPIntegrationError({
        message: `Reconciliation record '${idOrNumber}' not found.`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }

    return toReconciliationDTO(doc);
  }

  public static async resolveDiscrepancy(
    auth: AuthContext,
    id: string,
    input: ResolveReconciliationInput
  ): Promise<ReconciliationDTO> {
    const existing = await this.getReconciliationById(auth, id);
    if (existing.dealershipId && existing.dealershipId !== "SYSTEM") {
      requireDealershipAccess(auth, existing.dealershipId);
    }
    const businessId = getAuthorizedBusinessId(auth);
    const updated = await executeManualResolution(auth, existing.id, businessId, input);
    return toReconciliationDTO(updated);
  }

  public static async retryDiscrepancy(auth: AuthContext, id: string): Promise<ReconciliationRunDTO> {
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const existing = await this.getReconciliationById(auth, id);
    const businessId = getAuthorizedBusinessId(auth);

    return ReconciliationEngine.runReconciliation({
      businessId,
      dealershipId: existing.dealershipId === "SYSTEM" ? undefined : existing.dealershipId,
      triggerType: "MANUAL",
      triggeredBy: auth.user.id,
      batchSize: 25,
    });
  }

  public static async getSummary(auth: AuthContext): Promise<ReconciliationSummaryDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildReconciliationScopeFilter(auth);
    const businessId = getAuthorizedBusinessId(auth);

    const [docs, outboxAttentionCount, lastRunDoc] = await Promise.all([
      Reconciliation.find(scope).select("reconciliationStatus discrepancySeverity").lean() as Promise<
        Array<Pick<ReconciliationDocument, "reconciliationStatus" | "discrepancySeverity">>
      >,
      IntegrationOutbox.countDocuments({
        businessId,
        status: { $in: ["FAILED", "DEAD_LETTER"] },
      }),
      ReconciliationRun.findOne({ businessId }).sort({ startedAt: -1 }).lean() as Promise<
        ReconciliationRunDocument | null
      >,
    ]);

    const summary: ReconciliationSummaryDTO = {
      totalDiscrepancies: docs.length,
      openCount: 0,
      manualReviewCount: 0,
      criticalCount: 0,
      autoResolvedCount: 0,
      manuallyResolvedCount: 0,
      outboxAttentionCount,
      lastRun: lastRunDoc ? toReconciliationRunDTO(lastRunDoc) : null,
    };

    for (const d of docs) {
      if (d.reconciliationStatus === "OPEN") summary.openCount++;
      else if (d.reconciliationStatus === "MANUAL_REVIEW_REQUIRED") summary.manualReviewCount++;
      else if (d.reconciliationStatus === "AUTO_RESOLVED") summary.autoResolvedCount++;
      else if (d.reconciliationStatus === "MANUALLY_RESOLVED") summary.manuallyResolvedCount++;

      if (
        d.discrepancySeverity === "CRITICAL" &&
        (d.reconciliationStatus === "OPEN" || d.reconciliationStatus === "MANUAL_REVIEW_REQUIRED")
      ) {
        summary.criticalCount++;
      }
    }

    return summary;
  }

  public static async listRuns(
    auth: AuthContext,
    page = 1,
    limit = 10
  ): Promise<ReconciliationRunDTO[]> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const businessId = getAuthorizedBusinessId(auth);

    const docs = (await ReconciliationRun.find({ businessId })
      .sort({ startedAt: -1 })
      .skip((Math.max(1, page) - 1) * Math.min(50, limit))
      .limit(Math.min(50, limit))
      .lean()) as ReconciliationRunDocument[];

    return docs.map(toReconciliationRunDTO);
  }

  public static async getRunById(auth: AuthContext, runId: string): Promise<ReconciliationRunDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const businessId = getAuthorizedBusinessId(auth);

    const doc = (await ReconciliationRun.findOne({ businessId, runId }).lean()) as
      | ReconciliationRunDocument
      | null;
    if (!doc) {
      throw new ERPIntegrationError({
        message: `Reconciliation run '${runId}' not found.`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }
    return toReconciliationRunDTO(doc);
  }
}
