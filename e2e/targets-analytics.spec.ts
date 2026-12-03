import { test, expect } from "@playwright/test";

test.describe("Phase 12 — Targets & Analytics Routes & Security", () => {
  test("protects /api/targets and /api/analytics/* from unauthenticated access", async ({ request }) => {
    const targetsRes = await request.get("/api/targets");
    expect(targetsRes.status()).toBe(401);

    const overviewRes = await request.get("/api/analytics/overview");
    expect(overviewRes.status()).toBe(401);

    const visitsRes = await request.get("/api/analytics/visits");
    expect(visitsRes.status()).toBe(401);

    const productsRes = await request.get("/api/analytics/products");
    expect(productsRes.status()).toBe(401);
  });

  test("redirects unauthenticated browser visits to /targets and /analytics cleanly to /login", async ({ page }) => {
    await page.goto("/targets");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/analytics");
    await expect(page).toHaveURL(/\/login/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/analytics/sales");
    await expect(page).toHaveURL(/\/login/);
  });
});
