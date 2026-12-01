import crypto from "crypto";
import { OrderDocument } from "@/models/order";
import { ERPService } from "@/lib/erp/erp-service";
import { IdempotencyService } from "@/lib/erp/idempotency-service";
import { OutboxService } from "@/lib/erp/outbox-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import {
  ERPOrderSubmission,
  ERPOrderSubmissionResult,
  ERPRequestContext,
} from "@/types/erp/contracts";
import { ERPIntegrationError } from "@/types/erp/errors";
import { toOrderDTO } from "./mappers";

/**
 * Enqueues an outbox event and dispatches the order to the authoritative ERP provider
 * under circuit-breaker protection, updating local status and idempotency state.
 */
export async function dispatchOrderToERP(
  orderDoc: OrderDocument,
  actorId: string
): Promise<OrderDocument> {
  const erpSubmission: ERPOrderSubmission = {
    idempotencyKey: orderDoc.idempotencyKey,
    externalCustomerId: orderDoc.erpCustomerId,
    dealershipId: orderDoc.dealershipId,
    items: orderDoc.items.map((i) => ({
      sku: i.sku,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    totalAmount: orderDoc.grandTotal,
    currency: orderDoc.currency,
    notes: orderDoc.notes,
  };

  const outboxEvent = await OutboxService.enqueueEvent({
    idempotencyKey: orderDoc.idempotencyKey,
    businessId: orderDoc.businessId,
    dealershipId: orderDoc.dealershipId,
    eventType: "ORDER_SUBMISSION",
    payload: erpSubmission as unknown as Record<string, unknown>,
  });

  const provider = await ERPService.getProvider(orderDoc.businessId, orderDoc.dealershipId);
  const breaker = circuitBreakerRegistry.getBreaker(orderDoc.businessId, provider.providerType);
  const ctx: ERPRequestContext = {
    businessId: orderDoc.businessId,
    dealershipId: orderDoc.dealershipId,
    correlationId: outboxEvent.correlationId || crypto.randomUUID(),
  };

  try {
    const erpResult: ERPOrderSubmissionResult = await breaker.execute(() =>
      provider.submitOrder(ctx, erpSubmission)
    );
    const now = new Date();
    orderDoc.erpOrderId = erpResult.externalOrderId;
    orderDoc.erpMessage = erpResult.message;
    orderDoc.isMock = erpResult.isMock;

    if (erpResult.status === "ACCEPTED") {
      orderDoc.status = "ERP_ACCEPTED";
      orderDoc.erpSyncStatus = "ACCEPTED";
      orderDoc.erpAcceptedAt = now;
      await OutboxService.markSucceeded(
        outboxEvent.eventId,
        erpResult as unknown as Record<string, unknown>
      );
    } else if (erpResult.status === "HELD_FOR_CREDIT") {
      orderDoc.status = "HELD_FOR_CREDIT";
      orderDoc.erpSyncStatus = "HELD_FOR_CREDIT";
      orderDoc.failureReason = erpResult.message;
      await OutboxService.markSucceeded(
        outboxEvent.eventId,
        erpResult as unknown as Record<string, unknown>
      );
    } else {
      orderDoc.status = "ERP_REJECTED";
      orderDoc.erpSyncStatus = "REJECTED";
      orderDoc.failureReason = erpResult.message;
      await OutboxService.markFailed(
        outboxEvent.eventId,
        new ERPIntegrationError({
          message: erpResult.message,
          category: "VALIDATION_ERROR",
          statusCode: 422,
          isTransient: false,
        })
      );
    }

    orderDoc.timeline.push({
      status: orderDoc.status,
      erpSyncStatus: orderDoc.erpSyncStatus,
      message: erpResult.message,
      timestamp: now.toISOString(),
      actorId,
    });
    await orderDoc.save();
    await IdempotencyService.completeRequest(
      orderDoc.idempotencyKey,
      toOrderDTO(orderDoc) as unknown as Record<string, unknown>
    );
    return orderDoc;
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const isTimeout = err instanceof ERPIntegrationError && err.category === "TIMEOUT";
    orderDoc.status = "PENDING_ERP";
    orderDoc.erpSyncStatus = isTimeout ? "TIMEOUT_UNKNOWN" : "FAILED";
    orderDoc.failureReason = errMsg;
    orderDoc.timeline.push({
      status: "PENDING_ERP",
      erpSyncStatus: orderDoc.erpSyncStatus,
      message: `ERP submission deferred (${orderDoc.erpSyncStatus}): ${errMsg}`,
      timestamp: new Date().toISOString(),
      actorId,
    });
    await orderDoc.save();
    await Promise.all([
      OutboxService.markFailed(outboxEvent.eventId, err),
      IdempotencyService.failRequest(orderDoc.idempotencyKey, errMsg),
    ]);
    return orderDoc;
  }
}
