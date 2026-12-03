import { test, expect } from "@playwright/test";

test.describe("Phase 15 — Security Headers, Cache-Control & CSRF Enforcement", () => {
  test("sets required security headers and CSP on HTML pages", async ({ request }) => {
    const res = await request.get("/login");
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("sets Cache-Control: no-store and blocks cross-origin mutations on /api/*", async ({
    request,
  }) => {
    const getRes = await request.get("/api/system/performance");
    expect(getRes.status()).toBe(401);
    expect(getRes.headers()["cache-control"]).toContain("no-store");

    const csrfRes = await request.post("/api/auth/login", {
      headers: {
        origin: "https://evil-attacker.example",
      },
      data: {
        email: "sr@field-sales.test",
        password: "invalid",
      },
    });
    expect(csrfRes.status()).toBe(403);
  });
});
