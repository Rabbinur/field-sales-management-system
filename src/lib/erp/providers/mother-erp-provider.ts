import {
  ERPCursorResult,
  ERPCustomer,
  ERPCustomerQuery,
  ERPCustomerValidationResult,
  ERPHealthResult,
  ERPOrderDTO,
  ERPOrderStatusResult,
  ERPOrderSubmission,
  ERPOrderSubmissionResult,
  ERPPriceRequest,
  ERPPriceResult,
  ERPProduct,
  ERPProductQuery,
  ERPProvider,
  ERPRequestContext,
  ERPStockRequest,
  ERPStockResult,
} from "@/types/erp/contracts";
import { ERPIntegrationError } from "@/types/erp/errors";
import { MotherERPCredentials, MotherERPHttpClient } from "./mother-erp-http";

interface MotherCatalogItem {
  id: string;
  variantId: string;
  name: string;
  sku: string;
  category?: string;
  customerPrice: number;
  retailPrice: number;
  availableStock: number;
  reservedStock?: number;
  warehouseId?: string;
  status: string;
  updatedAt?: string;
}

interface MotherCustomerItem {
  id: string;
  customerCode: string;
  name: string;
  shopName: string;
  phone: string;
  address?: string;
  status: string;
}

interface MotherOrderRecord {
  orderId?: string;
  _id?: string;
  orderNumber: string;
  externalOrderId?: string;
  idempotencyKey?: string;
  customerId?: string;
  dealershipId?: string;
  status?: string;
  orderStatus?: string;
  deliveryStatus?: string;
  grandTotal?: number;
  orderTotal?: number;
  orderDate?: string;
  updatedAt?: string;
  items?: Array<{
    variantId?: string;
    sku: string;
    name?: string;
    quantity: number;
    customerPrice?: number;
    customerPriceSnapshot?: number;
  }>;
}

function mapOrderStatus(raw?: string): ERPOrderStatusResult["status"] {
  const s = String(raw || "").toLowerCase();
  if (s === "cancelled") return "CANCELLED";
  if (s === "delivered" || s === "fulfilled") return "DELIVERED";
  if (s === "dispatched" || s === "in_transit") return "DISPATCHED";
  if (s === "confirmed" || s === "processing") return "PROCESSING";
  return "PENDING";
}

export class MotherERPProvider implements ERPProvider {
  public readonly providerType = "MOTHER_ERP";
  public readonly isMock = false;
  private readonly http: MotherERPHttpClient;

  constructor(creds: MotherERPCredentials) {
    this.http = new MotherERPHttpClient(creds);
  }

  public getClient(): MotherERPHttpClient {
    return this.http;
  }

  public async checkHealth(ctx: ERPRequestContext): Promise<ERPHealthResult> {
    const start = performance.now();
    const items = await this.http.request<MotherCatalogItem[]>(
      "/api/v1/integrations/field-sales/products",
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs || 8000 }
    );
    return {
      providerType: this.providerType,
      status: "CONNECTED",
      latencyMs: Math.round(performance.now() - start),
      checkedAt: new Date().toISOString(),
      isMock: false,
      details: { catalogCount: Array.isArray(items) ? items.length : 0 },
    };
  }

  public async listProducts(
    ctx: ERPRequestContext,
    query: ERPProductQuery
  ): Promise<ERPCursorResult<ERPProduct>> {
    const params = new URLSearchParams();
    if (query.category) params.set("category", query.category);
    if (query.search) params.set("search", query.search);
    const qs = params.toString();
    const raw = await this.http.request<MotherCatalogItem[]>(
      `/api/v1/integrations/field-sales/products${qs ? `?${qs}` : ""}`,
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );

    const mapped: ERPProduct[] = raw.map((item) => ({
      externalId: item.variantId || item.id,
      sku: item.sku,
      name: item.name,
      category: item.category || "General",
      unit: "UNIT",
      basePrice: Number(item.customerPrice || 0),
      currency: "BDT",
      isActive: item.status === "active",
      isMock: false,
      updatedAt: item.updatedAt || new Date().toISOString(),
    }));

    const startIdx = query.cursor ? Math.max(0, Number(query.cursor) || 0) : 0;
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const slice = mapped.slice(startIdx, startIdx + limit);
    const nextIdx = startIdx + slice.length;
    const hasMore = nextIdx < mapped.length;

    return {
      items: slice,
      nextCursor: hasMore ? String(nextIdx) : null,
      hasMore,
      total: mapped.length,
    };
  }

  public async getProductById(ctx: ERPRequestContext, id: string): Promise<ERPProduct | null> {
    const res = await this.listProducts(ctx, { limit: 100 });
    return res.items.find((p) => p.externalId === id || p.sku === id) || null;
  }

  public async searchProducts(ctx: ERPRequestContext, term: string, limit = 20): Promise<ERPProduct[]> {
    const res = await this.listProducts(ctx, { search: term, limit });
    return res.items;
  }

  public async searchCustomers(ctx: ERPRequestContext, query: ERPCustomerQuery): Promise<ERPCustomer[]> {
    const term = query.search || query.phone || query.customerCode || "";
    const raw = await this.http.request<MotherCustomerItem[]>(
      `/api/v1/integrations/field-sales/customers?q=${encodeURIComponent(term)}`,
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );
    return raw.slice(0, query.limit || 20).map((c) => ({
      externalId: c.id,
      customerCode: c.customerCode,
      businessName: c.shopName,
      contactName: c.name,
      phone: c.phone,
      address: c.address || "",
      creditLimit: 0,
      currentBalance: 0,
      creditStatus: "GOOD_STANDING",
      isActive: c.status === "active",
      isMock: false,
    }));
  }

  public async getCustomerById(ctx: ERPRequestContext, id: string): Promise<ERPCustomer | null> {
    if (!ctx.dealershipId) {
      const list = await this.searchCustomers(ctx, { search: id, limit: 20 });
      return list.find((c) => c.externalId === id || c.customerCode === id) || null;
    }
    try {
      const profile = await this.http.request<{
        customer: MotherCustomerItem;
        dealershipDue: { outstandingDue: number; creditLimit: number; availableCredit: number };
      }>(
        `/api/v1/integrations/field-sales/customers/${encodeURIComponent(id)}?dealershipId=${encodeURIComponent(ctx.dealershipId)}`,
        { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
      );
      const due = profile.dealershipDue;
      return {
        externalId: profile.customer.id,
        customerCode: profile.customer.customerCode,
        businessName: profile.customer.shopName,
        contactName: profile.customer.name,
        phone: profile.customer.phone,
        address: profile.customer.address || "",
        creditLimit: due.creditLimit,
        currentBalance: due.outstandingDue,
        creditStatus: due.creditLimit > 0 && due.outstandingDue > due.creditLimit ? "EXCEEDED" : "GOOD_STANDING",
        isActive: profile.customer.status === "active",
        isMock: false,
      };
    } catch (err) {
      if (err instanceof ERPIntegrationError && err.statusCode === 404) return null;
      throw err;
    }
  }

  public async validateCustomer(ctx: ERPRequestContext, id: string): Promise<ERPCustomerValidationResult> {
    const customer = await this.getCustomerById(ctx, id);
    if (!customer) {
      return { isValid: false, creditAvailable: 0, reason: "Customer not found in Mother ERP" };
    }
    const creditAvailable = Math.max(0, customer.creditLimit - customer.currentBalance);
    return {
      isValid: customer.isActive && customer.creditStatus !== "ON_HOLD",
      customer,
      creditAvailable,
    };
  }

  public async getPrice(ctx: ERPRequestContext, input: ERPPriceRequest): Promise<ERPPriceResult> {
    const raw = await this.http.request<MotherCatalogItem[]>(
      `/api/v1/integrations/field-sales/products?sku=${encodeURIComponent(input.sku)}`,
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );
    const match = raw.find((item) => item.sku === input.sku);
    if (!match) {
      throw new ERPIntegrationError({
        message: `SKU '${input.sku}' not found in Mother ERP`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }
    return {
      sku: match.sku,
      unitPrice: Number(match.customerPrice),
      currency: "BDT",
      discountPercentage: 0,
      effectivePrice: Number(match.customerPrice),
      isMock: false,
    };
  }

  public async getBulkPrices(ctx: ERPRequestContext, inputs: ERPPriceRequest[]): Promise<ERPPriceResult[]> {
    const catalog = await this.http.request<MotherCatalogItem[]>(
      "/api/v1/integrations/field-sales/products",
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );
    const bySku = new Map(catalog.map((c) => [c.sku, c]));
    return inputs.map((inp) => {
      const match = bySku.get(inp.sku);
      if (!match) {
        throw new ERPIntegrationError({
          message: `SKU '${inp.sku}' not found in Mother ERP`,
          category: "VALIDATION_ERROR",
          statusCode: 404,
          isTransient: false,
        });
      }
      return {
        sku: match.sku,
        unitPrice: Number(match.customerPrice),
        currency: "BDT",
        discountPercentage: 0,
        effectivePrice: Number(match.customerPrice),
        isMock: false,
      };
    });
  }

  public async getStock(ctx: ERPRequestContext, input: ERPStockRequest): Promise<ERPStockResult> {
    const raw = await this.http.request<MotherCatalogItem[]>(
      `/api/v1/integrations/field-sales/products?sku=${encodeURIComponent(input.sku)}`,
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );
    const match = raw.find((item) => item.sku === input.sku);
    if (!match) {
      throw new ERPIntegrationError({
        message: `SKU '${input.sku}' not found in Mother ERP stock`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }
    return {
      sku: match.sku,
      warehouseId: match.warehouseId,
      availableQuantity: match.availableStock,
      reservedQuantity: match.reservedStock ?? 0,
      inStock: match.availableStock > 0,
      isMock: false,
    };
  }

  public async getBulkStock(ctx: ERPRequestContext, inputs: ERPStockRequest[]): Promise<ERPStockResult[]> {
    const catalog = await this.http.request<MotherCatalogItem[]>(
      "/api/v1/integrations/field-sales/products",
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );
    const bySku = new Map(catalog.map((c) => [c.sku, c]));
    return inputs.map((inp) => {
      const match = bySku.get(inp.sku);
      return {
        sku: inp.sku,
        warehouseId: match?.warehouseId,
        availableQuantity: match?.availableStock ?? 0,
        reservedQuantity: match?.reservedStock ?? 0,
        inStock: (match?.availableStock ?? 0) > 0,
        isMock: false,
      };
    });
  }

  public async submitOrder(
    ctx: ERPRequestContext,
    order: ERPOrderSubmission
  ): Promise<ERPOrderSubmissionResult> {
    const res = await this.http.request<{
      orderId: string;
      orderNumber: string;
      status: string;
    }>("/api/v1/integrations/field-sales/orders/reserve", {
      method: "POST",
      correlationId: ctx.correlationId,
      timeoutMs: ctx.timeoutMs,
      body: {
        customerId: order.externalCustomerId,
        externalOrderId: order.idempotencyKey,
        idempotencyKey: order.idempotencyKey,
        items: order.items.map((i) => ({ sku: i.sku, quantity: i.quantity })),
        notes: order.notes,
      },
    });
    return {
      externalOrderId: res.orderId,
      idempotencyKey: order.idempotencyKey,
      status: "ACCEPTED",
      message: `Reserved in Mother ERP (${res.orderNumber})`,
      acceptedAt: new Date().toISOString(),
      isMock: false,
    };
  }

  public async getOrderStatus(ctx: ERPRequestContext, externalOrderId: string): Promise<ERPOrderStatusResult> {
    const order = await this.http.request<MotherOrderRecord>(
      `/api/v1/integrations/field-sales/orders/${encodeURIComponent(externalOrderId)}`,
      { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
    );
    return {
      externalOrderId: order.orderId || externalOrderId,
      status: mapOrderStatus(order.deliveryStatus || order.status || order.orderStatus),
      updatedAt: order.updatedAt || order.orderDate || new Date().toISOString(),
      isMock: false,
    };
  }

  public async getOrderByExternalId(ctx: ERPRequestContext, externalOrderId: string): Promise<ERPOrderDTO | null> {
    try {
      const order = await this.http.request<MotherOrderRecord>(
        `/api/v1/integrations/field-sales/orders/${encodeURIComponent(externalOrderId)}`,
        { correlationId: ctx.correlationId, timeoutMs: ctx.timeoutMs }
      );
      return {
        externalOrderId: order.orderId || externalOrderId,
        idempotencyKey: order.idempotencyKey || order.externalOrderId || externalOrderId,
        externalCustomerId: order.customerId || "",
        dealershipId: order.dealershipId || ctx.dealershipId || "",
        items: (order.items || []).map((i) => ({
          sku: i.sku,
          quantity: i.quantity,
          unitPrice: Number(i.customerPrice ?? i.customerPriceSnapshot ?? 0),
        })),
        totalAmount: Number(order.grandTotal ?? order.orderTotal ?? 0),
        currency: "BDT",
        status: order.status || order.orderStatus || "confirmed",
        createdAt: order.orderDate || new Date().toISOString(),
        isMock: false,
      };
    } catch (err) {
      if (err instanceof ERPIntegrationError && err.statusCode === 404) return null;
      throw err;
    }
  }
}
