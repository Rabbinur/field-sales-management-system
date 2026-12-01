export type OrderStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PENDING_ERP"
  | "ERP_ACCEPTED"
  | "ERP_REJECTED"
  | "HELD_FOR_CREDIT"
  | "FAILED";

export type ERPSyncStatus =
  | "NOT_SUBMITTED"
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "HELD_FOR_CREDIT"
  | "FAILED"
  | "TIMEOUT_UNKNOWN";

export type OrderSource = "WEB_PORTAL" | "SR_MOBILE";

export interface OrderItemDTO {
  productId: string;
  erpProductId: string;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  discountAmount: number;
  lineSubtotal: number;
  lineTotal: number;
}

export interface OrderTimelineEventDTO {
  status: OrderStatus;
  erpSyncStatus: ERPSyncStatus;
  message: string;
  timestamp: string;
  actorId?: string;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  erpCustomerId: string;
  salesRepId: string;
  salesRepName: string;
  erpOrderId?: string | null;
  idempotencyKey: string;
  source: OrderSource;
  items: OrderItemDTO[];
  totalQuantity: number;
  subtotal: number;
  totalDiscount: number;
  grandTotal: number;
  currency: string;
  status: OrderStatus;
  erpSyncStatus: ERPSyncStatus;
  notes?: string;
  failureReason?: string | null;
  erpMessage?: string | null;
  isMock: boolean;
  submittedAt: string;
  erpAcceptedAt?: string | null;
  timeline: OrderTimelineEventDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface PriceChangeDetail {
  sku: string;
  productName: string;
  expectedUnitPrice: number;
  authoritativeUnitPrice: number;
}

export interface StockShortageDetail {
  sku: string;
  productName: string;
  requestedQuantity: number;
  availableQuantity: number;
}

export interface OrderValidationResultDTO {
  valid: boolean;
  dealershipId: string;
  dealershipName: string;
  items: OrderItemDTO[];
  totalQuantity: number;
  subtotal: number;
  totalDiscount: number;
  grandTotal: number;
  currency: string;
  priceChanges: PriceChangeDetail[];
  stockShortages: StockShortageDetail[];
  errors: string[];
}

export interface OrderSummaryDTO {
  totalOrders: number;
  acceptedCount: number;
  pendingCount: number;
  rejectedOrHeldCount: number;
  failedCount: number;
  totalValue: number;
  currency: string;
}

export interface OrderListResponseDTO {
  success: boolean;
  data: OrderDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
