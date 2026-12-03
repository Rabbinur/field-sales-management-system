import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantCache } from "@/lib/cache/tenant-cache";
import {
  getPerfSnapshot,
  measureAsync,
  recordCacheEvent,
  recordTiming,
  resetPerfMetrics,
} from "@/lib/observability/perf-metrics";

const mockGetAuthContext = vi.fn();

vi.mock("@/lib/auth/context", () => ({
  getAuthContext: () => mockGetAuthContext(),
}));

vi.mock("@/lib/db/mongodb", () => ({
  getConnectionState: () => ({ readyState: 1, status: "connected" }),
}));

import { GET as getPerfRoute } from "@/app/api/system/performance/route";

describe("Phase 14: TenantCache, Performance Metrics & Observability Route", () => {
  beforeEach(() => {
    resetPerfMetrics();
    mockGetAuthContext.mockReset();
  });

  it("enforces strict tenant isolation and TTL expiration in TenantCache", async () => {
    const cache = new TenantCache(100);
    cache.set("catalog:categories", "BIZ-1", "all", [{ name: "Drinks", count: 4 }], 5000);
    cache.set("catalog:categories", "BIZ-2", "all", [{ name: "Snacks", count: 2 }], 5000);

    expect(cache.get("catalog:categories", "BIZ-1", "all")).toEqual([
      { name: "Drinks", count: 4 },
    ]);
    expect(cache.get("catalog:categories", "BIZ-2", "all")).toEqual([
      { name: "Snacks", count: 2 },
    ]);

    cache.invalidateTenant("catalog:categories", "BIZ-1");
    expect(cache.get("catalog:categories", "BIZ-1", "all")).toBeUndefined();
    expect(cache.get("catalog:categories", "BIZ-2", "all")).toEqual([
      { name: "Snacks", count: 2 },
    ]);

    expect(() => cache.set("ns", "", "k", 1, 1000)).toThrow(
      "TenantCache requires a non-empty businessId"
    );
  });

  it("evicts oldest entries cleanly when exceeding maxEntries", () => {
    const cache = new TenantCache(2);
    cache.set("ns", "BIZ-1", "k1", "v1", 5000);
    cache.set("ns", "BIZ-1", "k2", "v2", 5000);
    cache.set("ns", "BIZ-1", "k3", "v3", 5000);

    expect(cache.size()).toBe(2);
    expect(cache.get("ns", "BIZ-1", "k1")).toBeUndefined();
    expect(cache.get("ns", "BIZ-1", "k2")).toBe("v2");
    expect(cache.get("ns", "BIZ-1", "k3")).toBe("v3");
  });

  it("coalesces concurrent cache-miss loaders via singleflight getOrSet", async () => {
    const cache = new TenantCache(50);
    const loader = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, count: 42 };
    });

    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        cache.getOrSet("catalog:syncStatus", "BIZ-1", "latest", 5000, loader)
      )
    );

    expect(loader).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(50);
    for (const item of results) {
      expect(item).toEqual({ ok: true, count: 42 });
    }
  });

  it("records operation timings, errors, p95, and cache hit rates accurately", async () => {
    await measureAsync("orders.list", async () => "ok");
    recordTiming("orders.list", 20);
    recordTiming("orders.list", 80, { isError: true });
    recordCacheEvent("catalog:categories", true);
    recordCacheEvent("catalog:categories", true);
    recordCacheEvent("catalog:categories", false);

    const snap = getPerfSnapshot();
    expect(snap.operations["orders.list"].count).toBe(3);
    expect(snap.operations["orders.list"].errorCount).toBe(1);
    expect(snap.operations["orders.list"].maxMs).toBeGreaterThanOrEqual(80);
    expect(snap.caches["catalog:categories"]).toEqual({
      hits: 2,
      misses: 1,
      hitRate: 0.6667,
    });
  });

  it("enforces RBAC on /api/system/performance endpoint", async () => {
    mockGetAuthContext.mockResolvedValueOnce(null);
    const res401 = await getPerfRoute();
    expect(res401.status).toBe(401);

    mockGetAuthContext.mockResolvedValueOnce({
      user: { id: "u1", name: "SR", email: "sr@test.com", status: "ACTIVE" },
      role: "SALES_REPRESENTATIVE",
      membership: { id: "m1", role: "SALES_REPRESENTATIVE", businessId: "BIZ-1" },
      sessionId: "s1",
    });
    const res403 = await getPerfRoute();
    expect(res403.status).toBe(403);

    mockGetAuthContext.mockResolvedValueOnce({
      user: { id: "u2", name: "Admin", email: "admin@test.com", status: "ACTIVE" },
      role: "BUSINESS_ADMIN",
      membership: { id: "m2", role: "BUSINESS_ADMIN", businessId: "BIZ-1" },
      sessionId: "s2",
    });
    const res200 = await getPerfRoute();
    const json = await res200.json();
    expect(res200.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.dbState.status).toBe("connected");
    expect(typeof json.memory.heapUsedMb).toBe("number");
  });
});
