import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { baseApi } from "@/lib/api/base-api";
import { notificationsApi } from "@/features/notifications/api/notifications-api";
import { auditLogsApi } from "@/features/audit-logs/api/audit-logs-api";

const mockGetAuthContext = vi.fn();

vi.mock("@/lib/auth/context", () => ({
  getAuthContext: () => mockGetAuthContext(),
}));

import * as NotificationsRoute from "@/app/api/notifications/route";
import * as MarkAllReadRoute from "@/app/api/notifications/mark-all-read/route";
import * as AuditLogsRoute from "@/app/api/audit-logs/route";

describe("Phase 13: RTK Query & API Read-Only / Security Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthContext.mockResolvedValue(null);
  });

  it("injects notifications and audit endpoints into shared baseApi", () => {
    expect(notificationsApi.reducerPath).toBe(baseApi.reducerPath);
    expect(auditLogsApi.reducerPath).toBe(baseApi.reducerPath);
    expect(notificationsApi.endpoints.getNotifications).toBeDefined();
    expect(notificationsApi.endpoints.markNotificationRead).toBeDefined();
    expect(auditLogsApi.endpoints.getAuditLogs).toBeDefined();
    expect(auditLogsApi.endpoints.getAuditSummary).toBeDefined();
  });

  it("rejects unauthenticated requests and enforces read-only audit routes", async () => {
    const resNotifs = await NotificationsRoute.GET(new NextRequest("http://localhost:3000/api/notifications"));
    expect(resNotifs.status).toBe(401);

    const resAudit = await AuditLogsRoute.GET(new NextRequest("http://localhost:3000/api/audit-logs"));
    expect(resAudit.status).toBe(401);

    // Audit route must have NO mutation handlers
    expect((AuditLogsRoute as Record<string, unknown>).POST).toBeUndefined();
    expect((AuditLogsRoute as Record<string, unknown>).PATCH).toBeUndefined();
    expect((AuditLogsRoute as Record<string, unknown>).PUT).toBeUndefined();
    expect((AuditLogsRoute as Record<string, unknown>).DELETE).toBeUndefined();
  });

  it("blocks cross-site CSRF POST on /api/notifications/mark-all-read", async () => {
    const req = new NextRequest("http://localhost:3000/api/notifications/mark-all-read", {
      method: "POST",
      headers: { origin: "https://evil.example.com", host: "localhost:3000" },
    });
    const res = await MarkAllReadRoute.POST(req);
    expect(res.status).toBe(403);
  });
});
