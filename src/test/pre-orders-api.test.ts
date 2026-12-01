import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { GET as listPreOrdersRoute, POST as createPreOrderRoute } from "@/app/api/pre-orders/route";
import { GET as getPreOrderRoute, PATCH as updatePreOrderRoute } from "@/app/api/pre-orders/[id]/route";
import { POST as submitRoute } from "@/app/api/pre-orders/[id]/submit/route";
import { POST as confirmRoute } from "@/app/api/pre-orders/[id]/confirm/route";
import { POST as rejectRoute } from "@/app/api/pre-orders/[id]/reject/route";
import { POST as cancelRoute } from "@/app/api/pre-orders/[id]/cancel/route";
import { GET as historyRoute } from "@/app/api/pre-orders/[id]/history/route";
import { GET as summaryRoute } from "@/app/api/pre-orders/summary/route";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";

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

describe("Phase 8: Pre-Orders REST API Route Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /api/pre-orders returns 401 when unauthenticated", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
    const res = await listPreOrdersRoute(new NextRequest("http://localhost:3000/api/pre-orders"));
    expect(res.status).toBe(401);
  });

  it("POST /api/pre-orders rejects CSRF cross-origin requests with 403", async () => {
    const req = new NextRequest("http://localhost:3000/api/pre-orders", {
      method: "POST",
      headers: { origin: "http://evil.example.com" },
      body: JSON.stringify({ dealershipId: "dlr-1", items: [{ sku: "SKU-1", requestedQuantity: 1 }] }),
    });
    expect((await createPreOrderRoute(req)).status).toBe(403);
  });

  it("POST /api/pre-orders rejects malformed JSON and invalid payloads with 400", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);

    const badJson = new NextRequest("http://localhost:3000/api/pre-orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: "{invalid",
    });
    expect((await createPreOrderRoute(badJson)).status).toBe(400);

    const badPayload = new NextRequest("http://localhost:3000/api/pre-orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({ dealershipId: "dlr-1", items: [] }),
    });
    expect((await createPreOrderRoute(badPayload)).status).toBe(400);
  });

  it("POST /api/pre-orders creates pre-order and returns 201", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    vi.spyOn(PreOrderService, "createPreOrder").mockResolvedValue({
      preOrder: { id: "pre-1", preOrderNumber: "PRE-1", status: "SUBMITTED" } as any,
      isDuplicateReplay: false,
      httpStatus: 201,
    });

    const req = new NextRequest("http://localhost:3000/api/pre-orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", requestedQuantity: 4 }],
      }),
    });
    const res = await createPreOrderRoute(req);
    expect(res.status).toBe(201);
  });

  it("supports GET, PATCH, submit, confirm, reject, cancel, history, and summary routes", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    const mockPreOrder = {
      id: "pre-1",
      preOrderNumber: "PRE-1",
      status: "CONFIRMED",
      erpSyncStatus: "NOT_APPLICABLE",
      statusHistory: [],
    } as any;

    vi.spyOn(PreOrderService, "getPreOrderById").mockResolvedValue(mockPreOrder);
    vi.spyOn(PreOrderService, "updatePreOrder").mockResolvedValue(mockPreOrder);
    vi.spyOn(PreOrderService, "submitPreOrder").mockResolvedValue(mockPreOrder);
    vi.spyOn(PreOrderService, "confirmPreOrder").mockResolvedValue(mockPreOrder);
    vi.spyOn(PreOrderService, "rejectPreOrder").mockResolvedValue(mockPreOrder);
    vi.spyOn(PreOrderService, "cancelPreOrder").mockResolvedValue(mockPreOrder);
    vi.spyOn(PreOrderService, "getPreOrderSummary").mockResolvedValue({ totalPreOrders: 1 } as any);

    const p = { params: Promise.resolve({ id: "pre-1" }) };
    expect((await getPreOrderRoute(new NextRequest("http://localhost:3000/api/pre-orders/pre-1"), p)).status).toBe(200);
    expect(
      (
        await updatePreOrderRoute(
          new NextRequest("http://localhost:3000/api/pre-orders/pre-1", {
            method: "PATCH",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ notes: "Updated" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await submitRoute(
          new NextRequest("http://localhost:3000/api/pre-orders/pre-1/submit", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await confirmRoute(
          new NextRequest("http://localhost:3000/api/pre-orders/pre-1/confirm", {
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
          new NextRequest("http://localhost:3000/api/pre-orders/pre-1/reject", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ reason: "Discontinued item" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await cancelRoute(
          new NextRequest("http://localhost:3000/api/pre-orders/pre-1/cancel", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ reason: "Customer withdrew" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect((await historyRoute(new NextRequest("http://localhost:3000/api/pre-orders/pre-1/history"), p)).status).toBe(200);
    expect((await summaryRoute(new NextRequest("http://localhost:3000/api/pre-orders/summary"))).status).toBe(200);
  });
});
