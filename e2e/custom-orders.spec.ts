import { test, expect } from "@playwright/test";

test.describe("Phase 9: Custom Order & Degraded Mode E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });

  test("1. Unauthenticated user is redirected from /custom-orders and /custom-orders/new to /login", async ({
    page,
  }) => {
    await page.goto("/custom-orders");
    await expect(page).toHaveURL(/.*\/login/);

    await page.goto("/custom-orders/new");
    await expect(page).toHaveURL(/.*\/login/);
  });

  test("2. Desktop: ERP status banner, custom order creation, approval, and list verification", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/custom-orders");
    await expect(
      page.getByRole("heading", { name: "Custom Orders & Degraded Mode" })
    ).toBeVisible();
    await expect(page.getByTestId("erp-operational-banner")).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: /New Custom Order/i }).click();
    await page.waitForURL("**/custom-orders/new");
    await expect(page.getByRole("heading", { name: "Create Custom Order" })).toBeVisible();

    const dealershipSelect = page.locator("#custom-dealership");
    await expect(dealershipSelect.locator("option")).not.toHaveCount(1, { timeout: 10000 });
    const firstOpt = await dealershipSelect.locator("option").nth(1).getAttribute("value");
    if (firstOpt) {
      await dealershipSelect.selectOption(firstOpt);
    }

    await page.locator("#custom-title").fill("Custom 50kg Export Sack");
    await page.locator("#custom-description").fill("Non-standard export packaging requirement");
    await page.locator("#custom-specs").fill("Double-layered laminated sack with custom stencil");
    await page.locator("#custom-qty").fill("25");
    await page.locator("#custom-unit").fill("Sack");
    await page.locator("#custom-ref-sku").fill("SKU-RICE-25KG");

    await page.getByRole("button", { name: /Submit Custom Order/i }).click();
    await page.waitForURL(/.*\/custom-orders\/.+/, { timeout: 15000 });

    const heading = page.getByRole("heading", { name: /^CUS-/ });
    await expect(heading).toBeVisible({ timeout: 10000 });
    const createdNumber = (await heading.textContent())?.trim() || "";
    await expect(page.getByText("Custom 50kg Export Sack")).toBeVisible();
    await expect(page.getByText("Audit & Status Timeline")).toBeVisible();

    // Approve as Admin
    await page.getByRole("button", { name: /Approve/i }).click();
    await expect(page.getByText("Approved").first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/ERP Capability Notice/i)).toBeVisible();

    // Verify in list
    await page.goto("/custom-orders");
    if (createdNumber) {
      await page.getByPlaceholder("Search custom order #, title, or dealership...").fill(createdNumber);
      await expect(
        page.locator(`a:visible:has-text("${createdNumber}")`).first()
      ).toBeVisible({ timeout: 10000 });
    }
  });

  test("3. Mobile Viewport: responsive custom order creation and detail view", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/custom-orders/new");
    await expect(page.getByRole("heading", { name: "Create Custom Order" })).toBeVisible();

    const dealershipSelect = page.locator("#custom-dealership");
    await expect(dealershipSelect.locator("option")).not.toHaveCount(1, { timeout: 10000 });
    const firstOpt = await dealershipSelect.locator("option").nth(1).getAttribute("value");
    if (firstOpt) {
      await dealershipSelect.selectOption(firstOpt);
    }

    await page.locator("#custom-title").fill("Mobile Custom Order");
    await page.locator("#custom-description").fill("Special mobile field request");
    await page.locator("#custom-specs").fill("Custom carton labeling");
    await page.getByRole("button", { name: /Submit Custom Order/i }).click();
    await page.waitForURL(/.*\/custom-orders\/.+/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /^CUS-/ })).toBeVisible();
  });
});
