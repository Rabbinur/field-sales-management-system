import { describe, it, expect } from "vitest";
import {
  compareCustomOrderState,
  compareOutboxEventState,
  compareProductSyncState,
  compareRegularOrderState,
} from "@/lib/reconciliation/comparator";

describe("Phase 10: Reconciliation Comparator & Classification Suite", () => {
  describe("Regular Order Comparison", () => {
    it("marks PENDING_ERP + ERP ACCEPTED as auto-resolvable STATUS_MISMATCH", () => {
      const res = compareRegularOrderState(
        {
          orderNumber: "ORD-1",
          status: "PENDING_ERP",
          erpSyncStatus: "TIMEOUT_UNKNOWN",
          erpOrderId: "ERP-ORD-1",
          grandTotal: 1700,
          currency: "BDT",
        } as any,
        {
          externalOrderId: "ERP-ORD-1",
          status: "ACCEPTED",
          totalAmount: 1700,
        } as any,
        { externalOrderId: "ERP-ORD-1", status: "PROCESSING" } as any
      );
      expect(res.hasDiscrepancy).toBe(true);
      expect(res.discrepancyType).toBe("STATUS_MISMATCH");
      expect(res.autoResolvable).toBe(true);
      expect(res.resolutionRule).toBe("AUTO_SYNC_LOCAL_STATUS");
    });

    it("requires manual review for UNCERTAIN_SUBMISSION when erpOrderId is missing", () => {
      const res = compareRegularOrderState(
        {
          orderNumber: "ORD-2",
          status: "PENDING_ERP",
          erpSyncStatus: "TIMEOUT_UNKNOWN",
          erpOrderId: null,
          grandTotal: 1700,
          currency: "BDT",
        } as any,
        null,
        null
      );
      expect(res.hasDiscrepancy).toBe(true);
      expect(res.discrepancyType).toBe("UNCERTAIN_SUBMISSION");
      expect(res.autoResolvable).toBe(false);
      expect(res.requiresManualReview).toBe(true);
    });

    it("flags CRITICAL manual review on financial grandTotal mismatch", () => {
      const res = compareRegularOrderState(
        {
          orderNumber: "ORD-3",
          status: "ERP_ACCEPTED",
          erpSyncStatus: "ACCEPTED",
          erpOrderId: "ERP-ORD-3",
          grandTotal: 1700,
          currency: "BDT",
        } as any,
        {
          externalOrderId: "ERP-ORD-3",
          status: "ACCEPTED",
          totalAmount: 2500,
        } as any,
        null
      );
      expect(res.hasDiscrepancy).toBe(true);
      expect(res.discrepancyType).toBe("LOCAL_DATA_MISMATCH");
      expect(res.severity).toBe("CRITICAL");
      expect(res.autoResolvable).toBe(false);
      expect(res.requiresManualReview).toBe(true);
    });
  });

  describe("Outbox, CustomOrder & ProductSync Comparison", () => {
    it("detects expired outbox lease and auto-resets it", () => {
      const past = new Date(Date.now() - 60_000);
      const res = compareOutboxEventState(
        {
          eventId: "EVT-1",
          eventType: "ORDER_SUBMISSION",
          status: "PROCESSING",
          retryCount: 1,
          leasedUntil: past,
          idempotencyKey: "k1",
        } as any,
        null
      );
      expect(res.hasDiscrepancy).toBe(true);
      expect(res.discrepancyType).toBe("OUTBOX_LEASE_EXPIRED");
      expect(res.autoResolvable).toBe(true);
      expect(res.resolutionRule).toBe("AUTO_RESET_EXPIRED_LEASE");
    });

    it("marks outbox event SUCCEEDED when linked order is already ERP_ACCEPTED", () => {
      const res = compareOutboxEventState(
        {
          eventId: "EVT-2",
          eventType: "ORDER_SUBMISSION",
          status: "FAILED",
          retryCount: 2,
          leasedUntil: null,
          idempotencyKey: "k2",
        } as any,
        { orderNumber: "ORD-1", status: "ERP_ACCEPTED", erpOrderId: "ERP-1" } as any
      );
      expect(res.hasDiscrepancy).toBe(true);
      expect(res.discrepancyType).toBe("OUTBOX_STALE");
      expect(res.autoResolvable).toBe(true);
      expect(res.resolutionRule).toBe("AUTO_MARK_OUTBOX_SUCCEEDED");
    });

    it("detects unsupported custom order capability and stale product sync", () => {
      const coRes = compareCustomOrderState(
        {
          customOrderNumber: "CUS-1",
          status: "PENDING_ERP",
          validationCertainty: "ERP_VALIDATION_PENDING",
          erpSyncStatus: "DEGRADED_PENDING",
          degradedModeCaptured: true,
        } as any,
        false
      );
      expect(coRes.discrepancyType).toBe("PROVIDER_CAPABILITY_UNSUPPORTED");

      const prodRes = compareProductSyncState(
        { syncId: "SYNC-1", status: "FAILED", completedAt: new Date(), errorMessage: "Timeout" } as any,
        10
      );
      expect(prodRes.discrepancyType).toBe("PRODUCT_SYNC_STALE");
    });
  });
});
