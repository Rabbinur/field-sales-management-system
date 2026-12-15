import { describe, it, expect, vi, beforeEach } from "vitest";
import { OrderService } from "@/lib/orders/order-service";
import { OrderValidationService } from "@/lib/orders/validation-service";
import { Order } from "@/models/order";
import { Dealership } from "@/models/dealership";
import { IntegrationOutbox } from "@/models/integration-outbox";
import { IdempotencyService } from "@/lib/erp/idempotency-service";
import { OutboxService } from "@/lib/erp/outbox-service";
import { ERPService } from "@/lib/erp/erp-service";
import { MockERPProvider } from "@/lib/erp/providers/mock-erp-provider";
import { AuthContext } from "@/types/auth";

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

const srAuth: AuthContext = {
  user: { id: "usr-sr-1", name: "Tanvir SR", email: "sr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-1",
    businessId: "biz-1",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:create"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-1",
};

const superAdminAuth: AuthContext = {
  user: { id: "usr-sa-1", name: "Super Admin", email: "sa@sys.test", status: "ACTIVE" },
  membership: {
    id: "mem-sa-1",
    businessId: "biz-1",
    permissions: [],
    role: "SOFTWARE_SUPER_ADMIN",
  },
  role: "SOFTWARE_SUPER_ADMIN",
  sessionId: "sess-sa",
};

function mockValidValidation(erpCustomerId = "DHK-01") {
  vi.spyOn(OrderValidationService, "validateOrder").mockResolvedValue({
    validation: {
      valid: true,
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      items: [
        {
          productId: "prod-1",
          erpProductId: "ERP-PROD-001",
          sku: "SKU-OIL-5L",
          name: "Soyabean Oil 5L",
          unit: "Bottle",
          quantity: 2,
          unitPrice: 850,
          discountPercentage: 0,
          discountAmount: 0,
          lineSubtotal: 1700,
          lineTotal: 1700,
        },
      ],
      totalQuantity: 2,
      subtotal: 1700,
      totalDiscount: 0,
      grandTotal: 1700,
      currency: "BDT",
      priceChanges: [],
      stockShortages: [],
      errors: [],
    },
    dealership: { dealershipId: "dlr-1", name: "Dhaka Hub", code: "DHK-01", status: "ACTIVE" } as any,
    erpCustomerId,
  });
}

describe("Phase 7: OrderService Submission, Idempotency & RBAC Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("creates order, dispatches to Mock ERP, and marks ERP_ACCEPTED", async () => {
    mockValidValidation();
    vi.spyOn(IdempotencyService, "beginRequest").mockResolvedValue({ isCached: false });
    vi.spyOn(IdempotencyService, "completeRequest").mockResolvedValue(undefined);
    vi.spyOn(OutboxService, "enqueueEvent").mockResolvedValue({
      eventId: "EVT-1",
      correlationId: "corr-1",
    } as any);
    vi.spyOn(OutboxService, "markSucceeded").mockResolvedValue(null);
    vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

    const mockOrderDoc: any = {
      _id: "ord-id-1",
      orderNumber: "ORD-20261201-ABC123",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      dealershipCode: "DHK-01",
      erpCustomerId: "DHK-01",
      salesRepId: "usr-sr-1",
      salesRepName: "Tanvir SR",
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-1",
      source: "WEB_PORTAL",
      items: [{ sku: "SKU-OIL-5L", quantity: 2, unitPrice: 850, lineTotal: 1700 }],
      totalQuantity: 2,
      subtotal: 1700,
      totalDiscount: 0,
      grandTotal: 1700,
      currency: "BDT",
      status: "PENDING_ERP",
      erpSyncStatus: "PENDING",
      timeline: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Order, "findOne").mockResolvedValue(null);
    vi.spyOn(Order, "create").mockResolvedValue(mockOrderDoc);

    const res = await OrderService.createAndSubmitOrder(srAuth, {
      dealershipId: "dlr-1",
      items: [{ sku: "SKU-OIL-5L", quantity: 2 }],
      source: "WEB_PORTAL",
      confirmPriceUpdate: false,
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-1",
    });

    expect(res.httpStatus).toBe(201);
    expect(res.isIdempotentReplay).toBe(false);
    expect(res.order.status).toBe("ERP_ACCEPTED");
    expect(res.order.erpOrderId).toMatch(/^ERP-ORD-MOCK-/);
    expect(OutboxService.markSucceeded).toHaveBeenCalled();
    expect(IdempotencyService.completeRequest).toHaveBeenCalled();
  });

  it("handles ERP timeout safely by keeping order PENDING_ERP (never falsely ERP_ACCEPTED)", async () => {
    mockValidValidation("CUST-SIM-TIMEOUT");
    vi.spyOn(IdempotencyService, "beginRequest").mockResolvedValue({ isCached: false });
    vi.spyOn(IdempotencyService, "failRequest").mockResolvedValue(undefined);
    vi.spyOn(OutboxService, "enqueueEvent").mockResolvedValue({
      eventId: "EVT-2",
      correlationId: "corr-2",
    } as any);
    vi.spyOn(OutboxService, "markFailed").mockResolvedValue(null);
    vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

    const mockOrderDoc: any = {
      _id: "ord-id-2",
      orderNumber: "ORD-20261201-TIMEOU",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      dealershipCode: "DHK-01",
      erpCustomerId: "CUST-SIM-TIMEOUT",
      salesRepId: "usr-sr-1",
      salesRepName: "Tanvir SR",
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-2",
      source: "WEB_PORTAL",
      items: [{ sku: "SKU-OIL-5L", quantity: 2, unitPrice: 850, lineTotal: 1700 }],
      totalQuantity: 2,
      subtotal: 1700,
      totalDiscount: 0,
      grandTotal: 1700,
      currency: "BDT",
      status: "PENDING_ERP",
      erpSyncStatus: "PENDING",
      timeline: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Order, "findOne").mockResolvedValue(null);
    vi.spyOn(Order, "create").mockResolvedValue(mockOrderDoc);

    const res = await OrderService.createAndSubmitOrder(srAuth, {
      dealershipId: "dlr-1",
      items: [{ sku: "SKU-OIL-5L", quantity: 2 }],
      source: "WEB_PORTAL",
      confirmPriceUpdate: false,
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-2",
    });

    expect(res.order.status).toBe("PENDING_ERP");
    expect(res.order.erpSyncStatus).toBe("TIMEOUT_UNKNOWN");
    expect(OutboxService.markFailed).toHaveBeenCalled();
  });

  it("returns cached order on idempotent replay without creating duplicate", async () => {
    const cachedDto = { id: "ord-cached", orderNumber: "ORD-CACHED", status: "ERP_ACCEPTED" } as any;
    vi.spyOn(IdempotencyService, "beginRequest").mockResolvedValue({
      isCached: true,
      cachedResponse: cachedDto,
    });
    vi.spyOn(Order, "findOne").mockResolvedValue(null);
    const createSpy = vi.spyOn(Order, "create");

    const res = await OrderService.createAndSubmitOrder(srAuth, {
      dealershipId: "dlr-1",
      items: [{ sku: "SKU-OIL-5L", quantity: 2 }],
      source: "WEB_PORTAL",
      confirmPriceUpdate: false,
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-replay",
    });

    expect(res.isIdempotentReplay).toBe(true);
    expect(res.httpStatus).toBe(200);
    expect(res.order.orderNumber).toBe("ORD-CACHED");
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("re-dispatches existing FAILED order on idempotent retry without creating duplicate", async () => {
    mockValidValidation("6b163374778c7e2184321713");
    vi.spyOn(IdempotencyService, "beginRequest").mockResolvedValue({ isCached: false });
    vi.spyOn(IdempotencyService, "completeRequest").mockResolvedValue(undefined);
    vi.spyOn(OutboxService, "enqueueEvent").mockResolvedValue({
      eventId: "EVT-RETRY",
      correlationId: "corr-retry",
    } as any);
    vi.spyOn(OutboxService, "markSucceeded").mockResolvedValue(null);
    vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

    const existingFailedOrder: any = {
      _id: "ord-failed-1",
      orderNumber: "ORD-20261207-FAILED1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      dealershipCode: "DHK-01",
      erpCustomerId: "DHK-01",
      salesRepId: "usr-sr-1",
      salesRepName: "Tanvir SR",
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-retry-failed",
      source: "WEB_PORTAL",
      items: [{ sku: "SKU-OIL-5L", quantity: 2, unitPrice: 850, lineTotal: 1700 }],
      totalQuantity: 2,
      subtotal: 1700,
      totalDiscount: 0,
      grandTotal: 1700,
      currency: "BDT",
      status: "PENDING_ERP",
      erpSyncStatus: "FAILED",
      timeline: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Order, "findOne").mockResolvedValue(existingFailedOrder);
    const createSpy = vi.spyOn(Order, "create");

    const res = await OrderService.createAndSubmitOrder(srAuth, {
      dealershipId: "dlr-1",
      items: [{ sku: "SKU-OIL-5L", quantity: 2 }],
      source: "WEB_PORTAL",
      confirmPriceUpdate: false,
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-retry-failed",
    });

    expect(createSpy).not.toHaveBeenCalled();
    expect(res.httpStatus).toBe(200);
    expect(res.isIdempotentReplay).toBe(true);
    expect(existingFailedOrder.erpCustomerId).toBe("6b163374778c7e2184321713");
    expect(res.order.status).toBe("ERP_ACCEPTED");
    expect(OutboxService.markSucceeded).toHaveBeenCalled();
  });

  it("denies SOFTWARE_SUPER_ADMIN commercial order listing", async () => {
    await expect(
      OrderService.listOrders(superAdminAuth, { page: 1, limit: 20, status: "ALL" })
    ).rejects.toThrow("not authorized");
  });

  it("rejects retry on finalized ERP_ACCEPTED order", async () => {
    vi.spyOn(Order, "findOne").mockResolvedValue({
      _id: "ord-final",
      orderNumber: "ORD-FINAL",
      status: "ERP_ACCEPTED",
    } as any);

    await expect(OrderService.retryOrderSubmission(srAuth, "ORD-FINAL")).rejects.toThrow(
      "already finalized"
    );
  });

  it("retries PENDING_ERP order, refreshes dealership erpCustomerId, and reuses DEAD_LETTER outbox without duplicates", async () => {
    vi.spyOn(IdempotencyService, "beginRequest").mockResolvedValue({ isCached: false });
    vi.spyOn(IdempotencyService, "completeRequest").mockResolvedValue(undefined);
    vi.spyOn(OutboxService, "markSucceeded").mockResolvedValue(null);
    vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

    vi.spyOn(Dealership, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        dealershipId: "dlr-1",
        code: "DHK-01",
        erpDealershipCode: "6b163374778c7e2184321713",
      }),
    } as any);

    const existingOrderDoc: any = {
      _id: "ord-dlq-1",
      orderNumber: "ORD-20261212-DLQ1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      dealershipCode: "DHK-01",
      erpCustomerId: "DHK-01",
      salesRepId: "usr-sr-1",
      salesRepName: "Tanvir SR",
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-dlq-retry",
      source: "WEB_PORTAL",
      items: [{ sku: "SKU-OIL-5L", quantity: 2, unitPrice: 850, lineTotal: 1700 }],
      totalQuantity: 2,
      subtotal: 1700,
      totalDiscount: 0,
      grandTotal: 1700,
      currency: "BDT",
      status: "PENDING_ERP",
      erpSyncStatus: "FAILED",
      timeline: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Order, "findOne").mockResolvedValue(existingOrderDoc);

    const existingDeadLetterOutbox = {
      _id: "outbox-dlq-1",
      eventId: "EVT-DLQ-1",
      idempotencyKey: "field-sales:biz-1:dlr-1:uuid-dlq-retry",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      status: "DEAD_LETTER",
      correlationId: "corr-dlq-1",
    };
    vi.spyOn(IntegrationOutbox, "findOne").mockResolvedValue(existingDeadLetterOutbox as any);
    const outboxResetSpy = vi.spyOn(IntegrationOutbox, "findOneAndUpdate").mockResolvedValue({
      ...existingDeadLetterOutbox,
      status: "PENDING",
    } as any);
    const outboxCreateSpy = vi.spyOn(IntegrationOutbox, "create");

    const res = await OrderService.retryOrderSubmission(srAuth, "ORD-20261212-DLQ1");

    expect(outboxCreateSpy).not.toHaveBeenCalled();
    expect(outboxResetSpy).toHaveBeenCalled();
    expect(existingOrderDoc.erpCustomerId).toBe("6b163374778c7e2184321713");
    expect(res.status).toBe("ERP_ACCEPTED");
    expect(OutboxService.markSucceeded).toHaveBeenCalledWith("EVT-DLQ-1", expect.any(Object));
  });
});
