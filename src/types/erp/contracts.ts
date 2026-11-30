export interface ERPRequestContext {
  businessId: string;
  dealershipId?: string;
  correlationId: string;
  userId?: string;
  role?: string;
  timeoutMs?: number;
}

export interface ERPCursorResult<T> {
  items: T[];
  nextCursor?: string | null;
  hasMore: boolean;
  total?: number;
}

export interface ERPProduct {
  externalId: string;
  sku: string;
  name: string;
  description?: string;
  category: string;
  unit: string;
  basePrice: number;
  currency: string;
  isActive: boolean;
  isMock: boolean;
  updatedAt: string;
}

export interface ERPProductQuery {
  cursor?: string;
  limit?: number;
  category?: string;
  search?: string;
}

export interface ERPCustomer {
  externalId: string;
  customerCode: string;
  businessName: string;
  contactName: string;
  phone: string;
  email?: string;
  address: string;
  creditLimit: number;
  currentBalance: number;
  creditStatus: "GOOD_STANDING" | "ON_HOLD" | "EXCEEDED";
  isActive: boolean;
  isMock: boolean;
}

export interface ERPCustomerQuery {
  search?: string;
  phone?: string;
  customerCode?: string;
  limit?: number;
}

export interface ERPCustomerValidationResult {
  isValid: boolean;
  customer?: ERPCustomer;
  creditAvailable: number;
  reason?: string;
}

export interface ERPPriceRequest {
  sku: string;
  customerTier?: string;
  quantity?: number;
}

export interface ERPPriceResult {
  sku: string;
  unitPrice: number;
  currency: string;
  discountPercentage: number;
  effectivePrice: number;
  isMock: boolean;
}

export interface ERPStockRequest {
  sku: string;
  warehouseId?: string;
}

export interface ERPStockResult {
  sku: string;
  warehouseId?: string;
  availableQuantity: number;
  reservedQuantity: number;
  inStock: boolean;
  isMock: boolean;
}

export interface ERPOrderItemSubmission {
  sku: string;
  quantity: number;
  unitPrice: number;
}

export interface ERPOrderSubmission {
  idempotencyKey: string;
  externalCustomerId: string;
  dealershipId: string;
  items: ERPOrderItemSubmission[];
  totalAmount: number;
  currency: string;
  notes?: string;
}

export interface ERPOrderSubmissionResult {
  externalOrderId: string;
  idempotencyKey: string;
  status: "ACCEPTED" | "REJECTED" | "HELD_FOR_CREDIT";
  message: string;
  acceptedAt: string;
  isMock: boolean;
}

export interface ERPOrderStatusResult {
  externalOrderId: string;
  status: "PENDING" | "PROCESSING" | "DISPATCHED" | "DELIVERED" | "CANCELLED";
  updatedAt: string;
  isMock: boolean;
}

export interface ERPOrderDTO {
  externalOrderId: string;
  idempotencyKey: string;
  externalCustomerId: string;
  dealershipId: string;
  items: ERPOrderItemSubmission[];
  totalAmount: number;
  currency: string;
  status: string;
  createdAt: string;
  isMock: boolean;
}

export interface ERPHealthResult {
  providerType: string;
  status: "CONNECTED" | "DEGRADED" | "DISCONNECTED";
  latencyMs: number;
  checkedAt: string;
  isMock: boolean;
  details?: Record<string, unknown>;
}

export interface ProductProvider {
  listProducts(ctx: ERPRequestContext, query: ERPProductQuery): Promise<ERPCursorResult<ERPProduct>>;
  getProductById(ctx: ERPRequestContext, id: string): Promise<ERPProduct | null>;
  searchProducts(ctx: ERPRequestContext, term: string, limit?: number): Promise<ERPProduct[]>;
}

export interface CustomerProvider {
  searchCustomers(ctx: ERPRequestContext, query: ERPCustomerQuery): Promise<ERPCustomer[]>;
  getCustomerById(ctx: ERPRequestContext, id: string): Promise<ERPCustomer | null>;
  validateCustomer(ctx: ERPRequestContext, id: string): Promise<ERPCustomerValidationResult>;
}

export interface PriceProvider {
  getPrice(ctx: ERPRequestContext, input: ERPPriceRequest): Promise<ERPPriceResult>;
  getBulkPrices(ctx: ERPRequestContext, inputs: ERPPriceRequest[]): Promise<ERPPriceResult[]>;
}

export interface StockProvider {
  getStock(ctx: ERPRequestContext, input: ERPStockRequest): Promise<ERPStockResult>;
  getBulkStock(ctx: ERPRequestContext, inputs: ERPStockRequest[]): Promise<ERPStockResult[]>;
}

export interface OrderProvider {
  submitOrder(ctx: ERPRequestContext, order: ERPOrderSubmission): Promise<ERPOrderSubmissionResult>;
  getOrderStatus(ctx: ERPRequestContext, externalOrderId: string): Promise<ERPOrderStatusResult>;
  getOrderByExternalId(ctx: ERPRequestContext, externalOrderId: string): Promise<ERPOrderDTO | null>;
}

export interface ERPProvider extends ProductProvider, CustomerProvider, PriceProvider, StockProvider, OrderProvider {
  readonly providerType: string;
  readonly isMock: boolean;
  checkHealth(ctx: ERPRequestContext): Promise<ERPHealthResult>;
}
