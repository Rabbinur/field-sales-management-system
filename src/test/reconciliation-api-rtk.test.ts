import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { GET as listRoute } from "@/app/api/reconciliation/route";
import { GET as summaryRoute } from "@/app/api/reconciliation/summary/route";
import { GET as runsRoute } from "@/app/api/reconciliation/runs/route";
import { POST as runRoute } from "@/app/api/reconciliation/run/route";
import { POST as resolveRoute } from "@/app/api/reconciliation/[id]/resolve/route";
import { POST as retryRoute } from "@/app/api/reconciliation/[id]/retry/route";
import { GET as historyRoute } from "@/app/api/reconciliation/[id]/history/route";
import { ReconciliationService } from "@/lib/reconciliation/reconciliation-service";
import { ReconciliationEngine } from "@/lib/reconciliation/reconciliation-engine";
import { baseApi } from "@/lib/api/base-api";
import {
  reconciliationApi,
  useGetReconciliationsQuery,
  useGetReconciliationSummaryQuery,
  useTriggerReconciliationRunMutation,
  useResolveReconciliationMutation,
} from "@/features/reconciliation/api/reconciliation-api";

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
  sessionId: "sess-2",
};

describe("Phase 10: Reconciliation API Routes, Security & RTK Query Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /api/reconciliation requires authentication (401)", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
    expect((await listRoute(new NextRequest("http://localhost:3000/api/reconciliation"))).status).toBe(
      401
    );
  });

  it("POST /api/reconciliation/run rejects invalid cron secret and unauthorized SR role", async () => {
    process.env.RECONCILIATION_CRON_SECRET = "super-secret-cron-key";

    const badSecretReq = new NextRequest("http://localhost:3000/api/reconciliation/run", {
      method: "POST",
      headers: { "x-reconciliation-secret": "wrong-secret" },
      body: JSON.stringify({ businessId: "biz-1" }),
    });
    expect((await runRoute(badSecretReq)).status).toBe(401);

    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);
    const srReq = new NextRequest("http://localhost:3000/api/reconciliation/run", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({}),
    });
    expect((await runRoute(srReq)).status).toBe(403);
  });

  it("POST /api/reconciliation/run accepts valid cron secret and Admin session", async () => {
    process.env.RECONCILIATION_CRON_SECRET = "super-secret-cron-key";
    vi.spyOn(ReconciliationEngine, "runReconciliation").mockResolvedValue({
      runId: "RUN-CRON-1",
      status: "COMPLETED",
    } as any);

    const cronReq = new NextRequest("http://localhost:3000/api/reconciliation/run", {
      method: "POST",
      headers: { "x-reconciliation-secret": "super-secret-cron-key" },
      body: JSON.stringify({ businessId: "biz-1" }),
    });
    expect((await runRoute(cronReq)).status).toBe(200);

    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    vi.spyOn(ReconciliationService, "triggerManualRun").mockResolvedValue({
      runId: "RUN-ADM-1",
      status: "COMPLETED",
    } as any);
    const admReq = new NextRequest("http://localhost:3000/api/reconciliation/run", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      body: JSON.stringify({}),
    });
    expect((await runRoute(admReq)).status).toBe(200);
  });

  it("supports summary, runs, resolve, retry, and history routes", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(adminAuth);
    vi.spyOn(ReconciliationService, "getSummary").mockResolvedValue({ totalDiscrepancies: 2 } as any);
    vi.spyOn(ReconciliationService, "listRuns").mockResolvedValue([]);
    vi.spyOn(ReconciliationService, "resolveDiscrepancy").mockResolvedValue({ id: "rec-1" } as any);
    vi.spyOn(ReconciliationService, "retryDiscrepancy").mockResolvedValue({ runId: "RUN-2" } as any);
    vi.spyOn(ReconciliationService, "getReconciliationById").mockResolvedValue({
      id: "rec-1",
      reconciliationNumber: "REC-1",
      reconciliationStatus: "OPEN",
      statusHistory: [],
      resolutionHistory: [],
    } as any);

    const p = { params: Promise.resolve({ id: "rec-1" }) };
    expect((await summaryRoute(new NextRequest("http://localhost:3000/api/reconciliation/summary"))).status).toBe(200);
    expect((await runsRoute(new NextRequest("http://localhost:3000/api/reconciliation/runs"))).status).toBe(200);
    expect(
      (
        await resolveRoute(
          new NextRequest("http://localhost:3000/api/reconciliation/rec-1/resolve", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
            body: JSON.stringify({ resolutionType: "MANUAL_MARK_RESOLVED", notes: "Verified" }),
          }),
          p
        )
      ).status
    ).toBe(200);
    expect(
      (
        await retryRoute(
          new NextRequest("http://localhost:3000/api/reconciliation/rec-1/retry", {
            method: "POST",
            headers: { origin: "http://localhost:3000" },
          }),
          p
        )
      ).status
    ).toBe(200);
    expect((await historyRoute(new NextRequest("http://localhost:3000/api/reconciliation/rec-1/history"), p)).status).toBe(200);
  });

  it("injects reconciliationApi into shared baseApi and exports hooks", () => {
    expect(baseApi.reducerPath).toBe("api");
    expect(reconciliationApi.endpoints.getReconciliations).toBeDefined();
    expect(reconciliationApi.endpoints.triggerReconciliationRun).toBeDefined();
    expect(useGetReconciliationsQuery).toBeDefined();
    expect(useGetReconciliationSummaryQuery).toBeDefined();
    expect(useTriggerReconciliationRunMutation).toBeDefined();
    expect(useResolveReconciliationMutation).toBeDefined();
  });
});
