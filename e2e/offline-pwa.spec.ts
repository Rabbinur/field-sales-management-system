import { test, expect } from "@playwright/test";

test.describe("Phase 11 — Offline PWA & SR Mobile Shell", () => {
  test("serves valid PWA manifest and app icons", async ({ request }) => {
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toContain("Field Sales Pro");
    expect(manifest.start_url).toBe("/sr/home");
    expect(manifest.display).toBe("standalone");
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const iconRes = await request.get("/icons/icon-192.png");
    expect(iconRes.status()).toBe(200);
  });

  test("serves service worker script without caching /api/ routes", async ({ request }) => {
    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    const body = await swRes.text();
    expect(body).toContain("fsm-shell-v1");
    expect(body).toContain('url.pathname.startsWith("/api/")');
  });

  test("renders mobile-first /offline fallback shell cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/offline");
    await expect(page.getByText("You Are Currently Offline")).toBeVisible();
    await expect(page.getByRole("link", { name: /Open SR Offline Workspace/i })).toBeVisible();
  });

  test("sync endpoints reject unauthenticated access cleanly", async ({ request }) => {
    const bootstrapRes = await request.get("/api/sync/bootstrap");
    expect(bootstrapRes.status()).toBe(401);

    const pushRes = await request.post("/api/sync/push", { data: { operations: [] } });
    expect([401, 403]).toContain(pushRes.status());
  });
});
