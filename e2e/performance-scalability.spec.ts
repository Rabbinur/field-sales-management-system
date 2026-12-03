import { test, expect } from "@playwright/test";

test.describe("Phase 14 — Performance & Scalability Observability & Route Health", () => {
  test("protects /api/system/performance from unauthenticated access", async ({ request }) => {
    const res = await request.get("/api/system/performance");
    expect(res.status()).toBe(401);
  });

  test("renders /login quickly with zero console or page errors", async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    const start = Date.now();
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const elapsedMs = Date.now() - start;

    await expect(page.locator("form")).toBeVisible();
    expect(elapsedMs).toBeLessThan(10_000);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("redirects protected routes cleanly without server errors", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/products");
    await expect(page).toHaveURL(/\/login/);
  });
});
