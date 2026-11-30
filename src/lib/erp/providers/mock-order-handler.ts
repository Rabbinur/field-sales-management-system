import crypto from "crypto";
import {
  ERPRequestContext,
  ERPOrderSubmission,
  ERPOrderSubmissionResult,
  ERPOrderStatusResult,
  ERPOrderDTO,
} from "@/types/erp/contracts";
import { ERPIntegrationError } from "@/types/erp/errors";

export async function handleMockOrderSubmission(
  ctx: ERPRequestContext,
  order: ERPOrderSubmission
): Promise<ERPOrderSubmissionResult> {
  // Simulated error triggers for resilience testing
  if (order.externalCustomerId === "CUST-SIM-TIMEOUT" || order.items.some((i) => i.sku === "SKU-SIM-TIMEOUT")) {
    throw new ERPIntegrationError({
      message: "Remote ERP order endpoint timed out.",
      category: "TIMEOUT",
      statusCode: 504,
      isTransient: true,
      correlationId: ctx.correlationId,
    });
  }

  if (order.externalCustomerId === "CUST-SIM-UNAVAILABLE" || order.items.some((i) => i.sku === "SKU-SIM-UNAVAILABLE")) {
    throw new ERPIntegrationError({
      message: "Remote ERP order gateway unavailable.",
      category: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
      isTransient: true,
      correlationId: ctx.correlationId,
    });
  }

  if (order.externalCustomerId === "CUST-SIM-REJECT") {
    const keyHash = crypto.createHash("sha256").update(order.idempotencyKey).digest("hex").slice(0, 8).toUpperCase();
    return {
      externalOrderId: `ERP-REJ-${keyHash}`,
      idempotencyKey: order.idempotencyKey,
      status: "REJECTED",
      message: "Sales order rejected by Mother Company ERP credit limit constraints.",
      acceptedAt: new Date().toISOString(),
      isMock: true,
    };
  }

  if (order.externalCustomerId === "CUST-SIM-HOLD") {
    const keyHash = crypto.createHash("sha256").update(order.idempotencyKey).digest("hex").slice(0, 8).toUpperCase();
    return {
      externalOrderId: `ERP-HOLD-${keyHash}`,
      idempotencyKey: order.idempotencyKey,
      status: "HELD_FOR_CREDIT",
      message: "Sales order queued on administrative credit review hold.",
      acceptedAt: new Date().toISOString(),
      isMock: true,
    };
  }

  const keyHash = crypto.createHash("sha256").update(order.idempotencyKey).digest("hex").slice(0, 8).toUpperCase();
  const externalOrderId = `ERP-ORD-MOCK-${keyHash}`;

  return {
    externalOrderId,
    idempotencyKey: order.idempotencyKey,
    status: "ACCEPTED",
    message: "Order successfully booked in Mother Company Mock ERP ledger.",
    acceptedAt: new Date().toISOString(),
    isMock: true,
  };
}

export async function handleMockOrderStatus(
  _ctx: ERPRequestContext,
  externalOrderId: string
): Promise<ERPOrderStatusResult> {
  return {
    externalOrderId,
    status: "PROCESSING",
    updatedAt: new Date().toISOString(),
    isMock: true,
  };
}

export async function handleMockGetOrder(
  ctx: ERPRequestContext,
  externalOrderId: string
): Promise<ERPOrderDTO | null> {
  return {
    externalOrderId,
    idempotencyKey: `mock-key-${externalOrderId}`,
    externalCustomerId: "ERP-CUST-001",
    dealershipId: ctx.dealershipId || "dlr-1",
    items: [{ sku: "SKU-OIL-5L", quantity: 5, unitPrice: 850 }],
    totalAmount: 4250,
    currency: "BDT",
    status: "ACCEPTED",
    createdAt: new Date().toISOString(),
    isMock: true,
  };
}
