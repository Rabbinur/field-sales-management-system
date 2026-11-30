import { test, expect } from "@playwright/test";

test.describe("Phase 5: ERP Integration & Mock Provider E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });

  test("1. Unauthenticated user is redirected from /settings/erp to /login", async ({ page }) => {
    await page.goto("/settings/erp");
    await expect(page).toHaveURL(/.*\/login/);
    await expect(page.getByText("Sign In to Operations")).toBeVisible();
  });

  test("2. Mother Company Admin: navigates from settings to ERP dashboard, tests connection and views outbox", async ({
    page,
  }) => {
    // 1. Log in as Mother Company Admin
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    // 2. Navigate to /settings
    await page.goto("/settings");
    await expect(page.getByText("Platform Settings & Governance")).toBeVisible();
    await expect(page.getByRole("heading", { name: "ERP Integration", exact: true })).toBeVisible();

    // 3. Open ERP Integration view
    await page.getByText("Manage ERP Gateway").click();
    await page.waitForURL("**/settings/erp");

    // 4. Verify Header and Badges
    await expect(page.getByText("Enterprise ERP Integration")).toBeVisible();
    await expect(page.getByText("MOCK ERP ACTIVE")).toBeVisible();

    // 5. Verify Circuit Breaker and Provider Details
    await expect(page.getByText("MOCK Provider")).toBeVisible();
    await expect(page.getByText("CLOSED (Operational)")).toBeVisible();

    // 6. Test Connection Live Probe
    const testConnBtn = page.getByRole("button", { name: "Test Connection" });
    await expect(testConnBtn).toBeVisible();
    await testConnBtn.click();
    await expect(page.getByText(/Gateway reached successfully/i)).toBeVisible({ timeout: 10000 });

    // 7. Verify Integration Capabilities Card
    await expect(page.getByText("Integration Capabilities & Contracts")).toBeVisible();
    await expect(page.getByText("Product Catalog Master")).toBeVisible();
    await expect(page.getByText("Customer & Credit Master")).toBeVisible();
    await expect(page.getByText("Pricing Engine Contract")).toBeVisible();
    await expect(page.getByText("Warehouse Stock Availability")).toBeVisible();
    await expect(page.getByText("Real-Time Order Submission")).toBeVisible();

    // 8. Verify Outbox Queue and Process Button
    await expect(page.getByRole("heading", { name: "Durable Outbox Queue" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Process Outbox" })).toBeVisible();

    // 9. Verify Gateway Settings Form
    await expect(page.getByRole("heading", { name: "Gateway & Connection Settings" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save Settings" })).toBeVisible();
  });
});
