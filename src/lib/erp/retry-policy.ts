import { ERPIntegrationError } from "@/types/erp/errors";

export interface RetryPolicyOptions {
  maxRetries?: number; // Default: 3
  baseDelayMs?: number; // Default: 300ms
  maxDelayMs?: number; // Default: 5000ms
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

/**
 * Calculates exponential backoff with full jitter.
 */
export function calculateBackoffWithJitter(
  attempt: number,
  baseDelayMs = 300,
  maxDelayMs = 5000,
  retryAfterSeconds?: number
): number {
  if (retryAfterSeconds && retryAfterSeconds > 0) {
    return Math.min(maxDelayMs, retryAfterSeconds * 1000);
  }

  const exponentialDelay = baseDelayMs * Math.pow(2, attempt);
  const boundedDelay = Math.min(maxDelayMs, exponentialDelay);
  // Full jitter: uniformly random between 50% and 100% of the bounded delay
  const jitterFactor = 0.5 + Math.random() * 0.5;
  return Math.round(boundedDelay * jitterFactor);
}

export const calculateBackoffDelay = calculateBackoffWithJitter;

/**
 * Executes an async operation with bounded exponential backoff retry.
 * Only errors classified as transient (e.g. TIMEOUT, NETWORK_ERROR, RATE_LIMITED) are retried.
 */
export async function executeWithRetry<T>(
  action: (attempt: number) => Promise<T>,
  options: RetryPolicyOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 300;
  const maxDelayMs = options.maxDelayMs ?? 5000;

  let attempt = 0;

  while (true) {
    try {
      return await action(attempt);
    } catch (err: unknown) {
      attempt++;

      const isTransient =
        err instanceof ERPIntegrationError
          ? err.isTransient
          : (err as any)?.isTransient ?? false;

      if (!isTransient || attempt > maxRetries) {
        throw err;
      }

      const retryAfterSec = err instanceof ERPIntegrationError ? err.retryAfterSeconds : undefined;
      const delayMs = calculateBackoffWithJitter(attempt, baseDelayMs, maxDelayMs, retryAfterSec);

      if (options.onRetry) {
        options.onRetry(attempt, delayMs, err);
      }

      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
