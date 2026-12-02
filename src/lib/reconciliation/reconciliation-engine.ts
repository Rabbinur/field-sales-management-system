import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Order, OrderDocument } from "@/models/order";
import { IntegrationOutbox, IntegrationOutboxDocument } from "@/models/integration-outbox";
import { CustomOrder, CustomOrderDocument } from "@/models/custom-order";
import { CatalogSync } from "@/models/catalog-sync";
import { Product } from "@/models/product";
import { Reconciliation, ReconciliationDocument } from "@/models/reconciliation";
import { ERPService } from "@/lib/erp/erp-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { ERPOrderDTO, ERPOrderStatusResult } from "@/types/erp/contracts";
import {
  ReconciliationRunDTO,
  ReconciliationSourceType,
  ReconciliationType,
} from "@/types/reconciliation/reconciliation";
import {
  ComparisonEvaluation,
  compareCustomOrderState,
  compareOutboxEventState,
  compareProductSyncState,
  compareRegularOrderState,
} from "./comparator";
import { acquireTenantRunLock } from "./lock-service";
import { generateReconciliationNumber, toReconciliationRunDTO } from "./mappers";
import { executeSafeAutoResolution } from "./resolver";

export interface RunReconciliationParams {
  businessId: string;
  dealershipId?: string;
  triggerType: "MANUAL" | "SCHEDULED";
  triggeredBy: string;
  batchSize?: number;
}

async function upsertDiscrepancy(params: {
  businessId: string;
  dealershipId: string;
  sourceType: ReconciliationSourceType;
  reconciliationType: ReconciliationType;
  sourceRecordId: string;
  sourceReference: string;
  sourceExternalId?: string | null;
  idempotencyKey?: string | null;
  evaluation: ComparisonEvaluation;
  runId: string;
}): Promise<ReconciliationDocument> {
  const now = new Date();
  const status = params.evaluation.requiresManualReview ? "MANUAL_REVIEW_REQUIRED" : "OPEN";

  return Reconciliation.findOneAndUpdate(
    {
      businessId: params.businessId,
      sourceType: params.sourceType,
      sourceRecordId: params.sourceRecordId,
      discrepancyType: params.evaluation.discrepancyType,
    },
    {
      $setOnInsert: {
        reconciliationNumber: generateReconciliationNumber(),
        detectedAt: now,
      },
      $set: {
        dealershipId: params.dealershipId,
        sourceReference: params.sourceReference,
        sourceExternalId: params.sourceExternalId ?? null,
        idempotencyKey: params.idempotencyKey ?? null,
        reconciliationType: params.reconciliationType,
        reconciliationStatus: status,
        discrepancySeverity: params.evaluation.severity || "MEDIUM",
        localSnapshot: params.evaluation.localSnapshot,
        erpSnapshot: params.evaluation.erpSnapshot,
        differenceSummary: params.evaluation.differenceSummary,
        suggestedAction: params.evaluation.suggestedAction,
        evidenceSource: params.evaluation.evidenceSource,
        runId: params.runId,
        lastAttemptAt: now,
      },
      $inc: { attemptCount: 1 },
      $push: {
        statusHistory: {
          status,
          note: params.evaluation.differenceSummary,
          actorId: "RECONCILIATION_ENGINE",
          runId: params.runId,
          timestamp: now.toISOString(),
        },
      },
    },
    { upsert: true, returnDocument: "after" }
  ) as Promise<ReconciliationDocument>;
}

export class ReconciliationEngine {
  public static async runReconciliation(
    params: RunReconciliationParams
  ): Promise<ReconciliationRunDTO> {
    await connectDB();
    const startTime = Date.now();
    const workerId = `rec-worker-${crypto.randomUUID().slice(0, 8)}`;
    const batchSize = Math.min(100, Math.max(1, params.batchSize || 25));

    const runDoc = await acquireTenantRunLock({
      businessId: params.businessId,
      dealershipId: params.dealershipId,
      triggerType: params.triggerType,
      triggeredBy: params.triggeredBy,
      workerId,
    });

    let recordsChecked = 0;
    let matchedCount = 0;
    let discrepanciesDetected = 0;
    let autoResolvedCount = 0;
    let manualReviewCount = 0;
    let failedCount = 0;

    try {
      const provider = await ERPService.getProvider(params.businessId, params.dealershipId);
      const breaker = circuitBreakerRegistry.getBreaker(params.businessId, provider.providerType);
      const supportsCustomOrders =
        typeof (provider as unknown as Record<string, unknown>).submitCustomOrder === "function";

      const scopeFilter: Record<string, unknown> = { businessId: params.businessId };
      if (params.dealershipId) scopeFilter.dealershipId = params.dealershipId;

      const recordEval = async (
        sourceType: ReconciliationSourceType,
        reconciliationType: ReconciliationType,
        sourceRecordId: string,
        sourceReference: string,
        dealershipId: string,
        evaluation: ComparisonEvaluation,
        sourceExternalId?: string | null,
        idempotencyKey?: string | null
      ) => {
        recordsChecked++;
        if (!evaluation.hasDiscrepancy) {
          matchedCount++;
          return;
        }
        discrepanciesDetected++;
        const doc = await upsertDiscrepancy({
          businessId: params.businessId,
          dealershipId,
          sourceType,
          reconciliationType,
          sourceRecordId,
          sourceReference,
          sourceExternalId,
          idempotencyKey,
          evaluation,
          runId: runDoc.runId,
        });
        if (evaluation.autoResolvable) {
          const resolved = await executeSafeAutoResolution(doc, evaluation, runDoc.runId);
          if (resolved) autoResolvedCount++;
          else manualReviewCount++;
        } else {
          manualReviewCount++;
        }
      };

      // 1. Regular Orders Reconciliation
      const orders = (await Order.find({
        ...scopeFilter,
        status: { $in: ["PENDING_ERP", "FAILED", "ERP_ACCEPTED"] },
      })
        .sort({ updatedAt: -1 })
        .limit(batchSize)
        .lean()) as OrderDocument[];

      for (const order of orders) {
        try {
          let erpOrder: ERPOrderDTO | null = null;
          let erpStatus: ERPOrderStatusResult | null = null;
          if (order.erpOrderId) {
            const ctx = {
              businessId: params.businessId,
              dealershipId: order.dealershipId,
              correlationId: `rec-${runDoc.runId}`,
            };
            [erpOrder, erpStatus] = await Promise.all([
              breaker.execute(() => provider.getOrderByExternalId(ctx, order.erpOrderId!)),
              breaker.execute(() => provider.getOrderStatus(ctx, order.erpOrderId!)),
            ]);
          }
          const evalResult = compareRegularOrderState(order, erpOrder, erpStatus);
          await recordEval(
            "REGULAR_ORDER",
            "ORDER_STATUS",
            order._id.toString(),
            order.orderNumber,
            order.dealershipId,
            evalResult,
            order.erpOrderId,
            order.idempotencyKey
          );
        } catch {
          failedCount++;
        }
      }

      // 2. Outbox Events Reconciliation
      const outboxEvents = (await IntegrationOutbox.find({
        ...scopeFilter,
        status: { $in: ["PENDING", "FAILED", "PROCESSING", "DEAD_LETTER"] },
      })
        .sort({ updatedAt: -1 })
        .limit(batchSize)
        .lean()) as IntegrationOutboxDocument[];

      for (const evt of outboxEvents) {
        const linkedOrder = (await Order.findOne({
          businessId: params.businessId,
          idempotencyKey: evt.idempotencyKey,
        })
          .select("orderNumber status erpOrderId")
          .lean()) as OrderDocument | null;
        const evalResult = compareOutboxEventState(evt, linkedOrder);
        await recordEval(
          "OUTBOX_EVENT",
          "OUTBOX_DELIVERY",
          evt._id.toString(),
          evt.eventId,
          evt.dealershipId,
          evalResult,
          linkedOrder?.erpOrderId,
          evt.idempotencyKey
        );
      }

      // 3. Degraded Custom Orders Reconciliation
      const customOrders = (await CustomOrder.find({
        ...scopeFilter,
        validationCertainty: "ERP_VALIDATION_PENDING",
      })
        .limit(batchSize)
        .lean()) as CustomOrderDocument[];

      for (const co of customOrders) {
        const evalResult = compareCustomOrderState(co, supportsCustomOrders);
        await recordEval(
          "CUSTOM_ORDER",
          "CUSTOM_ORDER_RECOVERY",
          co._id.toString(),
          co.customOrderNumber,
          co.dealershipId,
          evalResult,
          co.erpOrderId,
          co.idempotencyKey
        );
      }

      // 4. Product Catalog Sync Reconciliation (organization-level)
      if (!params.dealershipId) {
        const [latestSync, localCount] = await Promise.all([
          CatalogSync.findOne({ businessId: params.businessId }).sort({ startedAt: -1 }).lean(),
          Product.countDocuments({ businessId: params.businessId }),
        ]);
        const evalResult = compareProductSyncState(latestSync, localCount);
        await recordEval(
          "PRODUCT_SYNC",
          "PRODUCT_CATALOG",
          latestSync?._id?.toString() || params.businessId,
          latestSync?.syncId || "CATALOG-SYNC",
          "SYSTEM",
          evalResult
        );
      }

      runDoc.status = failedCount > 0 ? "PARTIAL" : "COMPLETED";
    } catch (err: unknown) {
      runDoc.status = "FAILED";
      runDoc.errorMessage = err instanceof Error ? err.message : String(err);
    } finally {
      runDoc.recordsChecked = recordsChecked;
      runDoc.matchedCount = matchedCount;
      runDoc.discrepanciesDetected = discrepanciesDetected;
      runDoc.autoResolvedCount = autoResolvedCount;
      runDoc.manualReviewCount = manualReviewCount;
      runDoc.failedCount = failedCount;
      runDoc.completedAt = new Date();
      runDoc.durationMs = Date.now() - startTime;
      runDoc.leaseUntil = null;
      await runDoc.save();
    }

    return toReconciliationRunDTO(runDoc);
  }
}
