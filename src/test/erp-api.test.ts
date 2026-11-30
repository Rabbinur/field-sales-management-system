import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { GET as getConfig, PUT as updateConfig } from "@/app/api/integrations/erp/route";
import { GET as getProducts } from "@/app/api/integrations/erp/products/route";
import { GET as getPrices } from "@/app/api/integrations/erp/prices/route";
import { POST as submitOrder } from "@/app/api/integrations/erp/orders/route";
import { ERPService } from "@/lib/erp/erp-service";

const motherAdminAuth: AuthContext = {
  user: { id: "usr-mother-01", name: "Mother Admin", email: "mother@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-mother-01",
    businessId: "mother-company-corp",
    allowedDealershipIds: ["dlr-1", "dlr-2"],
    permissions: ["dealerships:create", "integrations:manage"],
    role: "MOTHER_COMPANY_ADMIN",
  },
  role: "MOTHER_COMPANY_ADMIN",
  sessionId: "sess-tok-mother",
};

const dealershipAdminAuth: AuthContext = {
  user: { id: "usr-dlr-01", name: "Dealership Admin", email: "dlr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-dlr-01",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:manage"],
    role: "DEALERSHIP_ADMIN",
  },
  role: "DEALERSHIP_ADMIN",
  sessionId: "sess-tok-dlr",
};

const srAuth: AuthContext = {
  user: { id: "usr-sr-01", name: "Tanvir SR", email: "sr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-01",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["visits:log"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-tok-sr",
};

describe("Phase 5: ERP Integration API Route Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("GET /api/integrations/erp (Config Retrieval)", () => {
    it("returns 401 when unauthenticated", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/integrations/erp");
      const res = await getConfig(req);
      expect(res.status).toBe(401);
    });

    it("returns 403 when SALES_REPRESENTATIVE attempts to view config", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      const req = new NextRequest("http://localhost:3000/api/integrations/erp");
      const res = await getConfig(req);
      expect(res.status).toBe(403);
    });

    it("returns 200 with config DTO for MOTHER_COMPANY_ADMIN", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
      vi.spyOn(ERPService, "getConfig").mockResolvedValue({
        businessId: "mother-company-corp",
        providerType: "MOCK",
        baseUrl: "https://mock-erp.internal",
        syncIntervalMinutes: 60,
        syncProductsEnabled: true,
        syncCustomersEnabled: true,
        syncPricesEnabled: true,
        syncStockEnabled: true,
        realtimeOrdersEnabled: true,
        isMock: true,
        lastSyncAt: null,
        lastHealthCheckAt: null,
        circuitBreakerState: "CLOSED",
        hasCredentials: false,
      });

      const req = new NextRequest("http://localhost:3000/api/integrations/erp");
      const res = await getConfig(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.providerType).toBe("MOCK");
    });
  });

  describe("PUT /api/integrations/erp (Config Update & RBAC)", () => {
    it("returns 403 when DEALERSHIP_ADMIN attempts to modify integration credentials", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(dealershipAdminAuth);
      const req = new NextRequest("http://localhost:3000/api/integrations/erp", {
        method: "PUT",
        headers: {
          "Origin": "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ baseUrl: "https://malicious.org" }),
      });
      const res = await updateConfig(req);
      expect(res.status).toBe(403);
    });

    it("rejects mutating request without valid CSRF origin", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
      const req = new NextRequest("http://localhost:3000/api/integrations/erp", {
        method: "PUT",
        headers: {
          "Origin": "http://evil-attacker.com",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ syncIntervalMinutes: 30 }),
      });
      const res = await updateConfig(req);
      expect(res.status).toBe(403);
    });
  });

  describe("GET /api/integrations/erp/products & prices & stock", () => {
    it("allows SALES_REPRESENTATIVE to query products", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      vi.spyOn(ERPService, "listProducts").mockResolvedValue({
        items: [{ sku: "SKU-OIL-5L", name: "Mustard Oil", category: "Edible Oil", basePrice: 850, currency: "BDT", unit: "PCS", isActive: true, isMock: true, externalId: "ERP-PROD-001", updatedAt: new Date().toISOString() }],
        nextCursor: null,
        hasMore: false,
        total: 1,
      });

      const req = new NextRequest("http://localhost:3000/api/integrations/erp/products?search=Oil");
      const res = await getProducts(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.items).toHaveLength(1);
    });

    it("requires sku query parameter for prices endpoint", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      const req = new NextRequest("http://localhost:3000/api/integrations/erp/prices");
      const res = await getPrices(req);
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/integrations/erp/orders", () => {
    it("validates idempotency key format and submits order", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
      vi.spyOn(ERPService, "submitOrder").mockResolvedValue({
        externalOrderId: "ERP-ORD-MOCK-ABC12345",
        idempotencyKey: "field-sales:mother-company-corp:dlr-1:order-uuid-99",
        status: "ACCEPTED",
        message: "Order successfully booked in Mother Company Mock ERP ledger.",
        acceptedAt: new Date().toISOString(),
        isMock: true,
      });

      const validOrder = {
        idempotencyKey: "field-sales:mother-company-corp:dlr-1:order-uuid-99",
        externalCustomerId: "CUST-DHK-001",
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", quantity: 5, unitPrice: 850 }],
        totalAmount: 4250,
        currency: "BDT",
      };

      const req = new NextRequest("http://localhost:3000/api/integrations/erp/orders", {
        method: "POST",
        headers: {
          "Origin": "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(validOrder),
      });

      const res = await submitOrder(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.order.status).toBe("ACCEPTED");
    });
  });
});
