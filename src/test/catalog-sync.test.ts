import { describe, it, expect, vi, beforeEach } from "vitest";
import { CatalogSyncService } from "@/lib/catalog/sync-service";
import { Product } from "@/models/product";
import { CatalogSync } from "@/models/catalog-sync";
import { ERPService } from "@/lib/erp/erp-service";
import { ERPIntegrationError } from "@/types/erp/errors";
import { MockERPProvider } from "@/lib/erp/providers/mock-erp-provider";

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

describe("Phase 6: CatalogSyncService Unit & Concurrency Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("syncProducts Concurrency & Lock Handling", () => {
    it("rejects concurrent sync when an active sync is already in progress", async () => {
      vi.spyOn(CatalogSync, "findOne").mockResolvedValue({
        _id: "sync-1",
        businessId: "biz-test",
        status: "IN_PROGRESS",
        startedAt: new Date(),
      } as any);

      await expect(
        CatalogSyncService.syncProducts({ businessId: "biz-test", triggeredBy: "admin" })
      ).rejects.toThrow("Catalog synchronization is already in progress for this organization.");
    });

    it("proceeds with sync if previous sync is completed or timed out", async () => {
      vi.spyOn(CatalogSync, "findOne").mockResolvedValue(null);
      const mockSyncDoc = {
        _id: "sync-doc-1",
        businessId: "biz-test",
        syncId: "SYNC-123",
        status: "IN_PROGRESS",
        providerType: "MOCK",
        productsFetched: 0,
        productsUpserted: 0,
        errorsCount: 0,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(CatalogSync, "create").mockResolvedValue(mockSyncDoc as any);

      const mockProvider = new MockERPProvider({ latencyMs: 0 });
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(mockProvider);
      vi.spyOn(Product, "bulkWrite").mockResolvedValue({
        upsertedCount: 5,
        modifiedCount: 0,
        matchedCount: 0,
      } as any);

      const result = await CatalogSyncService.syncProducts({
        businessId: "biz-test",
        triggeredBy: "admin",
      });

      expect(result.status).toBe("COMPLETED");
      expect(result.productsFetched).toBeGreaterThan(0);
      expect(Product.bulkWrite).toHaveBeenCalled();
      expect(mockSyncDoc.save).toHaveBeenCalled();
    });
  });

  describe("Non-destructive Error Handling", () => {
    it("marks sync as FAILED without deleting products when ERP provider throws error", async () => {
      vi.spyOn(CatalogSync, "findOne").mockResolvedValue(null);
      const mockSyncDoc = {
        _id: "sync-doc-2",
        businessId: "biz-fail",
        syncId: "SYNC-FAIL",
        status: "IN_PROGRESS",
        productsFetched: 0,
        productsUpserted: 0,
        errorsCount: 0,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(CatalogSync, "create").mockResolvedValue(mockSyncDoc as any);

      const mockProvider = {
        providerType: "MOCK",
        listProducts: vi.fn().mockRejectedValue(new Error("Network gateway timeout")),
      };
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(mockProvider as any);
      const productDeleteSpy = vi.spyOn(Product, "deleteMany");

      await expect(
        CatalogSyncService.syncProducts({ businessId: "biz-fail", triggeredBy: "admin" })
      ).rejects.toThrow("Network gateway timeout");

      expect(mockSyncDoc.status).toBe("FAILED");
      expect(mockSyncDoc.errorsCount).toBe(1);
      // Ensure existing catalog is NEVER dropped or wiped on sync failure
      expect(productDeleteSpy).not.toHaveBeenCalled();
    });
  });

  describe("getSyncStatus", () => {
    it("returns IDLE status and zero counts when no sync has ever run", async () => {
      vi.spyOn(CatalogSync, "findOne").mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      } as any);
      vi.spyOn(Product, "countDocuments").mockResolvedValue(0 as any);
      vi.spyOn(Product, "distinct").mockResolvedValue([] as any);

      const status = await CatalogSyncService.getSyncStatus("biz-fresh");
      expect(status.status).toBe("IDLE");
      expect(status.totalProductsInCatalog).toBe(0);
      expect(status.totalCategoriesCount).toBe(0);
      expect(status.providerType).toBe("MOTHER_ERP");
      expect(status.isMock).toBe(false);
    });

    it("returns correct aggregated metrics when sync record exists", async () => {
      vi.spyOn(CatalogSync, "findOne").mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            status: "COMPLETED",
            providerType: "MOCK",
            completedAt: new Date("2026-03-01T12:00:00Z"),
            productsFetched: 15,
            productsUpserted: 15,
            errorsCount: 0,
          }),
        }),
      } as any);
      vi.spyOn(Product, "countDocuments").mockResolvedValue(15 as any);
      vi.spyOn(Product, "distinct").mockResolvedValue(["Beverages", "Cooking Oil", "Dairy"] as any);

      const status = await CatalogSyncService.getSyncStatus("biz-existing");
      expect(status.status).toBe("COMPLETED");
      expect(status.totalProductsInCatalog).toBe(15);
      expect(status.totalCategoriesCount).toBe(3);
      expect(status.lastSyncAt).toBe("2026-03-01T12:00:00.000Z");
    });
  });
});
