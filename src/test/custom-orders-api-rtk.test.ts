import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { GET as erpStatusRoute } from "@/app/api/erp/status/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/custom-orders/route";
import { GET as degradedSummaryRoute } from "@/app/api/custom-orders/degraded-summary/route";
import { GET as getOneRoute, PATCH as patchRoute } from "@/app/api/custom-orders/[id]/route";
import { POST as approveRoute } from "@/app/api/custom-orders/[id]/approve/route";
import { POST as rejectRoute } from "@/app/api/custom-orders/[id]/reject/route";
import { POST as cancelRoute } from "@/app/api/custom-orders/[id]/cancel/route";
import { POST as retryRoute } from "@/app/api/custom-orders/[id]/retry/route";
import { GET as historyRoute } from "@/app/api/custom-orders/[id]/history/route";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import * as degradedDetector from "@/lib/custom-orders/degraded-detector";
import { makeStore } from "@/store";
import { baseApi } from "@/lib/api/base-api";
import {
  customOrdersApi,
  useGetErpOperationalStatusQuery,
  useGetCustomOrdersQuery,
  useCreateCustomOrderMutation,
  useRetryCustomOrderMutation,
} from "@/features/custom-orders/api/custom-orders-api";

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

describe("Phase 9: CustomOrders API Routes & RTK Query Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /api/erp/status requires auth and returns safe status", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
    expect((await erpStatusRoute(new NextRequest("http://localhost:3000/api/erp/status"))).status).toBe(
      401
    );

    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    vi.spyOn(degradedDetector, "getErpOperationalStatus").mockResolvedValue({
      operationalState: "AVAILABLE",
      circuitBreakerState: "CLOSED",
      providerType: "MOCK",
      isMock: true,
      supportsCustomOrders: false,
      checkedAt: new Date().toISOString(),
      message: "Operational",
    });
    const res = await erpStatusRoute(new NextRequest("http://localhost:3000/api/erp/status"));
    expect(res.status).toBe(200);
  });

  it("POST /api/custom-orders enforces CSRF and Zod validation", async () => {
    const csrfReq = new NextRequest("http://localhost:3000/api/custom-orders", {
      method: "POST",
      headers: { origin: "http://evil.com" },
      body: "{}",
    });
    expect((await createRoute(csrfReq)).status).toBe(403);

    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    const badReq = new NextRequest("http://localhost:3000/api/custom-orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({ dealershipId: "dlr-1", title: "x" }),
    });
    expect((await createRoute(badReq)).status).toBe(400);
  });

  it("supports list, degraded-summary, get, patch, approve, reject, cancel, retry, history", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    const mockOrder = {
      id: "cus-1",
      customOrderNumber: "CUS-1",
      status: "APPROVED",
      validationCertainty: "LOCALLY_VALIDATED",
      erpSyncStatus: "UNSUPPORTED_CAPABILITY",
      statusHistory: [],
    } as any;

    vi.spyOn(CustomOrderService, "listCustomOrders").mockResolvedValue({
      success: true,
      data: [mockOrder],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    vi.spyOn(CustomOrderService, "getDegradedSummary").mockResolvedValue({
      totalCustomOrders: 1,
    } as any);
    vi.spyOn(CustomOrderService, "getCustomOrderById").mockResolvedValue(mockOrder);
    vi.spyOn(CustomOrderService, "updateCustomOrder").mockResolvedValue(mockOrder);
    vi.spyOn(CustomOrderService, "approveCustomOrder").mockResolvedValue(mockOrder);
    vi.spyOn(CustomOrderService, "rejectCustomOrder").mockResolvedValue(mockOrder);
    vi.spyOn(CustomOrderService, "cancelCustomOrder").mockResolvedValue(mockOrder);
    vi.spyOn(CustomOrderService, "retryDegradedValidation").mockResolvedValue(mockOrder);

    const p = { params: Promise.resolve({ id: "cus-1" }) };
    expect((await listRoute(new NextRequest("http://localhost:3000/api/custom-orders"))).status).toBe(200);
    expect((await degradedSummaryRoute(new NextRequest("http://localhost:3000/api/custom-orders/degraded-summary"))).status).toBe(200);
    expect((await getOneRoute(new NextRequest("http://localhost:3000/api/custom-orders/cus-1"), p)).status).toBe(200);
    expect(
      (
        await patchRoute(
          new NextRequest("http://localhost:3000/api/custom-orders/cus-1", {
            method: "PATCH",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ customerNotes: "Updated" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await approveRoute(
          new NextRequest("http://localhost:3000/api/custom-orders/cus-1/approve", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({}),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await rejectRoute(
          new NextRequest("http://localhost:3000/api/custom-orders/cus-1/reject", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ reason: "Not feasible" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await cancelRoute(
          new NextRequest("http://localhost:3000/api/custom-orders/cus-1/cancel", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ reason: "Cancelled by user" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await retryRoute(
          new NextRequest("http://localhost:3000/api/custom-orders/cus-1/retry", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
          }),
          p
        )
      ).status
    ).toBe(200);
    expect((await historyRoute(new NextRequest("http://localhost:3000/api/custom-orders/cus-1/history"), p)).status).toBe(200);
  });

  it("injects customOrdersApi into shared baseApi and registers customOrderDraft in store", () => {
    expect(baseApi.reducerPath).toBe("api");
    expect(customOrdersApi.endpoints.getErpOperationalStatus).toBeDefined();
    expect(customOrdersApi.endpoints.getCustomOrders).toBeDefined();
    expect(useGetErpOperationalStatusQuery).toBeDefined();
    expect(useGetCustomOrdersQuery).toBeDefined();
    expect(useCreateCustomOrderMutation).toBeDefined();
    expect(useRetryCustomOrderMutation).toBeDefined();

    const store = makeStore();
    expect(store.getState()).toHaveProperty("customOrderDraft");
  });
});
