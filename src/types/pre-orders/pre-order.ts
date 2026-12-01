export type PreOrderStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "CONFIRMED"
  | "PARTIALLY_AVAILABLE"
  | "READY_FOR_FULFILLMENT"
  | "CANCELLED"
  | "REJECTED";

export type PreOrderErpSyncStatus = "NOT_APPLICABLE";

export type PreOrderSource = "WEB_PORTAL" | "SR_MOBILE";

export interface PreOrderItemDTO {
  productId: string;
  erpProductId: string;
  sku: string;
  productName: string;
  unit: string;
  requestedQuantity: number;
  unitPrice: number;
  discountPercentage: number;
  discountAmount: number;
  lineSubtotal: number;
  lineTotal: number;
}

export interface PreOrderHistoryEventDTO {
  status: PreOrderStatus;
  previousStatus?: PreOrderStatus;
  note: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface PreOrderDTO {
  id: string;
  preOrderNumber: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  createdBy: string;
  createdByName: string;
  idempotencyKey?: string;
  source: PreOrderSource;
  items: PreOrderItemDTO[];
  totalQuantity: number;
  subtotal: number;
  totalDiscount: number;
  totalAmount: number;
  currency: string;
  status: PreOrderStatus;
  erpSyncStatus: PreOrderErpSyncStatus;
  expectedAvailabilityDate?: string | null;
  notes?: string;
  internalNotes?: string;
  cancellationReason?: string | null;
  rejectionReason?: string | null;
  submittedAt?: string | null;
  confirmedAt?: string | null;
  statusHistory: PreOrderHistoryEventDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface PreOrderSummaryDTO {
  totalPreOrders: number;
  draftCount: number;
  submittedOrReviewCount: number;
  confirmedOrReadyCount: number;
  cancelledOrRejectedCount: number;
  totalAmount: number;
  currency: string;
}

export interface PreOrderListResponseDTO {
  success: boolean;
  data: PreOrderDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
