export type CustomOrderStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "AWAITING_CUSTOMER_CONFIRMATION"
  | "APPROVED"
  | "PENDING_ERP"
  | "ERP_ACCEPTED"
  | "ERP_REJECTED"
  | "REJECTED"
  | "CANCELLED";

export type ValidationCertainty =
  | "LOCALLY_VALIDATED"
  | "ERP_VALIDATION_PENDING"
  | "ERP_VALIDATED"
  | "VALIDATION_FAILED";

export type CustomPricingStatus = "UNPRICED" | "ESTIMATED" | "CONFIRMED";

export type CustomErpSyncStatus =
  | "NOT_SUBMITTED"
  | "DEGRADED_PENDING"
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "UNSUPPORTED_CAPABILITY"
  | "FAILED";

export type CustomOrderSource = "WEB_PORTAL" | "SR_MOBILE";

export interface CustomOrderHistoryEventDTO {
  status: CustomOrderStatus;
  previousStatus?: CustomOrderStatus;
  validationCertainty: ValidationCertainty;
  note: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface CustomOrderDTO {
  id: string;
  customOrderNumber: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  createdBy: string;
  createdByName: string;
  idempotencyKey?: string;
  source: CustomOrderSource;
  customerReference?: string;
  title: string;
  description: string;
  specifications: string;
  referenceSku?: string;
  requestedQuantity: number;
  unit: string;
  customerNotes?: string;
  internalNotes?: string;
  pricingStatus: CustomPricingStatus;
  estimatedUnitPrice?: number | null;
  confirmedUnitPrice?: number | null;
  estimatedTotal?: number | null;
  confirmedTotal?: number | null;
  currency: string;
  status: CustomOrderStatus;
  validationCertainty: ValidationCertainty;
  erpSyncStatus: CustomErpSyncStatus;
  degradedModeCaptured: boolean;
  degradedReason?: string | null;
  erpOrderId?: string | null;
  retryCount: number;
  lastRetryAt?: string | null;
  failureReason?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  submittedAt?: string | null;
  approvedAt?: string | null;
  erpAcceptedAt?: string | null;
  statusHistory: CustomOrderHistoryEventDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface DegradedSummaryDTO {
  totalCustomOrders: number;
  degradedPendingCount: number;
  locallyValidatedCount: number;
  erpValidatedCount: number;
  approvedCount: number;
  erpAcceptedCount: number;
  rejectedOrCancelledCount: number;
}

export interface ErpOperationalStatusDTO {
  operationalState: "AVAILABLE" | "DEGRADED" | "UNAVAILABLE";
  circuitBreakerState: "CLOSED" | "OPEN" | "HALF_OPEN";
  providerType: string;
  isMock: boolean;
  supportsCustomOrders: boolean;
  checkedAt: string;
  message: string;
}

export interface CustomOrderListResponseDTO {
  success: boolean;
  data: CustomOrderDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
