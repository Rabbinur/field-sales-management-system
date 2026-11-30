import { describe, it, expect, beforeEach, vi } from "vitest";
import { encryptCredentials, decryptCredentials, redactSensitiveData } from "@/lib/erp/crypto";
import { CircuitBreaker, circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { executeWithRetry, calculateBackoffDelay } from "@/lib/erp/retry-policy";
import { ERPIntegrationError } from "@/types/erp/errors";

describe("Phase 5: ERP Crypto & Resilience Foundation", () => {
  describe("Cryptographic Credential Security (AES-256-GCM)", () => {
    it("successfully encrypts and decrypts sensitive credential records", () => {
      const original = {
        apiKey: "erp_api_key_live_9948271048",
        secretKey: "sec_live_99812739481237192837198273",
      };

      const encrypted = encryptCredentials(original);
      expect(encrypted).toHaveProperty("ciphertext");
      expect(encrypted).toHaveProperty("iv");
      expect(encrypted).toHaveProperty("authTag");
      expect(encrypted.ciphertext).not.toContain(original.apiKey);
      expect(encrypted.ciphertext).not.toContain(original.secretKey);

      const decrypted = decryptCredentials(encrypted);
      expect(decrypted).toEqual(original);
    });

    it("rejects corrupted ciphertext or tampered auth tags", () => {
      const encrypted = encryptCredentials({ apiKey: "valid-key" });
      const tampered = { ...encrypted, authTag: "00000000000000000000000000000000" };

      expect(() => decryptCredentials(tampered)).toThrow();
    });

    it("redacts sensitive fields recursively from logs and API payloads", () => {
      const payload = {
        name: "Standard Order",
        apiKey: "SUPER_SECRET_KEY",
        nested: {
          secretKey: "TOP_SECRET",
          password: "MyPassword123",
          token: "eyJhbGciOi...",
          safeField: "safe-value",
        },
      };

      const redacted = redactSensitiveData(payload);
      expect(redacted.apiKey).toBe("[REDACTED]");
      expect(redacted.nested.secretKey).toBe("[REDACTED]");
      expect(redacted.nested.password).toBe("[REDACTED]");
      expect(redacted.nested.token).toBe("[REDACTED]");
      expect(redacted.nested.safeField).toBe("safe-value");
      expect(redacted.name).toBe("Standard Order");
    });
  });

  describe("Circuit Breaker State Machine & Partition Isolation", () => {
    beforeEach(() => {
      circuitBreakerRegistry.clear();
    });

    it("transitions from CLOSED to OPEN after failure threshold is breached", async () => {
      const breaker = new CircuitBreaker({
        businessId: "biz-1",
        providerType: "MOCK",
        failureThreshold: 3,
        resetTimeoutMs: 100,
      });

      expect(breaker.getStatus().state).toBe("CLOSED");

      // 3 failures to trip breaker
      for (let i = 0; i < 3; i++) {
        await expect(
          breaker.execute(async () => {
            throw new ERPIntegrationError({
              message: "Simulated upstream 503",
              category: "PROVIDER_UNAVAILABLE",
              statusCode: 503,
              isTransient: true,
            });
          })
        ).rejects.toThrow("Simulated upstream 503");
      }

      expect(breaker.getStatus().state).toBe("OPEN");

      // Next call should fail fast with CIRCUIT_OPEN without invoking operation
      const mockOp = vi.fn();
      await expect(breaker.execute(mockOp)).rejects.toThrow(/is OPEN/);
      expect(mockOp).not.toHaveBeenCalled();
    });

    it("transitions from OPEN to HALF_OPEN after reset timeout, then CLOSED on success", async () => {
      const breaker = new CircuitBreaker({
        businessId: "biz-1",
        providerType: "MOCK",
        failureThreshold: 1,
        resetTimeoutMs: 50,
      });

      await expect(
        breaker.execute(async () => {
          throw new ERPIntegrationError({
            message: "Transient failure",
            category: "TIMEOUT",
            statusCode: 504,
            isTransient: true,
          });
        })
      ).rejects.toThrow();

      expect(breaker.getStatus().state).toBe("OPEN");

      // Wait for reset timeout
      await new Promise((resolve) => setTimeout(resolve, 60));

      // Successful probe in HALF_OPEN should close the breaker
      const result = await breaker.execute(async () => "healthy-response");
      expect(result).toBe("healthy-response");
      expect(breaker.getStatus().state).toBe("CLOSED");
    });

    it("strictly partitions circuit breaker instances by businessId:providerType", async () => {
      const breakerA = circuitBreakerRegistry.getBreaker("biz-alpha", "MOCK");
      const breakerB = circuitBreakerRegistry.getBreaker("biz-beta", "MOCK");

      // Trip breaker for biz-alpha
      for (let i = 0; i < 5; i++) {
        await expect(
          breakerA.execute(async () => {
            throw new ERPIntegrationError({
              message: "Alpha failed",
              category: "PROVIDER_UNAVAILABLE",
              statusCode: 503,
              isTransient: true,
            });
          })
        ).rejects.toThrow();
      }

      expect(breakerA.getStatus().state).toBe("OPEN");
      // biz-beta breaker must remain unaffected in CLOSED state
      expect(breakerB.getStatus().state).toBe("CLOSED");
      const betaResult = await breakerB.execute(async () => "beta-ok");
      expect(betaResult).toBe("beta-ok");
    });
  });

  describe("Bounded Exponential Backoff with Jitter", () => {
    it("calculates exponential delay with jitter bounded by maxDelayMs", () => {
      const delay1 = calculateBackoffDelay(1, 1000, 10000);
      const delay2 = calculateBackoffDelay(2, 1000, 10000);
      const delayMax = calculateBackoffDelay(10, 1000, 10000);

      expect(delay1).toBeGreaterThanOrEqual(1000);
      expect(delay2).toBeGreaterThanOrEqual(2000);
      expect(delayMax).toBeLessThanOrEqual(10000);
    });

    it("retries transient failures and aborts immediately on non-transient errors", async () => {
      let attempts = 0;
      const retryOp = async () => {
        attempts++;
        if (attempts < 2) {
          throw new ERPIntegrationError({
            message: "Temporary 503",
            category: "PROVIDER_UNAVAILABLE",
            statusCode: 503,
            isTransient: true,
          });
        }
        return "retry-success";
      };

      const res = await executeWithRetry(retryOp, { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 50 });
      expect(res).toBe("retry-success");
      expect(attempts).toBe(2);

      // Non-transient should NOT retry
      let nonTransientAttempts = 0;
      const nonTransientOp = async () => {
        nonTransientAttempts++;
        throw new ERPIntegrationError({
          message: "Bad request",
          category: "VALIDATION_ERROR",
          statusCode: 400,
          isTransient: false,
        });
      };

      await expect(
        executeWithRetry(nonTransientOp, { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 50 })
      ).rejects.toThrow("Bad request");
      expect(nonTransientAttempts).toBe(1);
    });
  });
});
