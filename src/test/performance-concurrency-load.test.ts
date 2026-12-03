import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantCache } from "@/lib/cache/tenant-cache";
import { measureAsync, getPerfSnapshot, resetPerfMetrics } from "@/lib/observability/perf-metrics";

const mockSessionFindOne = vi.fn();
const mockSessionUpdateOne = vi.fn();
const mockUserFindById = vi.fn();
const mockMembershipFindOne = vi.fn();

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/models", () => ({
  Session: {
    findOne: (...args: unknown[]) => mockSessionFindOne(...args),
    updateOne: (...args: unknown[]) => mockSessionUpdateOne(...args),
    create: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    updateMany: vi.fn(),
  },
  User: {
    findById: (...args: unknown[]) => mockUserFindById(...args),
  },
  Membership: {
    findOne: (...args: unknown[]) => mockMembershipFindOne(...args),
  },
}));

import { validateSession } from "@/lib/auth/session";

function makeLeanChain<T>(value: T) {
  return {
    select: () => ({
      lean: async () => value,
    }),
  };
}

describe("Phase 14: Session Optimization & Progressive Concurrency Load", () => {
  beforeEach(() => {
    resetPerfMetrics();
    mockSessionFindOne.mockReset();
    mockSessionUpdateOne.mockReset();
    mockUserFindById.mockReset();
    mockMembershipFindOne.mockReset();
  });

  it("skips redundant Session.updateOne writes when lastActivityAt is within 60s", async () => {
    mockSessionFindOne.mockReturnValue(
      makeLeanChain({
        _id: { toString: () => "sess-1" },
        userId: "user-1",
        lastActivityAt: new Date(Date.now() - 10_000),
      })
    );
    mockUserFindById.mockReturnValue(
      makeLeanChain({
        _id: { toString: () => "user-1" },
        name: "Field SR",
        email: "sr@example.com",
        status: "ACTIVE",
      })
    );
    mockMembershipFindOne.mockReturnValue(
      makeLeanChain({
        _id: { toString: () => "mem-1" },
        role: "SALES_REPRESENTATIVE",
        businessId: "BIZ-1",
        dealershipId: "DLR-1",
        allowedDealershipIds: ["DLR-1"],
        permissions: ["orders:create"],
      })
    );

    const ctx = await validateSession("raw-token-123");
    expect(ctx?.user.id).toBe("user-1");
    expect(ctx?.membership.businessId).toBe("BIZ-1");
    expect(mockSessionUpdateOne).not.toHaveBeenCalled();
  });

  it("issues non-blocking lastActivityAt update when session activity is stale (>60s)", async () => {
    mockSessionUpdateOne.mockResolvedValue({ acknowledged: true });
    mockSessionFindOne.mockReturnValue(
      makeLeanChain({
        _id: { toString: () => "sess-2" },
        userId: "user-2",
        lastActivityAt: new Date(Date.now() - 120_000),
      })
    );
    mockUserFindById.mockReturnValue(
      makeLeanChain({
        _id: { toString: () => "user-2" },
        name: "Admin",
        email: "admin@example.com",
        status: "ACTIVE",
      })
    );
    mockMembershipFindOne.mockReturnValue(
      makeLeanChain({
        _id: { toString: () => "mem-2" },
        role: "ADMIN",
        businessId: "BIZ-1",
        allowedDealershipIds: [],
        permissions: [],
      })
    );

    const ctx = await validateSession("raw-token-456");
    expect(ctx?.role).toBe("ADMIN");
    expect(mockSessionUpdateOne).toHaveBeenCalledTimes(1);
  });

  it("handles progressive concurrency waves (10 -> 25 -> 50 -> 100) with zero errors", async () => {
    const cache = new TenantCache(200);
    let dbCalls = 0;

    for (const wave of [10, 25, 50, 100]) {
      const results = await Promise.all(
        Array.from({ length: wave }, (_, idx) =>
          measureAsync("load.wave", async () => {
            const tenant = `BIZ-${idx % 4}`;
            return cache.getOrSet("catalog", tenant, "page-1", 10_000, async () => {
              dbCalls += 1;
              return { tenant, items: 20 };
            });
          })
        )
      );

      expect(results).toHaveLength(wave);
    }

    const snap = getPerfSnapshot();
    expect(snap.operations["load.wave"].count).toBe(185);
    expect(snap.operations["load.wave"].errorCount).toBe(0);
    expect(dbCalls).toBe(4);
  });
});
