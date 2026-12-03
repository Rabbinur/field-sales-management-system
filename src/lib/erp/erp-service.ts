import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { ERPConfig, ERPConfigDocument } from "@/models/erp-config";
import { ERPProvider, ERPRequestContext, ERPProduct, ERPProductQuery, ERPCursorResult, ERPCustomer, ERPCustomerQuery, ERPCustomerValidationResult, ERPPriceRequest, ERPPriceResult, ERPStockRequest, ERPStockResult, ERPOrderSubmission, ERPOrderSubmissionResult, ERPHealthResult } from "@/types/erp/contracts";
import { ERPConfigDTO } from "@/types/erp/config";
import { UpdateERPConfigInput } from "@/types/erp/schemas";
import { MotherERPProvider } from "./providers/mother-erp-provider";
import { circuitBreakerRegistry } from "./circuit-breaker";
import { decryptCredentials, encryptCredentials } from "./crypto";
import { IdempotencyService } from "./idempotency-service";
import { OutboxService } from "./outbox-service";
import { validateExternalHttpUrl } from "@/lib/security/url-validator";
import { ERPIntegrationError } from "@/types/erp/errors";

export interface ServiceAuthContext {
  businessId: string;
  dealershipId?: string;
  userId: string;
  role: string;
}

export class ERPService {
  /**
   * Retrieves or creates default ERP configuration for tenant
   */
  public static async getConfig(businessId: string, dealershipId?: string): Promise<ERPConfigDTO> {
    await connectDB();
    const query: Record<string, unknown> = { businessId };
    if (dealershipId) query.dealershipId = dealershipId;

    let doc = await ERPConfig.findOne(query);
    if (!doc) {
      doc = await ERPConfig.create({
        businessId,
        dealershipId: dealershipId || "DEFAULT",
        providerType: "MOTHER_ERP",
        baseUrl: process.env.MOTHER_ERP_URL || "https://erp.example.com",
        syncIntervalMinutes: 60,
        syncProductsEnabled: true,
        syncCustomersEnabled: true,
        syncPricesEnabled: true,
        syncStockEnabled: true,
        realtimeOrdersEnabled: true,
        isMock: false,
      });
    }

    return this.toConfigDTO(doc);
  }

  /**
   * Updates ERP configuration with encrypted credential storage
   */
  public static async updateConfig(
    businessId: string,
    input: UpdateERPConfigInput,
    dealershipId?: string
  ): Promise<ERPConfigDTO> {
    await connectDB();
    const query: Record<string, unknown> = { businessId };
    if (dealershipId) query.dealershipId = dealershipId;

    let doc = await ERPConfig.findOne(query);
    if (!doc) {
      doc = new ERPConfig({ businessId, dealershipId: dealershipId || "DEFAULT" });
    }

    if (input.providerType) doc.providerType = input.providerType;
    if (input.baseUrl !== undefined) {
      const urlCheck = validateExternalHttpUrl(input.baseUrl, { allowInternalMock: true });
      if (!urlCheck.valid) {
        throw new ERPIntegrationError({
          message: `Invalid ERP baseUrl: ${urlCheck.reason}`,
          category: "VALIDATION_ERROR",
          statusCode: 400,
          isTransient: false,
        });
      }
      doc.baseUrl = input.baseUrl;
    }
    if (input.syncIntervalMinutes !== undefined) doc.syncIntervalMinutes = input.syncIntervalMinutes;
    if (input.syncProductsEnabled !== undefined) doc.syncProductsEnabled = input.syncProductsEnabled;
    if (input.syncCustomersEnabled !== undefined) doc.syncCustomersEnabled = input.syncCustomersEnabled;
    if (input.syncPricesEnabled !== undefined) doc.syncPricesEnabled = input.syncPricesEnabled;
    if (input.syncStockEnabled !== undefined) doc.syncStockEnabled = input.syncStockEnabled;
    if (input.realtimeOrdersEnabled !== undefined) doc.realtimeOrdersEnabled = input.realtimeOrdersEnabled;
    if (input.isMock !== undefined) doc.isMock = input.isMock;

    if (input.apiKey || input.secretKey) {
      const encrypted = encryptCredentials({
        apiKey: input.apiKey,
        secretKey: input.secretKey,
      });
      doc.encryptedCredentials = encrypted;
    }

    await doc.save();
    return this.toConfigDTO(doc);
  }

  /**
   * Instantiates the authoritative Mother ERP Provider (never falls back to mock runtime).
   */
  public static async getProvider(businessId: string, dealershipId?: string): Promise<ERPProvider> {
    await connectDB();
    const query: Record<string, unknown> = { businessId };
    if (dealershipId) query.dealershipId = dealershipId;

    const doc = await ERPConfig.findOne(query).lean();
    if (doc?.providerType === "MOCK" || doc?.isMock) {
      throw new ERPIntegrationError({
        message: "Mock ERP provider is disabled in runtime. Configure MOTHER_ERP credentials.",
        category: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        isTransient: false,
      });
    }

    let apiKey = process.env.MOTHER_ERP_API_KEY?.trim() || "";
    let secretKey = process.env.MOTHER_ERP_API_SECRET?.trim() || "";

    if (doc?.encryptedCredentials) {
      const decrypted = decryptCredentials<{ apiKey?: string; secretKey?: string }>(
        doc.encryptedCredentials
      );
      apiKey = decrypted.apiKey?.trim() || apiKey;
      secretKey = decrypted.secretKey?.trim() || secretKey;
    }

    const baseUrl = (doc?.baseUrl || process.env.MOTHER_ERP_URL || "").trim();
    if (!baseUrl || baseUrl.includes("mock-erp.internal")) {
      throw new ERPIntegrationError({
        message: "Mother ERP baseUrl is not configured.",
        category: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        isTransient: false,
      });
    }

    if (!apiKey || !secretKey) {
      throw new ERPIntegrationError({
        message: "Mother ERP API key and secret are not configured.",
        category: "AUTHENTICATION_ERROR",
        statusCode: 503,
        isTransient: false,
      });
    }

    return new MotherERPProvider({ baseUrl, apiKey, secretKey });
  }

  public static async checkHealth(auth: ServiceAuthContext): Promise<ERPHealthResult> {
    const provider = await this.getProvider(auth.businessId, auth.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
      correlationId: `hlth-${Date.now()}`,
    };

    return breaker.execute(() => provider.checkHealth(ctx));
  }

  public static async listProducts(
    auth: ServiceAuthContext,
    query: ERPProductQuery
  ): Promise<ERPCursorResult<ERPProduct>> {
    const provider = await this.getProvider(auth.businessId, auth.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
      correlationId: `prod-${Date.now()}`,
    };

    return breaker.execute(() => provider.listProducts(ctx, query));
  }

  public static async searchCustomers(
    auth: ServiceAuthContext,
    query: ERPCustomerQuery
  ): Promise<ERPCustomer[]> {
    const provider = await this.getProvider(auth.businessId, auth.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
      correlationId: `cust-${Date.now()}`,
    };

    return breaker.execute(() => provider.searchCustomers(ctx, query));
  }

  public static async validateCustomer(
    auth: ServiceAuthContext,
    customerId: string
  ): Promise<ERPCustomerValidationResult> {
    const provider = await this.getProvider(auth.businessId, auth.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
      correlationId: `val-${Date.now()}`,
    };

    return breaker.execute(() => provider.validateCustomer(ctx, customerId));
  }

  public static async getPrice(
    auth: ServiceAuthContext,
    request: ERPPriceRequest
  ): Promise<ERPPriceResult> {
    const provider = await this.getProvider(auth.businessId, auth.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
      correlationId: `prc-${Date.now()}`,
    };

    return breaker.execute(() => provider.getPrice(ctx, request));
  }

  public static async getStock(
    auth: ServiceAuthContext,
    request: ERPStockRequest
  ): Promise<ERPStockResult> {
    const provider = await this.getProvider(auth.businessId, auth.dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
      correlationId: `stk-${Date.now()}`,
    };

    return breaker.execute(() => provider.getStock(ctx, request));
  }

  /**
   * Submits an ERP order with idempotency enforcement and outbox recording
   */
  public static async submitOrder(
    auth: ServiceAuthContext,
    submission: ERPOrderSubmission
  ): Promise<ERPOrderSubmissionResult> {
    const dealershipId = auth.dealershipId || submission.dealershipId;
    // Step 1: Idempotency Begin
    const idemResult = await IdempotencyService.beginRequest<ERPOrderSubmissionResult>({
      key: submission.idempotencyKey,
      businessId: auth.businessId,
      dealershipId,
      payload: submission,
    });

    if (idemResult.isCached && idemResult.cachedResponse) {
      return idemResult.cachedResponse;
    }

    // Step 2: Enqueue in Outbox
    const outboxEvent = await OutboxService.enqueueEvent({
      idempotencyKey: submission.idempotencyKey,
      businessId: auth.businessId,
      dealershipId,
      eventType: "ORDER_SUBMISSION",
      payload: submission as unknown as Record<string, unknown>,
    });

    const provider = await this.getProvider(auth.businessId, dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(auth.businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId: auth.businessId,
      dealershipId,
      correlationId: outboxEvent.correlationId || crypto.randomUUID(),
    };

    try {
      // Step 3: Execute remote order submission under circuit breaker
      const result = await breaker.execute(() => provider.submitOrder(ctx, submission));

      // Step 4: Mark Outbox Succeeded & Idempotency Completed
      await Promise.all([
        OutboxService.markSucceeded(outboxEvent.eventId, result as unknown as Record<string, unknown>),
        IdempotencyService.completeRequest(submission.idempotencyKey, result as unknown as Record<string, unknown>),
      ]);

      return result;
    } catch (err: unknown) {
      // Step 5: Mark Outbox Failed & Idempotency Failed
      await Promise.all([
        OutboxService.markFailed(outboxEvent.eventId, err),
        IdempotencyService.failRequest(submission.idempotencyKey, err instanceof Error ? err.message : String(err)),
      ]);
      throw err;
    }
  }

  /**
   * Processes a batch of queued outbox events
   */
  public static async processOutboxBatch(
    auth: ServiceAuthContext,
    workerId = "api-worker",
    batchSize = 10
  ): Promise<{ processed: number; succeeded: number; failed: number }> {
    const claimed = await OutboxService.claimEvents({
      workerId,
      batchSize,
      businessId: auth.businessId,
      dealershipId: auth.dealershipId,
    });

    let succeeded = 0;
    let failed = 0;

    for (const event of claimed) {
      try {
        const provider = await this.getProvider(event.businessId, event.dealershipId);
        const breaker = circuitBreakerRegistry.getBreaker(event.businessId, provider.providerType);
        const ctx: ERPRequestContext = {
          businessId: event.businessId,
          dealershipId: event.dealershipId,
          correlationId: event.correlationId || crypto.randomUUID(),
        };

        if (event.eventType === "ORDER_SUBMISSION") {
          const result = await breaker.execute(() =>
            provider.submitOrder(ctx, event.payload as unknown as ERPOrderSubmission)
          );
          await Promise.all([
            OutboxService.markSucceeded(event.eventId, result as unknown as Record<string, unknown>),
            IdempotencyService.completeRequest(event.idempotencyKey, result as unknown as Record<string, unknown>),
          ]);
          succeeded++;
        }
      } catch (err) {
        await OutboxService.markFailed(event.eventId, err);
        failed++;
      }
    }

    return { processed: claimed.length, succeeded, failed };
  }

  private static toConfigDTO(doc: ERPConfigDocument): ERPConfigDTO {
    return {
      businessId: doc.businessId,
      dealershipId: doc.dealershipId,
      providerType: doc.providerType,
      baseUrl: doc.baseUrl,
      syncIntervalMinutes: doc.syncIntervalMinutes,
      syncProductsEnabled: doc.syncProductsEnabled,
      syncCustomersEnabled: doc.syncCustomersEnabled,
      syncPricesEnabled: doc.syncPricesEnabled,
      syncStockEnabled: doc.syncStockEnabled,
      realtimeOrdersEnabled: doc.realtimeOrdersEnabled,
      isMock: doc.isMock,
      lastSyncAt: doc.lastSyncAt ? doc.lastSyncAt.toISOString() : null,
      lastHealthCheckAt: doc.lastHealthCheckAt ? doc.lastHealthCheckAt.toISOString() : null,
      circuitBreakerState: circuitBreakerRegistry.getBreaker(doc.businessId, doc.providerType).getStatus().state,
      hasCredentials: Boolean(doc.encryptedCredentials),
    };
  }
}
