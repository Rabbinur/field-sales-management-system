import { test, expect } from "@playwright/test";

test.describe("Phase 8: Pre-Order Management E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });

  test("1. Unauthenticated user is redirected from /pre-orders and /pre-orders/new to /login", async ({
    page,
  }) => {
    await page.goto("/pre-orders");
    await expect(page).toHaveURL(/.*\/login/);

    await page.goto("/pre-orders/new");
    await expect(page).toHaveURL(/.*\/login/);
  });

  test("2. Desktop: create draft pre-order, submit, confirm as Admin, and verify in list", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/pre-orders");
    await expect(page.getByRole("heading", { name: "Pre-Orders" })).toBeVisible();

    await page.getByRole("button", { name: /New Pre-Order/i }).click();
    await page.waitForURL("**/pre-orders/new");
    await expect(page.getByRole("heading", { name: "Create Pre-Order" })).toBeVisible();

    const dealershipSelect = page.locator("#pre-order-dealership");
    await expect(dealershipSelect.locator("option")).not.toHaveCount(1, { timeout: 10000 });
    const firstOptionVal = await dealershipSelect.locator("option").nth(1).getAttribute("value");
    if (firstOptionVal) {
      await dealershipSelect.selectOption(firstOptionVal);
    }

    const firstAddBtn = page.getByRole("button", { name: /^Add$/ }).first();
    await expect(firstAddBtn).toBeVisible({ timeout: 15000 });
    await firstAddBtn.click();

    // Save as Draft first
    await page.getByRole("button", { name: /Save Draft/i }).click();
    await page.waitForURL(/.*\/pre-orders\/.+/, { timeout: 15000 });

    const preOrderHeading = page.getByRole("heading", { name: /^PRE-/ });
    await expect(preOrderHeading).toBeVisible({ timeout: 10000 });
    const createdNumber = (await preOrderHeading.textContent())?.trim() || "";
    await expect(page.getByText("Draft").first()).toBeVisible();
    await expect(page.getByText(/NOT_APPLICABLE/)).toBeVisible();

    // Submit Draft
    await page.getByRole("button", { name: /Submit Pre-Order/i }).click();
    await expect(page.getByText("Submitted").first()).toBeVisible({ timeout: 10000 });

    // Confirm Pre-Order as Admin
    await page.getByRole("button", { name: /Confirm Pre-Order/i }).click();
    await expect(page.getByText("Confirmed").first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("Status History")).toBeVisible();

    // Verify in list
    await page.goto("/pre-orders");
    await expect(page.getByRole("heading", { name: "Pre-Orders" })).toBeVisible();
    if (createdNumber) {
      await page.getByPlaceholder("Search pre-order # or dealership...").fill(createdNumber);
      await expect(
        page.locator(`a:visible:has-text("${createdNumber}")`).first()
      ).toBeVisible({ timeout: 10000 });
    }
  });

  test("3. Mobile Viewport: create and submit pre-order directly", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/pre-orders/new");
    await expect(page.getByRole("heading", { name: "Create Pre-Order" })).toBeVisible();

    const dealershipSelect = page.locator("#pre-order-dealership");
    await expect(dealershipSelect.locator("option")).not.toHaveCount(1, { timeout: 10000 });
    const firstOptionVal = await dealershipSelect.locator("option").nth(1).getAttribute("value");
    if (firstOptionVal) {
      await dealershipSelect.selectOption(firstOptionVal);
    }

    const firstAddBtn = page.getByRole("button", { name: /^Add$/ }).first();
    await expect(firstAddBtn).toBeVisible({ timeout: 15000 });
    await firstAddBtn.click();

    await page.getByRole("button", { name: /Submit Pre-Order/i }).click();
    await page.waitForURL(/.*\/pre-orders\/.+/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /^PRE-/ })).toBeVisible();
  });
});
