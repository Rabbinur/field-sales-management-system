import { ERPIntegrationError } from "@/types/erp/errors";

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerOptions {
  businessId?: string;
  providerType?: string;
  failureThreshold?: number; // Consecutive failures before opening (default: 5)
  resetTimeoutMs?: number; // Duration to remain OPEN before HALF_OPEN probe (default: 30000ms)
}

export interface CircuitBreakerMetrics {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  lastFailureAt?: Date | null;
  lastSuccessAt?: Date | null;
  openedAt?: Date | null;
}

/**
 * Concurrency-safe Circuit Breaker for remote ERP communication.
 *
 * NOTE: This is an in-memory implementation appropriate for single-instance or node-scoped
 * circuit breaking. For multi-instance horizontal scaling, state can be synchronized
 * via a distributed cache (e.g., Redis).
 */
export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failureCount = 0;
  private successCount = 0;
  private lastFailureAt: Date | null = null;
  private lastSuccessAt: Date | null = null;
  private openedAt: Date | null = null;
  private halfOpenProbeInFlight = false;

  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;

  constructor(options: CircuitBreakerOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? 5;
    this.resetTimeoutMs = options.resetTimeoutMs ?? 30000;
  }

  public getState(): CircuitState {
    this.evaluateState();
    return this.state;
  }

  public getStatus(): { state: CircuitState; failureCount: number } {
    this.evaluateState();
    return {
      state: this.state,
      failureCount: this.failureCount,
    };
  }

  public getMetrics(): CircuitBreakerMetrics {
    this.evaluateState();
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureAt: this.lastFailureAt,
      lastSuccessAt: this.lastSuccessAt,
      openedAt: this.openedAt,
    };
  }

  public reset(): void {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.openedAt = null;
    this.halfOpenProbeInFlight = false;
  }

  private evaluateState(): void {
    if (this.state === "OPEN" && this.openedAt) {
      const elapsed = Date.now() - this.openedAt.getTime();
      if (elapsed >= this.resetTimeoutMs) {
        this.state = "HALF_OPEN";
        this.halfOpenProbeInFlight = false;
      }
    }
  }

  public async execute<T>(action: () => Promise<T>): Promise<T> {
    this.evaluateState();

    if (this.state === "OPEN") {
      throw new ERPIntegrationError({
        message: `Circuit breaker is OPEN. Fast-failing ERP requests. Will probe again in ${Math.max(
          1,
          Math.round((this.resetTimeoutMs - (Date.now() - (this.openedAt?.getTime() || 0))) / 1000)
        )}s.`,
        category: "CIRCUIT_OPEN",
        statusCode: 503,
        isTransient: false,
      });
    }

    if (this.state === "HALF_OPEN") {
      if (this.halfOpenProbeInFlight) {
        // Concurrency protection: Only 1 probe allowed at a time in HALF_OPEN
        throw new ERPIntegrationError({
          message: "Circuit breaker is in HALF_OPEN trial. Another test request is currently probing ERP availability.",
          category: "CIRCUIT_OPEN",
          statusCode: 503,
          isTransient: true,
        });
      }
      this.halfOpenProbeInFlight = true;
    }

    try {
      const result = await action();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure(err);
      throw err;
    } finally {
      if (this.state === "HALF_OPEN") {
        this.halfOpenProbeInFlight = false;
      }
    }
  }

  public recordSuccess(): void {
    this.lastSuccessAt = new Date();
    this.successCount++;
    this.failureCount = 0;
    this.state = "CLOSED";
    this.openedAt = null;
    this.halfOpenProbeInFlight = false;
  }

  public recordFailure(err?: unknown): void {
    void err;
    this.lastFailureAt = new Date();
    this.failureCount++;

    if (this.state === "HALF_OPEN") {
      // Trial probe failed; immediately trip back to OPEN
      this.state = "OPEN";
      this.openedAt = new Date();
      this.halfOpenProbeInFlight = false;
      return;
    }

    if (this.failureCount >= this.failureThreshold) {
      this.state = "OPEN";
      this.openedAt = new Date();
    }
  }
}

/**
 * Registry ensuring circuit breaker instances are partitioned strictly per tenant & provider.
 * Key format: `${businessId}:${providerType}`
 */
class CircuitBreakerRegistry {
  private breakers = new Map<string, CircuitBreaker>();

  public getBreaker(businessId: string, providerType: string, options?: CircuitBreakerOptions): CircuitBreaker {
    const key = `${businessId.trim()}:${providerType.trim().toUpperCase()}`;
    let breaker = this.breakers.get(key);
    if (!breaker) {
      breaker = new CircuitBreaker(options);
      this.breakers.set(key, breaker);
    }
    return breaker;
  }

  public clear(): void {
    this.breakers.clear();
  }
}

export const circuitBreakerRegistry = new CircuitBreakerRegistry();
