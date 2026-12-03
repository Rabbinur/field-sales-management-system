import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { validateExternalHttpUrl } from "@/lib/security/url-validator";
import { InMemoryRateLimiter } from "@/lib/auth/rate-limiter";
import {
  DEV_DEFAULT_SESSION_SECRET,
  validateProductionEnv,
} from "@/lib/config/env";
import { encryptCredentials } from "@/lib/erp/crypto";
import { proxy } from "@/proxy";

describe("Phase 15: Security Hardening Regression Suite", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("blocks SSRF private/metadata URLs, unsafe schemes, and embedded credentials", () => {
    const blocked = [
      "http://169.254.169.254/latest/meta-data/",
      "http://127.0.0.1:27017/admin",
      "https://10.0.0.5/erp",
      "https://192.168.1.10/erp",
      "https://localhost/erp",
      "javascript:alert(1)",
      "file:///etc/passwd",
      "https://user:pass@erp.example.com/api",
    ];

    for (const url of blocked) {
      expect(validateExternalHttpUrl(url, { isProduction: true }).valid).toBe(false);
    }

    expect(
      validateExternalHttpUrl("http://erp.example.com/api", { isProduction: true }).valid
    ).toBe(false);
    expect(
      validateExternalHttpUrl("https://erp.example.com/api", { isProduction: true }).valid
    ).toBe(true);
    expect(
      validateExternalHttpUrl("https://mock-erp.internal/api/v1", {
        allowInternalMock: true,
        isProduction: true,
      }).valid
    ).toBe(true);
  });

  it("bounds InMemoryRateLimiter capacity to prevent memory exhaustion", () => {
    const limiter = new InMemoryRateLimiter(2, 60_000, 3);
    expect(limiter.check("ip-1").allowed).toBe(true);
    expect(limiter.check("ip-1").allowed).toBe(true);
    expect(limiter.check("ip-1").allowed).toBe(false);

    limiter.check("ip-2");
    limiter.check("ip-3");
    limiter.check("ip-4");
    expect(limiter.check("ip-4").allowed).toBe(true);
  });

  it("enforces global CSRF Origin check and payload size limits in proxy()", () => {
    const crossSiteReq = new NextRequest("https://app.example.com/api/orders", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://attacker.evil.com",
      },
    });
    const crossSiteRes = proxy(crossSiteReq);
    expect(crossSiteRes.status).toBe(403);

    const oversizedReq = new NextRequest("https://app.example.com/api/orders", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://app.example.com",
        "content-length": String(5 * 1024 * 1024),
      },
    });
    const oversizedRes = proxy(oversizedReq);
    expect(oversizedRes.status).toBe(413);

    const validReq = new NextRequest("https://app.example.com/api/orders", {
      method: "POST",
      headers: {
        host: "app.example.com",
        origin: "https://app.example.com",
        "content-length": "256",
      },
    });
    const validRes = proxy(validReq);
    expect(validRes.status).toBe(200);
  });

  it("enforces rate limiting in proxy() when NODE_ENV is production", () => {
    vi.stubEnv("NODE_ENV", "production");
    let blockedStatus = 0;

    for (let i = 0; i < 65; i++) {
      const req = new NextRequest("https://app.example.com/api/test-rate-limit", {
        method: "POST",
        headers: {
          host: "app.example.com",
          origin: "https://app.example.com",
          "x-forwarded-for": "203.0.113.99",
        },
      });
      const res = proxy(req);
      if (res.status === 429) {
        blockedStatus = res.status;
        expect(res.headers.get("Retry-After")).toBeTruthy();
        break;
      }
    }

    expect(blockedStatus).toBe(429);
  });

  it("fails closed in production if ERP_ENCRYPTION_KEY is missing or dev default", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("ERP_ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "");

    expect(() => encryptCredentials({ apiKey: "secret-key" })).toThrow(
      "ERP_ENCRYPTION_KEY must be explicitly configured in production."
    );
  });

  it("validates production environment configuration without exposing defaults", () => {
    const bad = validateProductionEnv({
      NODE_ENV: "production",
      SESSION_SECRET: DEV_DEFAULT_SESSION_SECRET,
      MONGODB_URI: "mongodb://localhost:27017/field_sales_db",
      ERP_ENCRYPTION_KEY: "",
    });
    expect(bad.valid).toBe(false);
    expect(bad.issues).toHaveLength(3);

    const good = validateProductionEnv({
      NODE_ENV: "production",
      SESSION_SECRET: "a".repeat(48),
      MONGODB_URI: "mongodb+srv://cluster.example.mongodb.net/fsms",
      ERP_ENCRYPTION_KEY: "b".repeat(64),
    });
    expect(good.valid).toBe(true);
    expect(good.issues).toHaveLength(0);
  });
});
