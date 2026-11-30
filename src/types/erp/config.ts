export type ERPProviderType = "MOCK" | "MOTHER_ERP";

export type ERPEnvironment = "MOCK" | "SANDBOX" | "PRODUCTION";

export type ERPConnectionStatus = "CONNECTED" | "DEGRADED" | "DISCONNECTED" | "ERROR";

export type ERPCapability = "PRODUCTS" | "CUSTOMERS" | "PRICING" | "STOCK" | "ORDERS";

export interface ERPConfigDTO {
  businessId: string;
  dealershipId?: string;
  providerType: ERPProviderType;
  baseUrl: string;
  syncIntervalMinutes: number;
  syncProductsEnabled: boolean;
  syncCustomersEnabled: boolean;
  syncPricesEnabled: boolean;
  syncStockEnabled: boolean;
  realtimeOrdersEnabled: boolean;
  isMock: boolean;
  lastSyncAt?: string | null;
  lastHealthCheckAt?: string | null;
  circuitBreakerState: string;
  hasCredentials: boolean;
}

export type OutboxEventState = "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "DEAD_LETTER";

export interface OutboxEventDTO {
  eventId: string;
  idempotencyKey: string;
  businessId: string;
  dealershipId: string;
  eventType: string;
  payload: Record<string, unknown>;
  status: OutboxEventState;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: string;
  lastError?: {
    message: string;
    category: string;
    timestamp: string;
  } | null;
  response?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface OutboxSummaryDTO {
  pending: number;
  processing: number;
  succeeded: number;
  failed: number;
  deadLetter: number;
  total: number;
}
