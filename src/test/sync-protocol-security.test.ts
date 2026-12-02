import { describe, expect, it, vi, beforeEach } from "vitest";
import type { AuthContext } from "@/types/auth";

const mockFindOneIdem = vi.fn();
const mockFindOneAndUpdateIdem = vi.fn();

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/models/idempotency-record", () => ({
  IdempotencyRecord: {
    findOne: (...args: unknown[]) => ({ lean: () => mockFindOneIdem(...args) }),
    findOneAndUpdate: (...args: unknown[]) => mockFindOneAndUpdateIdem(...args),
  },
}));

vi.mock("@/lib/orders/validation-service", () => ({
  OrderValidationService: {
    validateOrder: vi.fn().mockResolvedValue({
      validation: {
        valid: true,
        subtotal: 250,
        items: [{ sku: "SKU-1", isValid: true }],
        stockShortages: [],
        errors: [],
      },
    }),
  },
}));

vi.mock("@/lib/orders/order-service", () => ({
  OrderService: {
    createAndSubmitOrder: vi.fn().mockResolvedValue({
      order: { orderId: "ord-1", orderNumber: "ORD-001" },
      isIdempotentReplay: false,
    }),
  },
}));

vi.mock("@/lib/field-operations/visit-execution", () => ({
  VisitExecutionService: {
    checkIn: vi.fn().mockImplementation(async () => {
      const { ConflictError } = await import("@/lib/auth/errors");
      throw new ConflictError("Visit is already checked in and in progress.");
    }),
  },
}));

import { SyncPushService } from "@/lib/sync/sync-push-service";

const srAuth: AuthContext = {
  user: {
    id: "sr-user-1",
    name: "SR Test",
    email: "sr@test.com",
    status: "ACTIVE",
  },
  role: "SALES_REPRESENTATIVE",
  membership: {
    id: "mem-1",
    role: "SALES_REPRESENTATIVE",
    businessId: "biz-authoritative",
    dealershipId: "dlr-authoritative",
    allowedDealershipIds: ["dlr-authoritative"],
    permissions: [],
  },
  sessionId: "sess-1",
};

describe("Server Sync Push Protocol & Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindOneIdem.mockResolvedValue(null);
    mockFindOneAndUpdateIdem.mockResolvedValue({});
  });

  it("returns ALREADY_PROCESSED when operationId was previously completed", async () => {
    mockFindOneIdem.mockResolvedValueOnce({
      status: "COMPLETED",
      responseSnapshot: { visitId: "v-100" },
    });

    const res = await SyncPushService.processBatch(srAuth, [
      {
        operationId: "op-duplicate-1234",
        entityType: "VISIT",
        entityId: "v-100",
        operationType: "CHECK_IN",
        idempotencyKey: "field-sales:biz-authoritative:dlr-authoritative:op-duplicate-1234",
        payloadVersion: 1,
        clientTimestamp: "2026-12-02T10:00:00.000Z",
        payload: { visitId: "v-100" },
      },
    ]);

    expect(res.results[0].outcome).toBe("ALREADY_PROCESSED");
  });

  it("detects ORDER_PRICE_CHANGED conflict when authoritative subtotal differs", async () => {
    const res = await SyncPushService.processBatch(srAuth, [
      {
        operationId: "op-order-price-1234",
        entityType: "ORDER",
        entityId: "ord-uuid-1",
        operationType: "CAPTURE_REGULAR_ORDER",
        idempotencyKey: "field-sales:biz-authoritative:dlr-authoritative:ord-uuid-1",
        payloadVersion: 1,
        clientTimestamp: "2026-12-02T10:00:00.000Z",
        payload: {
          items: [{ sku: "SKU-1", quantity: 2 }],
          expectedSubtotal: 200,
          confirmPriceChange: false,
        },
      },
    ]);

    expect(res.results[0].outcome).toBe("CONFLICT");
    expect(res.results[0].conflictType).toBe("ORDER_PRICE_CHANGED");
  });

  it("detects DUPLICATE_CHECK_IN conflict from VisitExecutionService", async () => {
    const res = await SyncPushService.processBatch(srAuth, [
      {
        operationId: "op-checkin-dup-1234",
        entityType: "VISIT",
        entityId: "visit-1",
        operationType: "CHECK_IN",
        idempotencyKey: "field-sales:biz-authoritative:dlr-authoritative:op-checkin-dup-1234",
        payloadVersion: 1,
        clientTimestamp: "2026-12-02T10:00:00.000Z",
        payload: { visitId: "visit-1" },
      },
    ]);

    expect(res.results[0].outcome).toBe("CONFLICT");
    expect(res.results[0].conflictType).toBe("DUPLICATE_CHECK_IN");
  });
});
