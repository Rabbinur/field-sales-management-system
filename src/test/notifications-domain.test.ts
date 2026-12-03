import { describe, expect, it, vi, beforeEach } from "vitest";
import type { AuthContext } from "@/types/auth";

const mockMemFind = vi.fn();
const mockPrefFind = vi.fn();
const mockNotifUpdateOne = vi.fn();
const mockNotifFindOneAndUpdate = vi.fn();
const mockNotifUpdateMany = vi.fn();
const mockNotifCount = vi.fn();

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/models/membership", () => ({
  Membership: {
    find: (...args: unknown[]) => ({
      select: () => ({ lean: () => mockMemFind(...args) }),
    }),
  },
}));

vi.mock("@/models/notification-preference", () => ({
  NotificationPreference: {
    find: (...args: unknown[]) => ({ lean: () => mockPrefFind(...args) }),
  },
}));

vi.mock("@/models/notification", () => ({
  Notification: {
    updateOne: (...args: unknown[]) => mockNotifUpdateOne(...args),
    findOneAndUpdate: (...args: unknown[]) => mockNotifFindOneAndUpdate(...args),
    updateMany: (...args: unknown[]) => mockNotifUpdateMany(...args),
    countDocuments: (...args: unknown[]) => mockNotifCount(...args),
  },
}));

import { NotificationDispatcher } from "@/lib/notifications/notification-dispatcher";
import { NotificationService } from "@/lib/notifications/notification-service";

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

describe("Phase 13: Notification Dispatcher, Deduplication & Lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMemFind.mockResolvedValue([{ userId: "admin-1" }]);
    mockPrefFind.mockResolvedValue([]);
    mockNotifUpdateOne.mockResolvedValue({ upsertedCount: 1 });
  });

  it("resolves tenant recipients and deduplicates via atomic upsert", async () => {
    const count = await NotificationDispatcher.dispatch({
      businessId: "biz-1",
      dealershipId: "dlr-1",
      recipientUserIds: ["sr-1"],
      targetRoles: ["DEALERSHIP_ADMIN"],
      deduplicationKey: "order:ORD-1:ORDER_SUBMITTED",
      notificationType: "ORDER_SUBMITTED",
      category: "ORDERS",
      title: "Order ORD-1",
      message: "Submitted",
      sourceType: "ORDER",
      sourceId: "ORD-1",
    });

    expect(count).toBe(2);
    expect(mockNotifUpdateOne).toHaveBeenCalledTimes(2);
  });

  it("respects muted category preferences unless mandatory", async () => {
    mockPrefFind.mockResolvedValueOnce([
      { userId: "sr-1", inAppEnabled: true, enabledCategories: ["SECURITY"], mutedEventTypes: [] },
    ]);

    const skipped = await NotificationDispatcher.dispatch({
      businessId: "biz-1",
      recipientUserIds: ["sr-1"],
      deduplicationKey: "order:ORD-2:ORDER_SUBMITTED",
      notificationType: "ORDER_SUBMITTED",
      category: "ORDERS",
      title: "Order ORD-2",
      message: "Submitted",
      sourceType: "ORDER",
      sourceId: "ORD-2",
      isMandatory: false,
    });
    expect(skipped).toBe(0);

    mockPrefFind.mockResolvedValueOnce([
      { userId: "sr-1", inAppEnabled: false, enabledCategories: [], mutedEventTypes: [] },
    ]);
    const forced = await NotificationDispatcher.dispatch({
      businessId: "biz-1",
      recipientUserIds: ["sr-1"],
      deduplicationKey: "sec:1",
      notificationType: "SECURITY_ALERT",
      category: "SECURITY",
      title: "Security",
      message: "Alert",
      sourceType: "SESSION",
      sourceId: "s1",
      isMandatory: true,
    });
    expect(forced).toBe(1);
  });

  it("never throws when notification persistence fails", async () => {
    mockNotifUpdateOne.mockRejectedValueOnce(new Error("DB write error"));
    const count = await NotificationDispatcher.dispatch({
      businessId: "biz-1",
      recipientUserIds: ["sr-1"],
      deduplicationKey: "err:1",
      notificationType: "ORDER_SUBMITTED",
      category: "ORDERS",
      title: "Err",
      message: "Test",
      sourceType: "ORDER",
      sourceId: "1",
    });
    expect(count).toBe(0);
  });

  it("scopes markRead and markAllRead strictly to authenticated recipientUserId", async () => {
    mockNotifFindOneAndUpdate.mockResolvedValueOnce(null);
    await expect(NotificationService.markRead(srAuth, "ntf-other-user")).rejects.toThrow(/not found/i);

    const filterPassed = mockNotifFindOneAndUpdate.mock.calls[0][0] as Record<string, unknown>;
    expect(filterPassed.recipientUserId).toBe("sr-1");
    expect(filterPassed.businessId).toBe("biz-1");

    mockNotifUpdateMany.mockResolvedValueOnce({ modifiedCount: 3 });
    const modified = await NotificationService.markAllRead(srAuth);
    expect(modified).toBe(3);
  });
});
