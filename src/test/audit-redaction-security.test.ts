import { describe, expect, it, vi, beforeEach } from "vitest";
import type { AuthContext } from "@/types/auth";
import { computeChangedFields, redactSensitiveData } from "@/lib/audit/redactor";

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/models/audit-log", () => ({
  AuditLog: {
    find: vi.fn().mockReturnValue({
      sort: () => ({ skip: () => ({ limit: () => Promise.resolve([]) }) }),
    }),
    countDocuments: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockRejectedValue(new Error("Simulated audit error")),
  },
}));

import { AuditService } from "@/lib/audit/audit-service";
import { AuditQueryService } from "@/lib/audit/audit-query-service";

const srAuth: AuthContext = {
  user: { id: "sr-1", name: "SR", email: "sr@test.com", status: "ACTIVE" },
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

describe("Phase 13: Audit Redaction, Append-Only Boundary & RBAC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recursively redacts sensitive fields and computes safe changedFields", () => {
    const redacted = redactSensitiveData({
      email: "user@test.com",
      passwordHash: "bcrypt$hash",
      nested: {
        apiKey: "secret-api-key",
        accessToken: "jwt-token",
        safeField: "ok",
      },
      items: [{ secretKey: "hidden", qty: 5 }],
    }) as Record<string, any>;

    expect(redacted.email).toBe("user@test.com");
    expect(redacted.passwordHash).toBe("[REDACTED]");
    expect(redacted.nested.apiKey).toBe("[REDACTED]");
    expect(redacted.nested.accessToken).toBe("[REDACTED]");
    expect(redacted.nested.safeField).toBe("ok");
    expect(redacted.items[0].secretKey).toBe("[REDACTED]");
    expect(redacted.items[0].qty).toBe(5);

    const changed = computeChangedFields(
      { status: "DRAFT", apiKey: "old" },
      { status: "ACTIVE", apiKey: "new" }
    );
    expect(changed).toEqual(["status"]);
  });

  it("exposes no update or delete methods on AuditService and handles recordSafely", async () => {
    expect((AuditService as unknown as Record<string, unknown>).updateEvent).toBeUndefined();
    expect((AuditService as unknown as Record<string, unknown>).deleteEvent).toBeUndefined();

    const safeRes = await AuditService.recordSafely({
      businessId: "biz-1",
      actorUserId: "u1",
      actorName: "User",
      actorRole: "DEALERSHIP_ADMIN",
      eventCategory: "ORDERS",
      action: "ORDER_CREATED",
      resourceType: "ORDER",
      resourceId: "ORD-1",
      description: "Test",
    });
    expect(safeRes).toBeNull();
  });

  it("blocks SRs and Software Super Admins from global commercial audit queries", async () => {
    await expect(
      AuditQueryService.listAuditLogs(srAuth, { page: 1, limit: 20 })
    ).rejects.toThrow();

    await expect(
      AuditQueryService.listAuditLogs(superAdminAuth, { page: 1, limit: 20 })
    ).rejects.toThrow();
  });
});
