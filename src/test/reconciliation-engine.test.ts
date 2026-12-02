import { describe, it, expect, vi, beforeEach } from "vitest";
import { acquireTenantRunLock } from "@/lib/reconciliation/lock-service";
import { executeSafeAutoResolution, executeManualResolution } from "@/lib/reconciliation/resolver";
import { ReconciliationEngine } from "@/lib/reconciliation/reconciliation-engine";
import { Reconciliation } from "@/models/reconciliation";
import { ReconciliationRun } from "@/models/reconciliation-run";
import { Order } from "@/models/order";
import { IntegrationOutbox } from "@/models/integration-outbox";
import { CustomOrder } from "@/models/custom-order";
import { PreOrder } from "@/models/pre-order";
import { CatalogSync } from "@/models/catalog-sync";
import { Product } from "@/models/product";
import { ERPService } from "@/lib/erp/erp-service";
import { MockERPProvider } from "@/lib/erp/providers/mock-erp-provider";
import { AuthContext } from "@/types/auth";

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

const adminAuth: AuthContext = {
  user: { id: "usr-admin-1", name: "Mother Admin", email: "admin@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-admin-1",
    businessId: "biz-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:manage"],
    role: "MOTHER_COMPANY_ADMIN",
  },
  role: "MOTHER_COMPANY_ADMIN",
  sessionId: "sess-1",
};

describe("Phase 10: Reconciliation Engine, Locking & Resolution Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects overlapping reconciliation runs for the same tenant (concurrency lock)", async () => {
    vi.spyOn(ReconciliationRun, "findOne").mockResolvedValue({
      runId: "RUN-ACTIVE-1",
      status: "RUNNING",
      leaseUntil: new Date(Date.now() + 60_000),
    } as any);

    await expect(
      acquireTenantRunLock({
        businessId: "biz-1",
        triggerType: "MANUAL",
        triggeredBy: "usr-1",
        workerId: "w-2",
      })
    ).rejects.toThrow("already in progress");
  });

  it("executes safe auto-resolution for PENDING_ERP order confirmed in ERP", async () => {
    const mockOrder: any = {
      _id: "ord-1",
      businessId: "biz-1",
      status: "PENDING_ERP",
      erpSyncStatus: "TIMEOUT_UNKNOWN",
      timeline: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Order, "findOne").mockResolvedValue(mockOrder);

    const mockRecDoc: any = {
      _id: "rec-1",
      businessId: "biz-1",
      sourceRecordId: "ord-1",
      resolutionHistory: [],
      statusHistory: [],
      save: vi.fn().mockResolvedValue(true),
    };

    const resolved = await executeSafeAutoResolution(
      mockRecDoc,
      {
        hasDiscrepancy: true,
        discrepancyType: "STATUS_MISMATCH",
        autoResolvable: true,
        resolutionRule: "AUTO_SYNC_LOCAL_STATUS",
        requiresManualReview: false,
        differenceSummary: "Mismatch",
        suggestedAction: "Sync",
        evidenceSource: "ERP OrderProvider",
        localSnapshot: {},
        erpSnapshot: { externalOrderId: "ERP-ORD-1" },
      },
      "RUN-1"
    );

    expect(resolved).toBe(true);
    expect(mockOrder.status).toBe("ERP_ACCEPTED");
    expect(mockRecDoc.reconciliationStatus).toBe("AUTO_RESOLVED");
    expect(mockRecDoc.resolutionHistory).toHaveLength(1);
  });

  it("executes manual resolution under atomic discrepancy lock", async () => {
    const mockLocked: any = {
      _id: "rec-2",
      businessId: "biz-1",
      reconciliationStatus: "MANUAL_REVIEW_REQUIRED",
      resolutionHistory: [],
      statusHistory: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Reconciliation, "findOneAndUpdate").mockResolvedValue(mockLocked);
    const unlockSpy = vi.spyOn(Reconciliation, "updateOne").mockResolvedValue({} as any);

    const result = await executeManualResolution(adminAuth, "rec-2", "biz-1", {
      resolutionType: "MANUAL_MARK_RESOLVED",
      notes: "Verified with ERP finance team",
    });

    expect(result.reconciliationStatus).toBe("MANUALLY_RESOLVED");
    expect(result.resolvedBy).toBe("usr-admin-1");
    expect(unlockSpy).toHaveBeenCalled();
  });

  it("runs end-to-end discovery across orders/outbox/customOrders/catalog without touching PreOrders", async () => {
    vi.spyOn(ReconciliationRun, "findOne").mockResolvedValue(null);
    const mockRunDoc: any = {
      _id: "run-id-1",
      runId: "RUN-TEST-1",
      businessId: "biz-1",
      triggerType: "MANUAL",
      triggeredBy: "usr-admin-1",
      status: "RUNNING",
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(ReconciliationRun, "create").mockResolvedValue(mockRunDoc);
    vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

    vi.spyOn(Order, "find").mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as any);
    vi.spyOn(IntegrationOutbox, "find").mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as any);
    vi.spyOn(CustomOrder, "find").mockReturnValue({
      limit: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    } as any);
    vi.spyOn(CatalogSync, "findOne").mockReturnValue({
      sort: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: "sync-1",
          syncId: "SYNC-1",
          status: "COMPLETED",
          completedAt: new Date(),
        }),
      }),
    } as any);
    vi.spyOn(Product, "countDocuments").mockResolvedValue(15 as any);
    const preOrderSpy = vi.spyOn(PreOrder, "find");

    const runResult = await ReconciliationEngine.runReconciliation({
      businessId: "biz-1",
      triggerType: "MANUAL",
      triggeredBy: "usr-admin-1",
    });

    expect(runResult.status).toBe("COMPLETED");
    expect(runResult.recordsChecked).toBe(1);
    expect(runResult.matchedCount).toBe(1);
    expect(preOrderSpy).not.toHaveBeenCalled();
  });
});
