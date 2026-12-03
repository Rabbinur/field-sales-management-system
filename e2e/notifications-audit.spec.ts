import { test, expect } from "@playwright/test";

test.describe("Phase 13 — Notifications & Audit Logs Security & Routes", () => {
  test("protects /api/notifications and /api/audit-logs from unauthenticated access", async ({ request }) => {
    const nRes = await request.get("/api/notifications");
    expect(nRes.status()).toBe(401);

    const countRes = await request.get("/api/notifications/unread-count");
    expect(countRes.status()).toBe(401);

    const aRes = await request.get("/api/audit-logs");
    expect(aRes.status()).toBe(401);

    const sRes = await request.get("/api/audit-logs/summary");
    expect(sRes.status()).toBe(401);
  });

  test("redirects unauthenticated /notifications and /audit-logs visits cleanly to /login", async ({ page }) => {
    await page.goto("/notifications");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/audit-logs");
    await expect(page).toHaveURL(/\/login/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings/notifications");
    await expect(page).toHaveURL(/\/login/);
  });
});
