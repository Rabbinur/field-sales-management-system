export type ERPErrorCategory =
  | "AUTHENTICATION_ERROR"
  | "AUTHORIZATION_ERROR"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "PROVIDER_UNAVAILABLE"
  | "CIRCUIT_OPEN"
  | "DUPLICATE_REQUEST"
  | "CONFLICT"
  | "UNKNOWN";

export class ERPIntegrationError extends Error {
  public readonly category: ERPErrorCategory;
  public readonly statusCode: number;
  public readonly isTransient: boolean;
  public readonly retryAfterSeconds?: number;
  public readonly providerType?: string;
  public readonly correlationId?: string;
  public readonly details?: unknown;

  constructor(options: {
    message: string;
    category: ERPErrorCategory;
    statusCode?: number;
    isTransient?: boolean;
    retryAfterSeconds?: number;
    providerType?: string;
    correlationId?: string;
    details?: unknown;
    cause?: unknown;
  }) {
    super(options.message);
    this.name = "ERPIntegrationError";
    this.category = options.category;
    this.statusCode = options.statusCode ?? ERPIntegrationError.getDefaultStatusCode(options.category);
    this.isTransient = options.isTransient ?? ERPIntegrationError.getIsTransientDefault(options.category);
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.providerType = options.providerType;
    this.correlationId = options.correlationId;
    this.details = options.details;

    if (options.cause) {
      this.cause = options.cause;
    }
  }

  public static getIsTransientDefault(category: ERPErrorCategory): boolean {
    switch (category) {
      case "RATE_LIMITED":
      case "TIMEOUT":
      case "NETWORK_ERROR":
      case "PROVIDER_UNAVAILABLE":
        return true;
      case "AUTHENTICATION_ERROR":
      case "AUTHORIZATION_ERROR":
      case "VALIDATION_ERROR":
      case "CIRCUIT_OPEN":
      case "DUPLICATE_REQUEST":
      case "CONFLICT":
      case "UNKNOWN":
      default:
        return false;
    }
  }

  public static getDefaultStatusCode(category: ERPErrorCategory): number {
    switch (category) {
      case "AUTHENTICATION_ERROR":
        return 401;
      case "AUTHORIZATION_ERROR":
        return 403;
      case "VALIDATION_ERROR":
        return 400;
      case "RATE_LIMITED":
        return 429;
      case "TIMEOUT":
        return 504;
      case "NETWORK_ERROR":
      case "PROVIDER_UNAVAILABLE":
        return 503;
      case "CIRCUIT_OPEN":
        return 503;
      case "DUPLICATE_REQUEST":
      case "CONFLICT":
        return 409;
      case "UNKNOWN":
      default:
        return 500;
    }
  }
}
