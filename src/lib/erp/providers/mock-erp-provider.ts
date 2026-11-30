import {
  ERPProvider,
  ERPRequestContext,
  ERPCursorResult,
  ERPProduct,
  ERPProductQuery,
  ERPCustomer,
  ERPCustomerQuery,
  ERPCustomerValidationResult,
  ERPPriceRequest,
  ERPPriceResult,
  ERPStockRequest,
  ERPStockResult,
  ERPOrderSubmission,
  ERPOrderSubmissionResult,
  ERPOrderStatusResult,
  ERPOrderDTO,
  ERPHealthResult,
} from "@/types/erp/contracts";
import { ERPIntegrationError } from "@/types/erp/errors";
import {
  MOCK_ERP_PRODUCTS,
  MOCK_ERP_CUSTOMERS,
  MOCK_STOCK_LEVELS,
} from "./mock-fixtures";
import {
  handleMockOrderSubmission,
  handleMockOrderStatus,
  handleMockGetOrder,
} from "./mock-order-handler";

export class MockERPProvider implements ERPProvider {
  public readonly providerType = "MOCK";
  public readonly isMock = true;

  private latencyMs = 20;
  private simulateUnavailable = false;
  private simulateTimeout = false;

  constructor(options?: { latencyMs?: number; simulateUnavailable?: boolean; simulateTimeout?: boolean }) {
    if (options?.latencyMs !== undefined) this.latencyMs = options.latencyMs;
    if (options?.simulateUnavailable !== undefined) this.simulateUnavailable = options.simulateUnavailable;
    if (options?.simulateTimeout !== undefined) this.simulateTimeout = options.simulateTimeout;
  }

  private async applySimulation(ctx?: ERPRequestContext): Promise<void> {
    if (this.simulateUnavailable) {
      throw new ERPIntegrationError({
        message: "Mock ERP provider is temporarily unavailable (service degraded).",
        category: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        isTransient: true,
        providerType: this.providerType,
        correlationId: ctx?.correlationId,
      });
    }

    if (this.simulateTimeout) {
      throw new ERPIntegrationError({
        message: "Mock ERP provider connection timed out after threshold.",
        category: "TIMEOUT",
        statusCode: 504,
        isTransient: true,
        providerType: this.providerType,
        correlationId: ctx?.correlationId,
      });
    }

    if (this.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    }
  }

  // ==========================================
  // PRODUCT PROVIDER CONTRACT
  // ==========================================

  public async listProducts(ctx: ERPRequestContext, query: ERPProductQuery): Promise<ERPCursorResult<ERPProduct>> {
    await this.applySimulation(ctx);
    let filtered = [...MOCK_ERP_PRODUCTS];

    if (query.category) {
      const cat = query.category.toLowerCase();
      filtered = filtered.filter((p) => p.category.toLowerCase().includes(cat));
    }

    if (query.search) {
      const s = query.search.toLowerCase();
      filtered = filtered.filter(
        (p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.category.toLowerCase().includes(s)
      );
    }

    const limit = Math.min(100, Math.max(1, query.limit || 20));
    let startIndex = 0;

    if (query.cursor) {
      try {
        const decoded = Buffer.from(query.cursor, "base64").toString("utf8");
        startIndex = parseInt(decoded, 10) || 0;
      } catch {
        startIndex = 0;
      }
    }

    const items = filtered.slice(startIndex, startIndex + limit);
    const nextIndex = startIndex + limit;
    const hasMore = nextIndex < filtered.length;
    const nextCursor = hasMore ? Buffer.from(nextIndex.toString(), "utf8").toString("base64") : null;

    return { items, nextCursor, hasMore, total: filtered.length };
  }

  public async getProductById(ctx: ERPRequestContext, id: string): Promise<ERPProduct | null> {
    await this.applySimulation(ctx);
    const match = MOCK_ERP_PRODUCTS.find((p) => p.externalId === id || p.sku.toUpperCase() === id.toUpperCase());
    return match ? { ...match } : null;
  }

  public async searchProducts(ctx: ERPRequestContext, term: string, limit = 10): Promise<ERPProduct[]> {
    await this.applySimulation(ctx);
    const s = term.toLowerCase().trim();
    return MOCK_ERP_PRODUCTS.filter(
      (p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.category.toLowerCase().includes(s)
    ).slice(0, limit);
  }

  // ==========================================
  // CUSTOMER PROVIDER CONTRACT
  // ==========================================

  public async searchCustomers(ctx: ERPRequestContext, query: ERPCustomerQuery): Promise<ERPCustomer[]> {
    await this.applySimulation(ctx);
    let results = [...MOCK_ERP_CUSTOMERS];

    if (query.search) {
      const s = query.search.toLowerCase().trim();
      results = results.filter(
        (c) => c.businessName.toLowerCase().includes(s) || c.contactName.toLowerCase().includes(s)
      );
    }

    if (query.phone) {
      results = results.filter((c) => c.phone.includes(query.phone!));
    }

    if (query.customerCode) {
      results = results.filter((c) => c.customerCode.toUpperCase() === query.customerCode!.toUpperCase());
    }

    return results.slice(0, query.limit || 10);
  }

  public async getCustomerById(ctx: ERPRequestContext, id: string): Promise<ERPCustomer | null> {
    await this.applySimulation(ctx);
    const match = MOCK_ERP_CUSTOMERS.find((c) => c.externalId === id || c.customerCode.toUpperCase() === id.toUpperCase());
    return match ? { ...match } : null;
  }

  public async validateCustomer(ctx: ERPRequestContext, id: string): Promise<ERPCustomerValidationResult> {
    await this.applySimulation(ctx);
    const customer = await this.getCustomerById(ctx, id);

    if (!customer) {
      return {
        isValid: false,
        creditAvailable: 0,
        reason: `Customer '${id}' does not exist in authoritative ERP directory.`,
      };
    }

    if (!customer.isActive) {
      return {
        isValid: false,
        customer,
        creditAvailable: 0,
        reason: `Customer '${customer.businessName}' is marked INACTIVE in Mother Company ERP.`,
      };
    }

    const availableCredit = Math.max(0, customer.creditLimit - customer.currentBalance);

    if (customer.creditStatus === "ON_HOLD") {
      return {
        isValid: false,
        customer,
        creditAvailable: availableCredit,
        reason: "Customer account is on credit hold pending administrative clearance.",
      };
    }

    return {
      isValid: true,
      customer,
      creditAvailable: availableCredit,
    };
  }

  // ==========================================
  // PRICE PROVIDER CONTRACT
  // ==========================================

  public async getPrice(ctx: ERPRequestContext, input: ERPPriceRequest): Promise<ERPPriceResult> {
    await this.applySimulation(ctx);
    const product = MOCK_ERP_PRODUCTS.find((p) => p.sku.toUpperCase() === input.sku.toUpperCase());

    if (!product) {
      throw new ERPIntegrationError({
        message: `SKU '${input.sku}' not recognized by ERP price master.`,
        category: "VALIDATION_ERROR",
        statusCode: 400,
        isTransient: false,
      });
    }

    let discountPercentage = 0;
    if (input.customerTier?.toUpperCase() === "GOLD") discountPercentage += 5;
    if (input.customerTier?.toUpperCase() === "PLATINUM") discountPercentage += 10;
    if (input.quantity && input.quantity >= 20) discountPercentage += 2;

    const discountAmount = (product.basePrice * discountPercentage) / 100;
    const effectivePrice = Math.round((product.basePrice - discountAmount) * 100) / 100;

    return {
      sku: product.sku,
      unitPrice: product.basePrice,
      currency: product.currency,
      discountPercentage,
      effectivePrice,
      isMock: true,
    };
  }

  public async getBulkPrices(ctx: ERPRequestContext, inputs: ERPPriceRequest[]): Promise<ERPPriceResult[]> {
    return Promise.all(inputs.map((req) => this.getPrice(ctx, req)));
  }

  // ==========================================
  // STOCK PROVIDER CONTRACT
  // ==========================================

  public async getStock(ctx: ERPRequestContext, input: ERPStockRequest): Promise<ERPStockResult> {
    await this.applySimulation(ctx);
    const stock = MOCK_STOCK_LEVELS[input.sku.toUpperCase()];

    if (!stock) {
      return {
        sku: input.sku,
        warehouseId: input.warehouseId || "WH-DHK-MAIN",
        availableQuantity: 0,
        reservedQuantity: 0,
        inStock: false,
        isMock: true,
      };
    }

    return {
      sku: input.sku,
      warehouseId: input.warehouseId || "WH-DHK-MAIN",
      availableQuantity: stock.available,
      reservedQuantity: stock.reserved,
      inStock: stock.available > 0,
      isMock: true,
    };
  }

  public async getBulkStock(ctx: ERPRequestContext, inputs: ERPStockRequest[]): Promise<ERPStockResult[]> {
    return Promise.all(inputs.map((req) => this.getStock(ctx, req)));
  }

  // ==========================================
  // ORDER PROVIDER CONTRACT
  // ==========================================

  public async submitOrder(ctx: ERPRequestContext, order: ERPOrderSubmission): Promise<ERPOrderSubmissionResult> {
    await this.applySimulation(ctx);
    return handleMockOrderSubmission(ctx, order);
  }

  public async getOrderStatus(ctx: ERPRequestContext, externalOrderId: string): Promise<ERPOrderStatusResult> {
    await this.applySimulation(ctx);
    return handleMockOrderStatus(ctx, externalOrderId);
  }

  public async getOrderByExternalId(ctx: ERPRequestContext, externalOrderId: string): Promise<ERPOrderDTO | null> {
    await this.applySimulation(ctx);
    return handleMockGetOrder(ctx, externalOrderId);
  }

  // ==========================================
  // HEALTH CHECK CONTRACT
  // ==========================================

  public async checkHealth(ctx: ERPRequestContext): Promise<ERPHealthResult> {
    const start = Date.now();
    await this.applySimulation(ctx);
    const latencyMs = Date.now() - start;

    return {
      providerType: this.providerType,
      status: "CONNECTED",
      latencyMs: Math.max(1, latencyMs),
      checkedAt: new Date().toISOString(),
      isMock: true,
      details: {
        totalMockProducts: MOCK_ERP_PRODUCTS.length,
        totalMockCustomers: MOCK_ERP_CUSTOMERS.length,
        deterministicSimulation: true,
      },
    };
  }
}
