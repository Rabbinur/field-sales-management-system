import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { baseApi } from "@/lib/api/base-api";
import { targetsApi } from "@/features/targets/api/targets-api";
import { analyticsApi } from "@/features/analytics/api/analytics-api";

const mockGetAuthContext = vi.fn();

vi.mock("@/lib/auth/context", () => ({
  getAuthContext: () => mockGetAuthContext(),
}));

import { GET as getTargets, POST as createTarget } from "@/app/api/targets/route";
import { GET as getOverview } from "@/app/api/analytics/overview/route";

describe("Phase 12: RTK Query Injection & API Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthContext.mockResolvedValue(null);
  });

  it("injects targets and analytics endpoints into shared baseApi", () => {
    expect(targetsApi.reducerPath).toBe(baseApi.reducerPath);
    expect(analyticsApi.reducerPath).toBe(baseApi.reducerPath);
    expect(targetsApi.endpoints.getTargets).toBeDefined();
    expect(targetsApi.endpoints.createTarget).toBeDefined();
    expect(targetsApi.endpoints.assignTarget).toBeDefined();
    expect(analyticsApi.endpoints.getAnalyticsOverview).toBeDefined();
    expect(analyticsApi.endpoints.getVisitAnalytics).toBeDefined();
    expect(analyticsApi.endpoints.getProductAnalytics).toBeDefined();
  });

  it("rejects unauthenticated requests on targets and analytics endpoints", async () => {
    const resTargets = await getTargets(new NextRequest("http://localhost:3000/api/targets"));
    expect(resTargets.status).toBe(401);

    const resOverview = await getOverview(new NextRequest("http://localhost:3000/api/analytics/overview"));
    expect(resOverview.status).toBe(401);
  });

  it("blocks cross-site CSRF POST on /api/targets", async () => {
    const req = new NextRequest("http://localhost:3000/api/targets", {
      method: "POST",
      headers: { origin: "https://evil.example.com", host: "localhost:3000" },
      body: JSON.stringify({}),
    });
    const res = await createTarget(req);
    expect(res.status).toBe(403);
  });
});
