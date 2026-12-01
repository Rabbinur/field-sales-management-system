import { test, expect } from "@playwright/test";

test.describe("Phase 6: Product & Catalog Management E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });

  test("1. Unauthenticated user is redirected from /products to /login", async ({ page }) => {
    await page.goto("/products");
    await expect(page).toHaveURL(/.*\/login/);
    await expect(page.getByText("Sign In to Operations")).toBeVisible();
  });

  test("2. Admin: views catalog, searches, filters, inspects live stock details and triggers sync", async ({
    page,
  }) => {
    // 1. Log in as Mother Company Admin
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    // 2. Navigate to /products
    await page.goto("/products");
    await expect(page).toHaveURL(/.*\/products/);

    // 3. Verify Header and Badges
    await expect(page.getByRole("heading", { name: "Product Catalog" })).toBeVisible();
    await expect(page.getByText("MOCK ERP ACTIVE")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sync from ERP" })).toBeVisible();

    // 4. Verify Catalog Sync Status Banner
    await expect(page.getByText(/Authority:/i)).toBeVisible();
    await expect(page.getByText("MOCK ERP", { exact: true })).toBeVisible();

    // 5. Verify Filter Bar and Search
    const searchInput = page.getByPlaceholder("Search by name, SKU, or description...");
    await expect(searchInput).toBeVisible();

    // 6. Test Category Filter Pills (if categories available)
    const allCatBtn = page.getByRole("button", { name: /All Categories/i });
    await expect(allCatBtn).toBeVisible();

    // 7. Verify Product Cards are rendered
    const productCards = page.locator(".group.relative.rounded-xl.border");
    await expect(productCards.first()).toBeVisible({ timeout: 15000 });

    // 8. Test Search Filter
    await searchInput.fill("Oil");
    await page.waitForTimeout(500); // Allow query to debounce/update
    await expect(page.getByText(/Oil/i).first()).toBeVisible();

    // Clear search
    await searchInput.fill("");
    await page.waitForTimeout(500);

    // 9. Open Product Detail Drawer
    await productCards.first().click();
    await expect(page.getByText("Real-Time ERP Inventory")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("Available Stock")).toBeVisible();
    await expect(page.getByText("Authority & Integration Metadata")).toBeVisible();

    // Close Detail Drawer
    const closeBtn = page.getByRole("button", { name: "Close" }).first();
    await closeBtn.click();
    await expect(page.getByText("Real-Time ERP Inventory")).not.toBeVisible();

    // 10. Test Manual Sync Button Trigger
    const syncBtn = page.getByRole("button", { name: "Sync from ERP" });
    await syncBtn.click();
    await expect(
      page.getByText(/Catalog synchronized successfully/i)
    ).toBeVisible({ timeout: 15000 });
  });

  test("3. Mobile Viewport: responsive layout, card interactions and drawer", async ({
    page,
  }) => {
    // Mobile Viewport (iPhone SE)
    await page.setViewportSize({ width: 375, height: 667 });

    // Log in
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    // Open /products
    await page.goto("/products");
    await expect(page.getByRole("heading", { name: "Product Catalog" })).toBeVisible();

    // Verify search and cards render responsively
    const searchInput = page.getByPlaceholder("Search by name, SKU, or description...");
    await expect(searchInput).toBeVisible();

    const productCards = page.locator(".group.relative.rounded-xl.border");
    await expect(productCards.first()).toBeVisible({ timeout: 15000 });

    // Open Drawer on Mobile
    await productCards.first().click();
    await expect(page.getByText("Real-Time ERP Inventory")).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Close" }).first().click();
  });
});
