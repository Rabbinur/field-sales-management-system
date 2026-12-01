import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { GET as listOrdersRoute, POST as createOrderRoute } from "@/app/api/orders/route";
import { POST as validateCartRoute } from "@/app/api/orders/validate/route";
import { GET as summaryRoute } from "@/app/api/orders/summary/route";
import { GET as getOrderRoute } from "@/app/api/orders/[id]/route";
import { POST as retryOrderRoute } from "@/app/api/orders/[id]/retry/route";
import { OrderService } from "@/lib/orders/order-service";

const srAuth: AuthContext = {
  user: { id: "usr-sr-1", name: "Tanvir SR", email: "sr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-1",
    businessId: "biz-1",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:create"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-1",
};

describe("Phase 7: Orders REST API Route Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /api/orders returns 401 when unauthenticated", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
    const req = new NextRequest("http://localhost:3000/api/orders");
    const res = await listOrdersRoute(req);
    expect(res.status).toBe(401);
  });

  it("POST /api/orders rejects cross-origin CSRF requests with 403", async () => {
    const req = new NextRequest("http://localhost:3000/api/orders", {
      method: "POST",
      headers: { origin: "http://evil.example.com" },
      body: JSON.stringify({ dealershipId: "dlr-1", items: [{ sku: "SKU-1", quantity: 1 }] }),
    });
    const res = await createOrderRoute(req);
    expect(res.status).toBe(403);
  });

  it("POST /api/orders rejects malformed JSON and invalid Zod payloads with 400", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);

    const badJsonReq = new NextRequest("http://localhost:3000/api/orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: "{bad-json",
    });
    expect((await createOrderRoute(badJsonReq)).status).toBe(400);

    const invalidPayloadReq = new NextRequest("http://localhost:3000/api/orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({ dealershipId: "dlr-1", items: [] }),
    });
    expect((await createOrderRoute(invalidPayloadReq)).status).toBe(400);
  });

  it("POST /api/orders creates order and returns 201", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
    vi.spyOn(OrderService, "createAndSubmitOrder").mockResolvedValue({
      order: { id: "ord-1", orderNumber: "ORD-1", status: "ERP_ACCEPTED" } as any,
      isIdempotentReplay: false,
      httpStatus: 201,
    });

    const req = new NextRequest("http://localhost:3000/api/orders", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", quantity: 2 }],
      }),
    });
    const res = await createOrderRoute(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.orderNumber).toBe("ORD-1");
  });

  it("POST /api/orders/validate returns server-side validation preview", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
    vi.spyOn(OrderService, "validateOrderPreview").mockResolvedValue({
      valid: true,
      grandTotal: 1700,
    } as any);

    const req = new NextRequest("http://localhost:3000/api/orders/validate", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", quantity: 2 }],
      }),
    });
    const res = await validateCartRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.valid).toBe(true);
  });

  it("GET /api/orders/[id] returns 404 when order not found", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
    vi.spyOn(OrderService, "getOrderById").mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/api/orders/ORD-MISSING");
    const res = await getOrderRoute(req, { params: Promise.resolve({ id: "ORD-MISSING" }) });
    expect(res.status).toBe(404);
  });

  it("GET /api/orders/summary and POST /api/orders/[id]/retry succeed", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
    vi.spyOn(OrderService, "getOrderSummary").mockResolvedValue({ totalOrders: 3 } as any);
    vi.spyOn(OrderService, "retryOrderSubmission").mockResolvedValue({
      id: "ord-1",
      status: "ERP_ACCEPTED",
    } as any);

    const sumRes = await summaryRoute(new NextRequest("http://localhost:3000/api/orders/summary"));
    expect(sumRes.status).toBe(200);

    const retryReq = new NextRequest("http://localhost:3000/api/orders/ord-1/retry", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    });
    const retryRes = await retryOrderRoute(retryReq, { params: Promise.resolve({ id: "ord-1" }) });
    expect(retryRes.status).toBe(200);
  });
});
