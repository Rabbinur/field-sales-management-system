import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { GET as listProductsRoute } from "@/app/api/products/route";
import { GET as getProductByIdRoute } from "@/app/api/products/[id]/route";
import { GET as getCategoriesRoute } from "@/app/api/products/categories/route";
import { GET as getSyncStatusRoute, POST as triggerSyncRoute } from "@/app/api/products/sync/route";
import { ProductService } from "@/lib/catalog/product-service";
import { CatalogSyncService } from "@/lib/catalog/sync-service";

const adminAuth: AuthContext = {
  user: { id: "usr-admin-1", name: "Org Admin", email: "admin@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-admin-1",
    businessId: "biz-corp-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["integrations:manage"],
    role: "MOTHER_COMPANY_ADMIN",
  },
  role: "MOTHER_COMPANY_ADMIN",
  sessionId: "sess-1",
};

const srAuth: AuthContext = {
  user: { id: "usr-sr-1", name: "Field Rep", email: "rep@field.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-1",
    businessId: "biz-corp-1",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["visits:log"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-2",
};

describe("Phase 6: Products & Catalog API Route Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("GET /api/products", () => {
    it("returns 401 when request is unauthenticated", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/products");
      const res = await listProductsRoute(req);
      expect(res.status).toBe(401);
    });

    it("returns 400 when query parameters fail validation", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
      const req = new NextRequest("http://localhost:3000/api/products?page=-5");
      const res = await listProductsRoute(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.code).toBe("VALIDATION_ERROR");
    });

    it("returns 200 with catalog data for authorized role", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
      vi.spyOn(ProductService, "listProducts").mockResolvedValue({
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
        categories: [],
      });

      const req = new NextRequest("http://localhost:3000/api/products?category=Beverages&status=ACTIVE");
      const res = await listProductsRoute(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(ProductService.listProducts).toHaveBeenCalledWith(
        "biz-corp-1",
        expect.objectContaining({ category: "Beverages", status: "ACTIVE" }),
        expect.anything()
      );
    });
  });

  describe("GET /api/products/[id]", () => {
    it("returns 404 when product is not found", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      vi.spyOn(ProductService, "getProductByIdOrSku").mockResolvedValue(null);

      const req = new NextRequest("http://localhost:3000/api/products/NON-EXISTENT");
      const res = await getProductByIdRoute(req, {
        params: Promise.resolve({ id: "NON-EXISTENT" }),
      });

      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.code).toBe("NOT_FOUND");
    });

    it("returns 200 with enriched product details", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      vi.spyOn(ProductService, "getProductByIdOrSku").mockResolvedValue({
        id: "prod-1",
        businessId: "biz-corp-1",
        erpProductId: "ERP-1",
        sku: "SKU-TEST-1",
        name: "Test Product",
        category: "Test",
        unit: "PCS",
        basePrice: 100,
        currency: "BDT",
        isActive: true,
        isMock: true,
        sourceProvider: "MOCK",
        lastSyncedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const req = new NextRequest("http://localhost:3000/api/products/SKU-TEST-1");
      const res = await getProductByIdRoute(req, {
        params: Promise.resolve({ id: "SKU-TEST-1" }),
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.sku).toBe("SKU-TEST-1");
    });
  });

  describe("GET /api/products/categories", () => {
    it("returns 200 with aggregated categories", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      vi.spyOn(ProductService, "listCategories").mockResolvedValue([
        { name: "Snacks", count: 12 },
      ]);

      const req = new NextRequest("http://localhost:3000/api/products/categories");
      const res = await getCategoriesRoute(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data).toHaveLength(1);
    });
  });

  describe("POST /api/products/sync (Manual Trigger)", () => {
    it("rejects request with 403 when CSRF check fails", async () => {
      const req = new NextRequest("http://localhost:3000/api/products/sync", {
        method: "POST",
        headers: { origin: "http://malicious-site.com" },
      });
      const res = await triggerSyncRoute(req);
      expect(res.status).toBe(403);
    });

    it("rejects non-administrative roles (e.g. Sales Representative) with 403", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      const req = new NextRequest("http://localhost:3000/api/products/sync", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
      });
      const res = await triggerSyncRoute(req);
      expect(res.status).toBe(403);
    });

    it("triggers sync successfully for MOTHER_COMPANY_ADMIN", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
      vi.spyOn(CatalogSyncService, "syncProducts").mockResolvedValue({
        syncId: "SYNC-OK",
        status: "COMPLETED",
      } as any);

      const req = new NextRequest("http://localhost:3000/api/products/sync", {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
        body: JSON.stringify({}),
      });
      const res = await triggerSyncRoute(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(CatalogSyncService.syncProducts).toHaveBeenCalledWith(
        expect.objectContaining({ businessId: "biz-corp-1" })
      );
    });
  });
});
