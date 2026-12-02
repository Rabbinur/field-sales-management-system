import { test, expect } from "@playwright/test";

test.describe("Phase 10: Automatic Reconciliation E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });

  test("1. Unauthenticated user is redirected from /reconciliation to /login", async ({ page }) => {
    await page.goto("/reconciliation");
    await expect(page).toHaveURL(/.*\/login/);
  });

  test("2. Desktop: Admin opens /reconciliation, views metrics, filters, and runs reconciliation", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/reconciliation");
    await expect(page.getByRole("heading", { name: "Automatic Reconciliation" })).toBeVisible();
    await expect(page.getByText("Last Run Checked")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("Auto-Resolved").first()).toBeVisible();
    await expect(page.getByText("Manual Review Required").first()).toBeVisible();

    const runBtn = page.getByRole("button", { name: /Run Reconciliation/i });
    await expect(runBtn).toBeVisible();
    await runBtn.click();
    await expect(page.getByText(/Run RUN-/)).toBeVisible({ timeout: 15000 });

    // Filter controls work
    await page.getByLabel("Filter by status").selectOption("AUTO_RESOLVED");
    await page.getByLabel("Filter by status").selectOption("ALL");
  });

  test("3. Mobile Viewport: responsive reconciliation dashboard", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/reconciliation");
    await expect(page.getByRole("heading", { name: "Automatic Reconciliation" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Run Reconciliation/i })).toBeVisible();
  });
});
