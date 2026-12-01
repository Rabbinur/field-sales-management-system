import { ERPService } from "@/lib/erp/erp-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { ERPIntegrationError } from "@/types/erp/errors";
import { ErpOperationalStatusDTO } from "@/types/custom-orders/custom-order";

const TRANSIENT_CATEGORIES = new Set([
  "TIMEOUT",
  "NETWORK_ERROR",
  "PROVIDER_UNAVAILABLE",
  "CIRCUIT_OPEN",
  "RATE_LIMITED",
]);

/**
 * Strictly distinguishes transient ERP unavailability from permanent validation,
 * authentication, or business-rule rejections.
 */
export function isTransientErpFailure(err: unknown): boolean {
  if (err instanceof ERPIntegrationError) {
    return TRANSIENT_CATEGORIES.has(err.category) || err.isTransient === true;
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes("timeout") ||
      msg.includes("timed out") ||
      msg.includes("econnrefused") ||
      msg.includes("econnreset") ||
      msg.includes("enotfound") ||
      msg.includes("network") ||
      msg.includes("unavailable") ||
      msg.includes("circuit breaker is open")
    );
  }
  return false;
}

/**
 * Checks safe ERP operational status for a tenant without exposing credentials or secrets.
 */
export async function getErpOperationalStatus(
  businessId: string,
  dealershipId?: string
): Promise<ErpOperationalStatusDTO> {
  const checkedAt = new Date().toISOString();
  try {
    const config = await ERPService.getConfig(businessId, dealershipId);
    const provider = await ERPService.getProvider(businessId, dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(businessId, provider.providerType);
    const breakerState = breaker.getState();

    const supportsCustomOrders =
      typeof (provider as unknown as Record<string, unknown>).submitCustomOrder === "function";

    if (breakerState === "OPEN") {
      return {
        operationalState: "UNAVAILABLE",
        circuitBreakerState: breakerState,
        providerType: config.providerType,
        isMock: config.isMock,
        supportsCustomOrders,
        checkedAt,
        message: "ERP circuit breaker is OPEN. Requests will be captured locally in degraded mode.",
      };
    }

    const health = await breaker.execute(() =>
      provider.checkHealth({
        businessId,
        dealershipId,
        correlationId: `erp-status-${Date.now()}`,
      })
    );

    const operationalState =
      health.status === "CONNECTED"
        ? breakerState === "HALF_OPEN"
          ? "DEGRADED"
          : "AVAILABLE"
        : health.status === "DEGRADED"
        ? "DEGRADED"
        : "UNAVAILABLE";

    return {
      operationalState,
      circuitBreakerState: breaker.getState(),
      providerType: config.providerType,
      isMock: config.isMock,
      supportsCustomOrders,
      checkedAt,
      message:
        operationalState === "AVAILABLE"
          ? "ERP gateway is operational."
          : "ERP gateway is degraded. Local capture fallback is active.",
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "ERP health probe failed.";
    return {
      operationalState: "UNAVAILABLE",
      circuitBreakerState: "OPEN",
      providerType: "MOCK",
      isMock: true,
      supportsCustomOrders: false,
      checkedAt,
      message: `ERP is temporarily unavailable (${message}). Local degraded-mode capture is active.`,
    };
  }
}
