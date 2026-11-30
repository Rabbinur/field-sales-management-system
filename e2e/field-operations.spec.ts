import { test, expect } from "@playwright/test";

test.describe("Phase 4: Field Operations & Mobile SR E2E", () => {
  test.beforeEach(async () => {
    test.setTimeout(60000);
  });
  test("1. Unauthenticated user is redirected from field operations and SR routes to /login", async ({
    page,
  }) => {
    await page.goto("/field-operations");
    await expect(page).toHaveURL(/.*\/login/);
    await expect(page.getByText("Sign In to Operations")).toBeVisible();

    await page.goto("/outlets");
    await expect(page).toHaveURL(/.*\/login/);

    await page.goto("/sr/home");
    await expect(page).toHaveURL(/.*\/login/);

    await page.goto("/sr/outlets");
    await expect(page).toHaveURL(/.*\/login/);
  });

  test("2. Mother Company Admin: full operations hub, multi-dealership visibility, outlet registration, tabs navigation", async ({
    page,
  }) => {
    // 1. Log in as Mother Company Admin
    await page.goto("/login");
    await page.getByText("Mother Co. Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    // 2. Navigate to /field-operations
    await page.goto("/field-operations");
    await expect(page.getByText("Field Operations & Territory Dispatch")).toBeVisible();

    // 3. Verify all 4 tabs exist
    await expect(page.getByRole("tab", { name: /Outlets/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Beats/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Routes/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Visits/i })).toBeVisible();

    // 4. Verify seeded outlets are visible in Outlets tab
    await expect(page.getByText("Al-Madina General Store")).toBeVisible();
    await expect(page.getByText("OUT-DHK-001")).toBeVisible();

    // 5. Register a new Outlet
    const registerBtn = page.getByRole("button", { name: "Register Outlet" });
    await expect(registerBtn).toBeVisible();
    await registerBtn.click();

    await expect(page.getByRole("heading", { name: "Register Retail Outlet" })).toBeVisible();

    const uniqueCode = `OUT-E2E-${Date.now().toString().slice(-4)}`;
    await page.getByPlaceholder("e.g. Al-Madina General Store").fill("E2E Super Retail Store");
    await page.getByPlaceholder("e.g. OUT-DHK-001").fill(uniqueCode);
    await page.getByPlaceholder("e.g. Mohammad Rafiq").fill("Tareq Rahman");
    await page.getByPlaceholder("e.g. +8801712345678").fill("+8801711998877");
    await page.getByPlaceholder("e.g. 142/A Mirpur Road, Dhanmondi, Dhaka").fill("House 45, Road 27, Gulshan-1, Dhaka");

    const [response] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/api/outlets") && res.request().method() === "POST"),
      page.getByTestId("submit-create-outlet").click(),
    ]);
    expect(response.status()).toBe(201);

    await expect(page.getByRole("heading", { name: "Register Retail Outlet" })).not.toBeVisible();

    // 6. Verify newly registered outlet is visible
    await expect(page.getByText("E2E Super Retail Store").first()).toBeVisible();
    await expect(page.getByText(uniqueCode).first()).toBeVisible();

    // 7. Verify search filtering
    const searchInput = page.getByPlaceholder("Search by outlet name, code, owner, phone...");
    await searchInput.fill(uniqueCode);
    await expect(page.getByText("E2E Super Retail Store")).toBeVisible();
    await searchInput.fill("");

    // 8. Navigate to Beats tab
    await page.getByRole("tab", { name: /Beats/i }).click();
    await expect(page.getByText("Dhanmondi Commercial Beat")).toBeVisible();
    await expect(page.getByText("BEAT-DHK-01")).toBeVisible();

    // 9. Navigate to Routes tab
    await page.getByRole("tab", { name: /Routes/i }).click();
    await expect(page.getByText("Dhanmondi Morning Route Loop")).toBeVisible();
    await expect(page.getByText("RT-DHK-01")).toBeVisible();
    await expect(page.getByText("Stop 1: Al-Madina Store")).toBeVisible();

    // 10. Navigate to Visits tab
    await page.getByRole("tab", { name: /Visits/i }).click();
    await expect(page.getByRole("button", { name: "Plan Field Visit" })).toBeVisible();
  });

  test("3. Sales Representative: mobile-first workflow, live check-in, outcome notes, and check-out", async ({
    page,
  }) => {
    // 1. Log in as Sales Representative
    await page.goto("/login");
    await page.getByText("Sales Representative").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();

    // 2. Verified automatic redirect to /sr/home
    await page.waitForURL("**/sr/home");

    // 3. Top bar and Welcome Banner
    await expect(page.getByText("FieldSales SR")).toBeVisible();
    await expect(page.getByText("Territory Active")).toBeVisible();
    await expect(page.getByText("Loading today's field schedule...")).not.toBeVisible();
    await expect(page.getByText("Today's Visits")).toBeVisible();

    // 4. Verify bottom navigation items
    const bottomNav = page.locator("nav");
    await expect(bottomNav.getByText("Home")).toBeVisible();
    await expect(bottomNav.getByText("Outlets")).toBeVisible();
    await expect(bottomNav.getByText("Routes")).toBeVisible();
    await expect(bottomNav.getByText("Visits")).toBeVisible();
    await expect(bottomNav.getByText("Profile")).toBeVisible();

    // 5. Navigate to /sr/outlets and initiate a field visit
    await bottomNav.getByText("Outlets").click();
    await page.waitForURL("**/sr/outlets");
    await expect(page.getByRole("heading", { name: "Outlets Directory" })).toBeVisible();
    await expect(page.getByText("Al-Madina General Store")).toBeVisible();

    // Start visit for the first available outlet
    const startVisitBtn = page.getByRole("button", { name: "Start Visit" }).first();
    await expect(startVisitBtn).toBeVisible();
    await startVisitBtn.click();

    // 6. Check in modal opens
    await expect(page.getByRole("heading", { name: "Confirm Check-In" })).toBeVisible();
    const [checkInRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/check-in") && res.request().method() === "POST"),
      page.getByRole("button", { name: "Confirm & Start Visit" }).click(),
    ]);
    expect(checkInRes.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Confirm Check-In" })).not.toBeVisible();

    // 7. Navigate back to Home to verify active in-progress state and complete the visit
    await bottomNav.getByText("Home").click();
    await page.waitForURL("**/sr/home");

    // Verify in-progress or active visit callout
    const completeBtn = page.getByRole("button", { name: "Complete Visit" }).first();
    await expect(completeBtn).toBeVisible();
    await completeBtn.click();

    // Complete Visit dialog
    await expect(page.getByRole("heading", { name: "Complete Field Visit" })).toBeVisible();
    await page.getByPlaceholder(/Retailer requested delivery/i).fill("E2E field visit completed. Stock confirmed.");
    const [checkOutRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/check-out") && res.request().method() === "POST"),
      page.getByRole("button", { name: "Finalize Check-Out" }).click(),
    ]);
    expect(checkOutRes.status()).toBe(200);

    // 8. Verify completed status appears
    await expect(page.getByText(/Done in|COMPLETED/i).first()).toBeVisible();

    // 9. Navigate to /sr/routes via bottom nav
    await bottomNav.getByText("Routes").click();
    await page.waitForURL("**/sr/routes");
    await expect(page.getByText("Assigned Routes & Beats")).toBeVisible();
    await expect(page.getByText("Dhanmondi Morning Route Loop")).toBeVisible();

    // 10. Navigate to /sr/profile via bottom nav and Sign Out
    await bottomNav.getByText("Profile").click();
    await page.waitForURL("**/sr/profile");
    await expect(page.getByText("Representative Profile")).toBeVisible();
    await expect(page.getByText("Sign Out from Device")).toBeVisible();

    await page.getByRole("button", { name: "Sign Out from Device" }).click();
    await page.waitForURL("**/login");
    await expect(page.getByText("Sign In to Operations")).toBeVisible();
  });

  test("4. Dealership Admin: scoped strictly to assigned dealership, no cross-dealership leaks", async ({
    page,
  }) => {
    // 1. Log in as Dealership Admin (dlr-1 Dhaka Central)
    await page.goto("/login");
    await page.getByText("Dealership Admin").first().click();
    await page.getByRole("button", { name: "Authenticate & Open Shell" }).click();
    await page.waitForURL("**/dashboard");

    // 2. Navigate to /field-operations
    await page.goto("/field-operations");
    await expect(page.getByText("Field Operations & Territory Dispatch")).toBeVisible();

    // 3. Must NOT see Mother Company Admin dealership switcher dropdown
    await expect(page.getByRole("combobox", { name: /Authorized Hubs/i })).not.toBeVisible();

    // 4. Dealership Admin sees Dhaka outlet (dlr-1)
    await expect(page.getByText("Al-Madina General Store")).toBeVisible();

    // 5. Dealership Admin MUST NOT see Chittagong outlet (dlr-2)
    await expect(page.getByText("Karnaphuli Provisions Store")).not.toBeVisible();
    await expect(page.getByText("OUT-CTG-001")).not.toBeVisible();
  });
});
