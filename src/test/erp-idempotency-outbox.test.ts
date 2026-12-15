import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  IdempotencyService,
  validateIdempotencyKey,
  computeCanonicalPayloadHash,
} from "@/lib/erp/idempotency-service";
import { OutboxService } from "@/lib/erp/outbox-service";
import { IdempotencyRecord } from "@/models/idempotency-record";
import { IntegrationOutbox } from "@/models/integration-outbox";
import { ERPIntegrationError } from "@/types/erp/errors";

// Mock database connection
vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

describe("Phase 5: Idempotency & Durable Outbox Engine", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Idempotency Key Validation & Canonical Hashing", () => {
    it("accepts strictly formatted keys: field-sales:{businessId}:{dealershipId}:{orderUUID}", () => {
      const validKey = "field-sales:mother-corp:dlr-01:ord-uuid-999";
      const parsed = validateIdempotencyKey(validKey, "mother-corp", "dlr-01");
      expect(parsed.businessId).toBe("mother-corp");
      expect(parsed.dealershipId).toBe("dlr-01");
      expect(parsed.orderUuid).toBe("ord-uuid-999");
    });

    it("rejects malformed or mismatched tenant keys", () => {
      // Missing parts
      expect(() => validateIdempotencyKey("field-sales:only-two-parts", "b1", "d1")).toThrow(ERPIntegrationError);
      // Arbitrary string
      expect(() => validateIdempotencyKey("random-uuid-12345", "b1", "d1")).toThrow(ERPIntegrationError);
      // Mismatched businessId
      expect(() =>
        validateIdempotencyKey("field-sales:other-corp:dlr-01:uuid", "mother-corp", "dlr-01")
      ).toThrow(ERPIntegrationError);
    });

    it("computes deterministic SHA-256 payload hash regardless of key order", () => {
      const payloadA = { sku: "SKU-OIL", quantity: 5, price: 850 };
      const payloadB = { price: 850, quantity: 5, sku: "SKU-OIL" };

      const hashA = computeCanonicalPayloadHash(payloadA);
      const hashB = computeCanonicalPayloadHash(payloadB);

      expect(hashA).toBe(hashB);
      expect(hashA).toHaveLength(64);
    });
  });

  describe("Idempotency Service State Enforcement", () => {
    it("returns cached response on duplicate completed requests", async () => {
      const key = "field-sales:b1:d1:order-123";
      const payload = { items: [{ sku: "SKU-1", qty: 2 }] };
      const cachedResponse = { externalOrderId: "ERP-ORD-MOCK-ABC", status: "ACCEPTED" };

      vi.spyOn(IdempotencyRecord, "findOne").mockResolvedValue({
        key,
        requestHash: computeCanonicalPayloadHash(payload),
        status: "COMPLETED",
        response: cachedResponse,
      } as any);

      const result = await IdempotencyService.beginRequest({
        key,
        businessId: "b1",
        dealershipId: "d1",
        payload,
      });

      expect(result.isCached).toBe(true);
      expect(result.cachedResponse).toEqual(cachedResponse);
    });

    it("rejects duplicate key with payload mismatch with 409 Conflict", async () => {
      const key = "field-sales:b1:d1:order-123";
      const originalPayload = { items: [{ sku: "SKU-1", qty: 2 }] };
      const alteredPayload = { items: [{ sku: "SKU-1", qty: 99 }] };

      vi.spyOn(IdempotencyRecord, "findOne").mockResolvedValue({
        key,
        requestHash: computeCanonicalPayloadHash(originalPayload),
        status: "COMPLETED",
      } as any);

      await expect(
        IdempotencyService.beginRequest({
          key,
          businessId: "b1",
          dealershipId: "d1",
          payload: alteredPayload,
        })
      ).rejects.toThrow(/mismatched request payload/);
    });

    it("rejects concurrent request in flight with 409 Conflict", async () => {
      const key = "field-sales:b1:d1:order-in-flight";
      const payload = { items: [{ sku: "SKU-1", qty: 2 }] };

      vi.spyOn(IdempotencyRecord, "findOne").mockResolvedValue({
        key,
        requestHash: computeCanonicalPayloadHash(payload),
        status: "IN_PROGRESS",
      } as any);

      await expect(
        IdempotencyService.beginRequest({
          key,
          businessId: "b1",
          dealershipId: "d1",
          payload,
        })
      ).rejects.toThrow(/already in progress/);
    });
    it("rejects concurrent retry race on FAILED idempotency record with 409 Conflict", async () => {
      const key = "field-sales:b1:d1:order-failed-race";
      const payload = { items: [{ sku: "SKU-1", qty: 2 }] };

      vi.spyOn(IdempotencyRecord, "findOne").mockResolvedValue({
        _id: "idem-failed-1",
        key,
        requestHash: computeCanonicalPayloadHash(payload),
        status: "FAILED",
      } as any);
      vi.spyOn(IdempotencyRecord, "findOneAndUpdate").mockResolvedValue(null);

      await expect(
        IdempotencyService.beginRequest({
          key,
          businessId: "b1",
          dealershipId: "d1",
          payload,
        })
      ).rejects.toThrow(/already in progress/);
    });
  });

  describe("Outbox Service Lifecycle & Atomic Lease Locking", () => {
    it("enqueues new events with PENDING status", async () => {
      const mockCreated = {
        eventId: "EVT-MOCK-1",
        status: "PENDING",
        retryCount: 0,
      };
      vi.spyOn(IntegrationOutbox, "findOne").mockResolvedValue(null);
      vi.spyOn(IntegrationOutbox, "create").mockResolvedValue(mockCreated as any);

      const evt = await OutboxService.enqueueEvent({
        idempotencyKey: "field-sales:b1:d1:ord-1",
        businessId: "b1",
        dealershipId: "d1",
        eventType: "ORDER_SUBMISSION",
        payload: { test: true },
      });

      expect(evt.status).toBe("PENDING");
      expect(IntegrationOutbox.create).toHaveBeenCalled();
    });

    it("returns SUCCEEDED outbox event idempotently without creating duplicate", async () => {
      const existingSucceeded = {
        _id: "outbox-ok-1",
        eventId: "EVT-OK-1",
        idempotencyKey: "field-sales:b1:d1:ord-ok",
        businessId: "b1",
        status: "SUCCEEDED",
      };
      vi.spyOn(IntegrationOutbox, "findOne").mockResolvedValue(existingSucceeded as any);
      const createSpy = vi.spyOn(IntegrationOutbox, "create");

      const evt = await OutboxService.enqueueEvent({
        idempotencyKey: "field-sales:b1:d1:ord-ok",
        businessId: "b1",
        dealershipId: "d1",
        eventType: "ORDER_SUBMISSION",
        payload: { test: true },
      });

      expect(evt.eventId).toBe("EVT-OK-1");
      expect(createSpy).not.toHaveBeenCalled();
    });

    it("atomically claims pending events with lease expiration", async () => {
      const claimedDoc = {
        eventId: "EVT-1",
        status: "PROCESSING",
        leaseWorkerId: "worker-A",
      };
      vi.spyOn(IntegrationOutbox, "findOneAndUpdate")
        .mockResolvedValueOnce(claimedDoc as any)
        .mockResolvedValueOnce(null);

      const claimed = await OutboxService.claimEvents({
        workerId: "worker-A",
        batchSize: 5,
        businessId: "b1",
      });

      expect(claimed).toHaveLength(1);
      expect(claimed[0].leaseWorkerId).toBe("worker-A");
    });

    it("transitions event to DEAD_LETTER when maxRetries threshold is breached", async () => {
      vi.spyOn(IntegrationOutbox, "findOne").mockResolvedValue({
        eventId: "EVT-FAIL-MAX",
        retryCount: 4,
        maxRetries: 5,
      } as any);

      const updatedDoc = {
        eventId: "EVT-FAIL-MAX",
        status: "DEAD_LETTER",
        retryCount: 5,
      };
      const updateSpy = vi.spyOn(IntegrationOutbox, "findOneAndUpdate").mockResolvedValue(updatedDoc as any);

      const res = await OutboxService.markFailed(
        "EVT-FAIL-MAX",
        new ERPIntegrationError({
          message: "Repeated timeout",
          category: "TIMEOUT",
          statusCode: 504,
          isTransient: true,
        })
      );

      expect(res?.status).toBe("DEAD_LETTER");
      expect(updateSpy).toHaveBeenCalledWith(
        { eventId: "EVT-FAIL-MAX" },
        expect.objectContaining({
          $set: expect.objectContaining({
            status: "DEAD_LETTER",
            retryCount: 5,
          }),
        }),
        { new: true }
      );
    });
  });
});
