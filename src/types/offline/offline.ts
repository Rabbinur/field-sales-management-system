export type ConnectivityStatus = "ONLINE" | "OFFLINE" | "DEGRADED";

export type SyncEngineState =
  | "OFFLINE"
  | "ONLINE"
  | "SYNCING"
  | "SYNCED"
  | "SYNC_PENDING"
  | "SYNC_ERROR"
  | "CONFLICTS_PENDING";

export type MutationStatus =
  | "QUEUED"
  | "PROCESSING"
  | "SYNCED"
  | "RETRY_PENDING"
  | "CONFLICT"
  | "FAILED_PERMANENT"
  | "REQUIRES_USER_ACTION";

export type MutationOperationType =
  | "CREATE_VISIT"
  | "CHECK_IN"
  | "CHECK_OUT"
  | "UPDATE_OUTLET"
  | "CAPTURE_REGULAR_ORDER"
  | "CAPTURE_PRE_ORDER_DRAFT"
  | "CAPTURE_CUSTOM_ORDER"
  | "CAPTURE_CASH_COLLECTION";

export type PushOutcomeCode =
  | "ACCEPTED"
  | "ALREADY_PROCESSED"
  | "VALIDATION_FAILED"
  | "CONFLICT"
  | "RETRYABLE_ERROR"
  | "PERMANENT_ERROR"
  | "UNAUTHORIZED";

export type ConflictType =
  | "STALE_SERVER_SNAPSHOT"
  | "DUPLICATE_CHECK_IN"
  | "DUPLICATE_CHECK_OUT"
  | "INVALID_VISIT_SEQUENCE"
  | "ORDER_PRICE_CHANGED"
  | "PRODUCT_UNAVAILABLE"
  | "OUTLET_ASSIGNMENT_CHANGED"
  | "PERMISSION_CHANGED"
  | "ENTITY_DELETED_OR_INACTIVE";

export type ConflictResolutionDecision =
  | "ACCEPT_SERVER"
  | "CONFIRM_PRICE_CHANGE"
  | "KEEP_LOCAL_RETRY"
  | "DISCARD_LOCAL";

export interface OfflineContextDoc {
  userId: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  srName: string;
  email: string;
  role: string;
  allowedDealershipIds: string[];
  updatedAt: string;
}

export interface OfflineBeatDoc {
  beatId: string;
  businessId: string;
  dealershipId: string;
  beatCode: string;
  name: string;
  assignedSrId: string;
  outletIds: string[];
  outletCount: number;
  plannedVisitDays: string[];
  status: string;
  isDeleted: boolean;
  updatedAt: string;
}

export interface OfflineRouteDoc {
  routeId: string;
  businessId: string;
  dealershipId: string;
  routeCode: string;
  name: string;
  assignedSrId: string;
  beatIds: string[];
  stops: Array<{
    sequence: number;
    outletId: string;
    outletName: string;
    estimatedDurationMinutes?: number;
  }>;
  status: string;
  isDeleted: boolean;
  updatedAt: string;
}

export interface OfflineOutletDoc {
  outletId: string;
  businessId: string;
  dealershipId: string;
  outletCode: string;
  name: string;
  ownerName: string;
  phone: string;
  address: string;
  channelType: string;
  assignedSrId: string;
  assignedBeatId: string;
  notes: string;
  status: string;
  localDirty: boolean;
  isDeleted: boolean;
  updatedAt: string;
}

export interface OfflineVisitDoc {
  visitId: string;
  businessId: string;
  dealershipId: string;
  outletId: string;
  outletName: string;
  outletCode: string;
  srId: string;
  beatId: string;
  routeId: string;
  plannedDate: string;
  status: string;
  outcome: string;
  notes: string;
  checkInTimestamp: string;
  checkInLatitude: number | null;
  checkInLongitude: number | null;
  checkInAccuracy: number | null;
  checkOutTimestamp: string;
  localOnly: boolean;
  localDirty: boolean;
  isDeleted: boolean;
  updatedAt: string;
}

export interface OfflineProductDoc {
  sku: string;
  businessId: string;
  productId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unit: string;
  basePrice: number;
  stockQuantity: number;
  status: string;
  isDeleted: boolean;
  updatedAt: string;
}

export interface OfflineOrderDraftDoc {
  clientOrderUuid: string;
  businessId: string;
  dealershipId: string;
  userId: string;
  orderKind: "REGULAR_ORDER" | "PRE_ORDER" | "CUSTOM_ORDER";
  idempotencyKey: string;
  outletId: string;
  outletName: string;
  items: Array<{
    sku: string;
    name: string;
    quantity: number;
    unitPriceSnapshot: number;
  }>;
  customSpecSummary: string;
  estimatedSubtotal: number;
  notes: string;
  erpValidationStatus: "PENDING_OFFLINE" | "NOT_APPLICABLE" | "DEGRADED_PENDING" | "VALIDATED";
  syncStatus: MutationStatus;
  serverOrderNumber: string;
  lastError: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfflineMutationDoc {
  operationId: string;
  entityType: string;
  entityId: string;
  businessId: string;
  dealershipId: string;
  userId: string;
  operationType: MutationOperationType;
  idempotencyKey: string;
  payloadJson: string;
  payloadVersion: number;
  clientTimestamp: string;
  status: MutationStatus;
  attemptCount: number;
  lastAttemptAt: string;
  nextRetryAt: string;
  lastErrorCode: string;
  lastErrorMessage: string;
  serverAckJson: string;
  processingToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfflineSyncMetaDoc {
  metaKey: string;
  userId: string;
  businessId: string;
  cursor: string;
  datasetVersion: string;
  lastSyncAt: string;
  lastAttemptAt: string;
  lastError: string;
  recordCount: number;
}

export interface OfflineConflictDoc {
  conflictId: string;
  operationId: string;
  userId: string;
  businessId: string;
  dealershipId: string;
  entityType: string;
  entityId: string;
  conflictType: ConflictType;
  reason: string;
  localPayloadJson: string;
  serverSnapshotJson: string;
  status: "PENDING" | "RESOLVED";
  resolutionDecision: string;
  resolvedBy: string;
  resolvedAt: string;
  detectedAt: string;
  historyJson: string;
}

export interface OfflineTargetDoc {
  targetId: string;
  targetNumber: string;
  businessId: string;
  dealershipId: string;
  srId: string;
  targetName: string;
  targetMetric: string;
  periodType: string;
  periodStart: string;
  periodEnd: string;
  targetValue: number;
  achievedValue: number;
  remainingValue: number;
  achievementPercentage: number;
  unit: string;
  currency: string;
  status: string;
  isDeleted: boolean;
  computedAt: string;
  updatedAt: string;
}

export interface OfflineNotificationDoc {
  notificationId: string;
  businessId: string;
  recipientUserId: string;
  category: string;
  title: string;
  message: string;
  actionUrl: string;
  status: string;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CashCollectionSyncStatus =
  | "pending_sync"
  | "syncing"
  | "synced"
  | "sync_failed"
  | "conflict";

export interface OfflineCashCollectionDoc {
  clientCollectionUuid: string;
  businessId: string;
  dealershipId: string;
  userId: string;
  collectorName: string;
  outletId: string;
  outletName: string;
  erpCustomerId: string;
  orderId: string;
  amount: number;
  paymentMethod: "cash";
  collectedAt: string;
  deviceId: string;
  localReceiptNumber: string;
  transactionReference: string;
  notes: string;
  idempotencyKey: string;
  localStatus: "CAPTURED_OFFLINE" | "SUBMITTED" | "VERIFIED" | "REJECTED";
  syncStatus: CashCollectionSyncStatus;
  serverCollectionId: string;
  officialReceiptNumber: string;
  erpVerificationStatus: "PENDING_SYNC" | "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";
  lastError: string;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
}
