import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProductService } from "@/lib/catalog/product-service";
import { Product } from "@/models/product";
import { ERPService } from "@/lib/erp/erp-service";
import { CatalogSyncService } from "@/lib/catalog/sync-service";

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

describe("Phase 6: ProductService Unit Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("listProducts", () => {
    it("filters products by category and active status", async () => {
      vi.spyOn(Product, "countDocuments").mockResolvedValue(10 as any);

      const mockProducts = [
        {
          _id: "65f011111111111111111111",
          businessId: "biz-1",
          erpProductId: "ERP-001",
          sku: "SKU-BEV-001",
          name: "Apple Juice 250ml",
          description: "Fresh juice",
          category: "Beverages",
          unit: "BOTTLE",
          basePrice: 35,
          currency: "BDT",
          isActive: true,
          isMock: true,
          sourceProvider: "MOCK",
          lastSyncedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      const findSpy = vi.spyOn(Product, "find").mockReturnValue({
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue(mockProducts),
            }),
          }),
        }),
      } as any);

      vi.spyOn(ProductService, "listCategories").mockResolvedValue([
        { name: "Beverages", count: 1 },
      ]);
      vi.spyOn(CatalogSyncService, "getSyncStatus").mockResolvedValue({
        businessId: "biz-1",
        lastSyncAt: "2026-03-01T10:00:00Z",
        status: "COMPLETED",
        providerType: "MOCK",
        productsFetched: 1,
        productsUpserted: 1,
        errorsCount: 0,
        isMock: true,
        totalProductsInCatalog: 1,
        totalCategoriesCount: 1,
      });

      const result = await ProductService.listProducts("biz-1", {
        category: "Beverages",
        status: "ACTIVE",
        page: 1,
        limit: 20,
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].sku).toBe("SKU-BEV-001");
      expect(findSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          $and: expect.arrayContaining([
            { businessId: "biz-1" },
            { category: "Beverages" },
            { isActive: true },
          ]),
        })
      );
    });

    it("applies case-insensitive search regex across name and sku", async () => {
      vi.spyOn(Product, "countDocuments").mockResolvedValue(5 as any);
      const findSpy = vi.spyOn(Product, "find").mockReturnValue({
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      } as any);

      vi.spyOn(ProductService, "listCategories").mockResolvedValue([]);
      vi.spyOn(CatalogSyncService, "getSyncStatus").mockResolvedValue({
        businessId: "biz-1",
        lastSyncAt: null,
        status: "IDLE",
        providerType: "MOCK",
        productsFetched: 0,
        productsUpserted: 0,
        errorsCount: 0,
        isMock: true,
        totalProductsInCatalog: 0,
        totalCategoriesCount: 0,
      });

      await ProductService.listProducts("biz-1", {
        search: "juice",
        status: "ALL",
        page: 1,
        limit: 10,
      });

      expect(findSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          $and: expect.arrayContaining([
            { businessId: "biz-1" },
            expect.objectContaining({
              $or: expect.arrayContaining([
                expect.objectContaining({ name: expect.any(RegExp) }),
              ]),
            }),
          ]),
        })
      );
    });
  });

  describe("getProductByIdOrSku", () => {
    it("fetches product by SKU and enriches with live ERP stock", async () => {
      const mockDoc = {
        _id: "65f022222222222222222222",
        businessId: "biz-1",
        erpProductId: "ERP-002",
        sku: "SKU-OIL-1L",
        name: "Cooking Oil 1L",
        category: "Cooking Oil",
        unit: "BOTTLE",
        basePrice: 180,
        currency: "BDT",
        isActive: true,
        isMock: true,
        sourceProvider: "MOCK",
        lastSyncedAt: new Date(),
      };

      vi.spyOn(Product, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue(mockDoc),
      } as any);

      vi.spyOn(ERPService, "getStock").mockResolvedValue({
        sku: "SKU-OIL-1L",
        availableQuantity: 450,
        reservedQuantity: 50,
        inStock: true,
        isMock: true,
      });

      const product = await ProductService.getProductByIdOrSku("biz-1", "SKU-OIL-1L", {
        checkStock: true,
      });

      expect(product).not.toBeNull();
      expect(product?.sku).toBe("SKU-OIL-1L");
      expect(product?.stock?.available).toBe(450);
      expect(product?.stock?.inStock).toBe(true);
      expect(ERPService.getStock).toHaveBeenCalled();
    });

    it("survives gracefully if real-time stock lookup fails", async () => {
      const mockDoc = {
        _id: "65f033333333333333333333",
        businessId: "biz-1",
        erpProductId: "ERP-003",
        sku: "SKU-TEA-500G",
        name: "Black Tea 500g",
        category: "Tea",
        unit: "PACK",
        basePrice: 220,
        currency: "BDT",
        isActive: true,
        isMock: true,
        sourceProvider: "MOCK",
      };

      vi.spyOn(Product, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue(mockDoc),
      } as any);

      vi.spyOn(ERPService, "getStock").mockRejectedValue(new Error("Circuit breaker OPEN"));

      const product = await ProductService.getProductByIdOrSku("biz-1", "SKU-TEA-500G", {
        checkStock: true,
      });

      expect(product).not.toBeNull();
      expect(product?.sku).toBe("SKU-TEA-500G");
      expect(product?.stock).toBeUndefined(); // Product returned even if stock fails
    });
  });

  describe("listCategories", () => {
    it("aggregates categories with counts", async () => {
      vi.spyOn(Product, "aggregate").mockResolvedValue([
        { _id: "Beverages", count: 8 },
        { _id: "Cooking Oil", count: 4 },
      ] as any);

      const categories = await ProductService.listCategories("biz-1");
      expect(categories).toHaveLength(2);
      expect(categories[0]).toEqual({ name: "Beverages", count: 8 });
      expect(categories[1]).toEqual({ name: "Cooking Oil", count: 4 });
    });
  });
});
