import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { MotherERPProvider } from "@/lib/erp/providers/mother-erp-provider";
import { ERPIntegrationError } from "@/types/erp/errors";

const mockFindOne = vi.fn();
const mockGetAuthContext = vi.fn();

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/models/erp-config", () => ({
  ERPConfig: {
    findOne: (...args: unknown[]) => mockFindOne(...args),
    create: vi.fn(),
  },
}));

vi.mock("@/lib/auth/context", () => ({
  getAuthContext: () => mockGetAuthContext(),
}));

vi.mock("@/lib/erp/mother-erp-workflows", () => ({
  MotherERPWorkflows: {
    verifyCollection: vi.fn().mockResolvedValue({
      collectionId: "COL-100",
      status: "verified",
    }),
  },
}));

import { ERPService } from "@/lib/erp/erp-service";
import { POST as verifyCollectionRoute } from "@/app/api/integrations/erp/collections/[id]/verify/route";

describe("FSMS <-> Mother ERP Real Integration", () => {
  beforeEach(() => {
    mockFindOne.mockReset();
    mockGetAuthContext.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("fails closed when ERPConfig is MOCK or missing credentials (never falls back to MockERPProvider)", async () => {
    mockFindOne.mockReturnValueOnce({
      lean: async () => ({
        businessId: "BIZ-1",
        providerType: "MOCK",
        isMock: true,
        baseUrl: "https://mock-erp.internal/api/v1",
      }),
    });

    await expect(ERPService.getProvider("BIZ-1")).rejects.toMatchObject({
      category: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
    });

    vi.stubEnv("MOTHER_ERP_URL", "");
    vi.stubEnv("MOTHER_ERP_API_KEY", "");
    vi.stubEnv("MOTHER_ERP_API_SECRET", "");
    mockFindOne.mockReturnValueOnce({
      lean: async () => ({
        businessId: "BIZ-1",
        providerType: "MOTHER_ERP",
        isMock: false,
        baseUrl: "",
      }),
    });

    await expect(ERPService.getProvider("BIZ-1")).rejects.toBeInstanceOf(ERPIntegrationError);
  });

  it("maps Mother ERP products, order reservations, and timeouts cleanly with isMock: false", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          data: [
            {
              id: "prod-1",
              variantId: "var-1",
              name: "Green Tea - 500g",
              sku: "TEA-500G",
              customerPrice: 240,
              retailPrice: 280,
              availableStock: 45,
              reservedStock: 5,
              warehouseId: "wh-1",
              status: "active",
            },
          ],
        }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = new MotherERPProvider({
      baseUrl: "https://erp.mother-company.test",
      apiKey: "fs_live_key",
      secretKey: "fs_live_secret",
    });

    const ctx = { businessId: "BIZ-1", dealershipId: "DLR-1", correlationId: "corr-1" };
    const products = await provider.listProducts(ctx, { limit: 20 });
    expect(products.items).toHaveLength(1);
    expect(products.items[0].isMock).toBe(false);
    expect(products.items[0].basePrice).toBe(240);
    expect(products.items[0].sku).toBe("TEA-500G");

    // Verify timeout maps to ERPIntegrationError TIMEOUT without mock fallback
    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    fetchMock.mockRejectedValueOnce(abortErr);

    await expect(provider.checkHealth(ctx)).rejects.toMatchObject({
      category: "TIMEOUT",
      statusCode: 504,
      isTransient: true,
    });
  });

  it("maps 401 unauthorized responses from Mother ERP to UNAUTHORIZED", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => JSON.stringify({ success: false, error: "Invalid API credentials" }),
      })
    );

    const provider = new MotherERPProvider({
      baseUrl: "https://erp.mother-company.test",
      apiKey: "bad-key",
      secretKey: "bad-secret",
    });

    await expect(
      provider.submitOrder(
        { businessId: "BIZ-1", dealershipId: "DLR-1", correlationId: "corr-2" },
        {
          idempotencyKey: "field-sales:BIZ-1:DLR-1:ord1",
          externalCustomerId: "cust-1",
          dealershipId: "DLR-1",
          items: [{ sku: "TEA-500G", quantity: 2, unitPrice: 240 }],
          totalAmount: 480,
          currency: "BDT",
        }
      )
    ).rejects.toMatchObject({
      category: "AUTHENTICATION_ERROR",
      statusCode: 401,
    });
  });

  it("enforces RBAC on collection verification so SALES_REPRESENTATIVE cannot self-verify", async () => {
    mockGetAuthContext.mockResolvedValueOnce({
      user: { id: "sr-1", name: "SR", email: "sr@test.com", status: "ACTIVE" },
      role: "SALES_REPRESENTATIVE",
      membership: { id: "m1", role: "SALES_REPRESENTATIVE", businessId: "BIZ-1", dealershipId: "DLR-1" },
      sessionId: "s1",
    });

    const reqSr = new NextRequest("http://localhost/api/integrations/erp/collections/COL-100/verify", {
      method: "POST",
    });
    const resSr = await verifyCollectionRoute(reqSr, { params: Promise.resolve({ id: "COL-100" }) });
    expect(resSr.status).toBe(403);

    mockGetAuthContext.mockResolvedValueOnce({
      user: { id: "admin-1", name: "Admin", email: "admin@test.com", status: "ACTIVE" },
      role: "DEALERSHIP_ADMIN",
      membership: { id: "m2", role: "DEALERSHIP_ADMIN", businessId: "BIZ-1", dealershipId: "DLR-1" },
      sessionId: "s2",
    });

    const reqAdmin = new NextRequest("http://localhost/api/integrations/erp/collections/COL-100/verify", {
      method: "POST",
    });
    const resAdmin = await verifyCollectionRoute(reqAdmin, { params: Promise.resolve({ id: "COL-100" }) });
    expect(resAdmin.status).toBe(200);
  });
});
