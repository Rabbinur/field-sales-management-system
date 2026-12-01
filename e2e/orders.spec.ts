import { test, expect } from "@playwright/test";

test.describe("Phase 7: Regular Order Management E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });

  test("1. Unauthenticated user is redirected from /orders and /orders/new to /login", async ({
    page,
  }) => {
    await page.goto("/orders");
    await expect(page).toHaveURL(/.*\/login/);

    await page.goto("/orders/new");
    await expect(page).toHaveURL(/.*\/login/);
  });

  test("2. Desktop: dealership selection, catalog search, stock validation, order submission, details & list", async ({
    page,
  }) => {
    // 1. Log in as Mother Company Admin
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    // 2. Ensure catalog is initialized on /products first if needed, then go to /orders
    await page.goto("/orders");
    await expect(page.getByRole("heading", { name: "Regular Orders" })).toBeVisible();

    // 3. Navigate to /orders/new
    await page.getByRole("button", { name: /New Regular Order/i }).click();
    await page.waitForURL("**/orders/new");
    await expect(page.getByRole("heading", { name: "Create Regular Order" })).toBeVisible();

    // 4. Select authorized dealership
    const dealershipSelect = page.locator("#order-dealership-select");
    await expect(dealershipSelect).toBeVisible();
    await expect(dealershipSelect.locator("option")).not.toHaveCount(1, { timeout: 10000 });
    const firstOptionVal = await dealershipSelect.locator("option").nth(1).getAttribute("value");
    if (firstOptionVal) {
      await dealershipSelect.selectOption(firstOptionVal);
    }

    // 5. Search catalog and add a product
    const searchInput = page.getByPlaceholder("Search catalog by product name or SKU...");
    await expect(searchInput).toBeVisible();
    const firstAddBtn = page.getByRole("button", { name: /^Add$/ }).first();
    await expect(firstAddBtn).toBeVisible({ timeout: 15000 });
    await firstAddBtn.click();

    // 6. Test stock validation error with excessive quantity
    const qtyInput = page.locator("input[type='number']").first();
    await qtyInput.fill("99999");
    await page.getByRole("button", { name: /Verify ERP Prices & Stock/i }).click();
    await expect(page.getByText(/Insufficient stock/i).first()).toBeVisible({ timeout: 10000 });

    // 7. Adjust quantity to valid amount and re-verify
    await qtyInput.fill("2");
    await page.getByRole("button", { name: /Verify ERP Prices & Stock/i }).click();
    await expect(page.getByText(/ERP prices & warehouse stock verified/i)).toBeVisible({
      timeout: 10000,
    });

    // 8. Submit Order
    await page.getByRole("button", { name: /Submit Order/i }).click();
    await page.waitForURL(/.*\/orders\/.+/, { timeout: 15000 });

    // 9. Verify Order Details page
    await expect(page.getByRole("heading", { name: /^ORD-/ })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("ERP Accepted").first()).toBeVisible();
    await expect(page.getByText(/ERP-ORD-MOCK-/)).toBeVisible();
    await expect(page.getByText("Submission Timeline")).toBeVisible();

    const createdOrderNumber =
      (await page.getByRole("heading", { name: /^ORD-/ }).textContent())?.trim() || "";

    // 10. Navigate to Order List and find the created order
    await page.goto("/orders");
    await expect(page.getByRole("heading", { name: "Regular Orders" })).toBeVisible();
    if (createdOrderNumber) {
      await page.getByPlaceholder("Search order #, ERP ref, or dealership...").fill(createdOrderNumber);
      await expect(
        page.locator(`a:visible:has-text("${createdOrderNumber}")`).first()
      ).toBeVisible({ timeout: 10000 });
    }
  });

  test("3. Mobile Viewport: responsive order creation and submission", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/orders/new");
    await expect(page.getByRole("heading", { name: "Create Regular Order" })).toBeVisible();

    const dealershipSelect = page.locator("#order-dealership-select");
    await expect(dealershipSelect.locator("option")).not.toHaveCount(1, { timeout: 10000 });
    const firstOptionVal = await dealershipSelect.locator("option").nth(1).getAttribute("value");
    if (firstOptionVal) {
      await dealershipSelect.selectOption(firstOptionVal);
    }

    const firstAddBtn = page.getByRole("button", { name: /^Add$/ }).first();
    await expect(firstAddBtn).toBeVisible({ timeout: 15000 });
    await firstAddBtn.click();

    await page.getByRole("button", { name: /Submit Order/i }).click();
    await page.waitForURL(/.*\/orders\/.+/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /^ORD-/ })).toBeVisible();
  });
});
