import { describe, expect, it, vi, beforeEach } from "vitest";
import type { AuthContext } from "@/types/auth";

const mockOrderAgg = vi.fn();
const mockVisitAgg = vi.fn();
const mockTargetFind = vi.fn();

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/models", () => ({
  Order: { aggregate: (...args: unknown[]) => mockOrderAgg(...args) },
  Visit: { aggregate: (...args: unknown[]) => mockVisitAgg(...args) },
  SalesTarget: { find: (...args: unknown[]) => ({ lean: () => mockTargetFind(...args) }) },
  Outlet: { countDocuments: vi.fn().mockResolvedValue(10) },
  Product: { find: vi.fn().mockReturnValue({ lean: () => Promise.resolve([]) }) },
  Dealership: { find: vi.fn().mockReturnValue({ lean: () => Promise.resolve([]) }) },
  User: { find: vi.fn().mockReturnValue({ lean: () => Promise.resolve([]) }) },
}));

import { TargetAchievementService } from "@/lib/targets/target-achievement-service";
import { resolveAnalyticsScope } from "@/lib/analytics/analytics-helpers";
import { SalesAnalyticsService } from "@/lib/analytics/sales-analytics-service";

const srAuth: AuthContext = {
  user: { id: "sr-1", name: "SR One", email: "sr1@test.com", status: "ACTIVE" },
  role: "SALES_REPRESENTATIVE",
  membership: {
    id: "m1",
    role: "SALES_REPRESENTATIVE",
    businessId: "biz-1",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: [],
  },
  sessionId: "s1",
};

const superAdminAuth: AuthContext = {
  user: { id: "sa-1", name: "Super", email: "sa@test.com", status: "ACTIVE" },
  role: "SOFTWARE_SUPER_ADMIN",
  membership: { id: "m2", role: "SOFTWARE_SUPER_ADMIN", permissions: [] },
  sessionId: "s2",
};

describe("Phase 12: Authoritative Achievement & Analytics Scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("queries only ERP_ACCEPTED orders and COMPLETED visits for target achievement", async () => {
    mockOrderAgg.mockResolvedValueOnce([{ salesValue: 15000, orderCount: 3, orderedQuantity: 45 }]);
    mockVisitAgg.mockResolvedValueOnce([{ visitCount: 8, uniqueOutlets: ["o1", "o2", "o3"] }]);

    const ach = await TargetAchievementService.computeTargetAchievement({
      targetId: "tgt-1",
      businessId: "biz-1",
      targetLevel: "SALES_REPRESENTATIVE",
      dealershipId: "dlr-1",
      srId: "sr-1",
      targetMetric: "SALES_REVENUE",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      timezone: "Asia/Dhaka",
      targetValue: 30000,
      unit: "BDT",
      currency: "BDT",
    });

    expect(ach.achievedValue).toBe(15000);
    expect(ach.remainingValue).toBe(15000);
    expect(ach.achievementPercentage).toBe(50);
    expect(ach.eligibleOrderCount).toBe(3);

    const orderPipeline = mockOrderAgg.mock.calls[0][0] as Array<{ $match: Record<string, unknown> }>;
    expect(orderPipeline[0].$match.status).toBe("ERP_ACCEPTED");
    expect(orderPipeline[0].$match.salesRepId).toBe("sr-1");

    const visitPipeline = mockVisitAgg.mock.calls[0][0] as Array<{ $match: Record<string, unknown> }>;
    expect(visitPipeline[0].$match.status).toBe("COMPLETED");
  });

  it("enforces strict SR and SuperAdmin tenant isolation in analytics scope", () => {
    const scope = resolveAnalyticsScope(srAuth, {
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      dealershipId: "forged-dlr-999",
      srId: "forged-other-sr",
    });

    expect(scope.businessId).toBe("biz-1");
    expect(scope.dealershipFilter).toBe("dlr-1");
    expect(scope.srFilter).toBe("sr-1");

    expect(() =>
      resolveAnalyticsScope(superAdminAuth, { startDate: "2026-12-01", endDate: "2026-12-31" })
    ).toThrow();
  });

  it("handles empty datasets cleanly in SalesAnalyticsService.getOverview", async () => {
    mockOrderAgg.mockResolvedValue([]);
    mockVisitAgg.mockResolvedValue([]);
    mockTargetFind.mockResolvedValue([]);

    const ov = await SalesAnalyticsService.getOverview(srAuth, {
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });

    expect(ov.eligibleSalesValue).toBe(0);
    expect(ov.eligibleOrderCount).toBe(0);
    expect(ov.averageOrderValue).toBe(0);
    expect(ov.salesGrowthPercentage).toBeNull();
    expect(ov.visitCompletionRate).toBe(0);
  });
});
