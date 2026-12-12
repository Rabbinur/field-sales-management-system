import { ERPIntegrationError } from "@/types/erp/errors";
import { validateExternalHttpUrl } from "@/lib/security/url-validator";

export interface MotherERPCredentials {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
}

export interface MotherERPEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
}

export class MotherERPHttpClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly secretKey: string;

  constructor(creds: MotherERPCredentials) {
    const cleanBaseUrl = creds.baseUrl.replace(/\/+$/, "");
    const urlCheck = validateExternalHttpUrl(cleanBaseUrl, {
      allowInternalMock: false,
      allowLocalStagingHttp: process.env.ALLOW_LOCAL_STAGING_ERP_HTTP === "true",
      isProduction: process.env.NODE_ENV === "production",
    });

    if (!urlCheck.valid) {
      throw new ERPIntegrationError({
        message: `Invalid Mother ERP baseUrl: ${urlCheck.reason}`,
        category: "VALIDATION_ERROR",
        statusCode: 503,
        isTransient: false,
      });
    }

    if (!creds.apiKey || !creds.secretKey) {
      throw new ERPIntegrationError({
        message: "Mother ERP API key and secret are required.",
        category: "AUTHENTICATION_ERROR",
        statusCode: 503,
        isTransient: false,
      });
    }

    this.baseUrl = cleanBaseUrl;
    this.apiKey = creds.apiKey;
    this.secretKey = creds.secretKey;
  }

  public async request<T>(
    path: string,
    options: {
      method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
      body?: unknown;
      correlationId: string;
      timeoutMs?: number;
    }
  ): Promise<T> {
    const url = `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const timeoutMs = Math.min(30_000, Math.max(1_000, options.timeoutMs || 15_000));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: options.method || "GET",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": this.apiKey,
          "x-api-secret": this.secretKey,
          "x-correlation-id": options.correlationId,
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
        cache: "no-store",
      });

      const text = await res.text();
      let parsed: MotherERPEnvelope<T> | null = null;
      try {
        parsed = text ? (JSON.parse(text) as MotherERPEnvelope<T>) : null;
      } catch {
        parsed = null;
      }

      if (!res.ok) {
        const msg = parsed?.error || parsed?.message || `Mother ERP returned HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403) {
          throw new ERPIntegrationError({
            message: msg,
            category: res.status === 401 ? "AUTHENTICATION_ERROR" : "AUTHORIZATION_ERROR",
            statusCode: res.status,
            isTransient: false,
          });
        }
        if (res.status === 404) {
          throw new ERPIntegrationError({
            message: msg,
            category: "VALIDATION_ERROR",
            statusCode: 404,
            isTransient: false,
          });
        }
        if (res.status === 409) {
          throw new ERPIntegrationError({
            message: msg,
            category: "CONFLICT",
            statusCode: 409,
            isTransient: false,
          });
        }
        if (res.status === 400 || res.status === 422) {
          throw new ERPIntegrationError({
            message: msg,
            category: "VALIDATION_ERROR",
            statusCode: 400,
            isTransient: false,
          });
        }
        throw new ERPIntegrationError({
          message: msg,
          category: "PROVIDER_UNAVAILABLE",
          statusCode: res.status >= 500 ? 503 : res.status,
          isTransient: res.status >= 500 || res.status === 429,
        });
      }

      if (!parsed || parsed.success === false) {
        throw new ERPIntegrationError({
          message: parsed?.error || parsed?.message || "Invalid response from Mother ERP.",
          category: "PROVIDER_UNAVAILABLE",
          statusCode: 502,
          isTransient: true,
        });
      }

      return parsed.data;
    } catch (err: unknown) {
      if (err instanceof ERPIntegrationError) {
        throw err;
      }
      if (err instanceof Error && err.name === "AbortError") {
        throw new ERPIntegrationError({
          message: `Mother ERP request timed out after ${timeoutMs}ms`,
          category: "TIMEOUT",
          statusCode: 504,
          isTransient: true,
        });
      }
      const message = err instanceof Error ? err.message : "Failed to reach Mother ERP";
      throw new ERPIntegrationError({
        message: `Mother ERP connection error: ${message}`,
        category: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        isTransient: true,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
