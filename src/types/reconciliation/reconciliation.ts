export type ReconciliationSourceType =
  | "REGULAR_ORDER"
  | "OUTBOX_EVENT"
  | "CUSTOM_ORDER"
  | "PRODUCT_SYNC";

export type ReconciliationType =
  | "ORDER_STATUS"
  | "OUTBOX_DELIVERY"
  | "CUSTOM_ORDER_RECOVERY"
  | "PRODUCT_CATALOG";

export type ReconciliationStatus =
  | "OPEN"
  | "AUTO_RESOLVED"
  | "MANUAL_REVIEW_REQUIRED"
  | "MANUALLY_RESOLVED"
  | "DISMISSED"
  | "FAILED";

export type DiscrepancyType =
  | "STATUS_MISMATCH"
  | "MISSING_ERP_REFERENCE"
  | "ERP_RECORD_NOT_FOUND"
  | "DUPLICATE_EXTERNAL_REFERENCE"
  | "UNCERTAIN_SUBMISSION"
  | "OUTBOX_STALE"
  | "OUTBOX_LEASE_EXPIRED"
  | "ERP_REJECTED"
  | "LOCAL_DATA_MISMATCH"
  | "PRODUCT_SYNC_STALE"
  | "PROVIDER_CAPABILITY_UNSUPPORTED";

export type DiscrepancySeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type ResolutionType =
  | "AUTO_SYNC_LOCAL_STATUS"
  | "AUTO_MARK_OUTBOX_SUCCEEDED"
  | "AUTO_RECORD_ERP_REJECTION"
  | "AUTO_RESET_EXPIRED_LEASE"
  | "AUTO_CLOSE_MATCHED"
  | "MANUAL_CONFIRM_SYNC"
  | "MANUAL_MARK_RESOLVED"
  | "MANUAL_DISMISS";

export interface ReconciliationHistoryEventDTO {
  status: ReconciliationStatus;
  note: string;
  actorId: string;
  rule?: string;
  runId?: string;
  timestamp: string;
}

export interface ReconciliationResolutionEventDTO {
  previousState: string;
  newState: string;
  evidenceSource: string;
  runId?: string;
  resolutionRule: string;
  actorId: string;
  timestamp: string;
}

export interface ReconciliationDTO {
  id: string;
  reconciliationNumber: string;
  businessId: string;
  dealershipId: string;
  sourceType: ReconciliationSourceType;
  sourceRecordId: string;
  sourceReference: string;
  sourceExternalId?: string | null;
  idempotencyKey?: string | null;
  reconciliationType: ReconciliationType;
  reconciliationStatus: ReconciliationStatus;
  discrepancyType: DiscrepancyType;
  discrepancySeverity: DiscrepancySeverity;
  localSnapshot: Record<string, unknown>;
  erpSnapshot?: Record<string, unknown> | null;
  differenceSummary: string;
  suggestedAction: string;
  evidenceSource?: string | null;
  runId?: string | null;
  attemptCount: number;
  lastAttemptAt?: string | null;
  nextAttemptAt?: string | null;
  failureReason?: string | null;
  resolutionType?: ResolutionType | null;
  resolutionNotes?: string | null;
  resolvedBy?: string | null;
  detectedAt: string;
  resolvedAt?: string | null;
  resolutionHistory: ReconciliationResolutionEventDTO[];
  statusHistory: ReconciliationHistoryEventDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface ReconciliationRunDTO {
  id: string;
  runId: string;
  businessId: string;
  dealershipId?: string | null;
  triggerType: "MANUAL" | "SCHEDULED";
  triggeredBy: string;
  status: "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED";
  recordsChecked: number;
  matchedCount: number;
  discrepanciesDetected: number;
  autoResolvedCount: number;
  manualReviewCount: number;
  failedCount: number;
  startedAt: string;
  completedAt?: string | null;
  durationMs?: number | null;
  errorMessage?: string | null;
}

export interface ReconciliationSummaryDTO {
  totalDiscrepancies: number;
  openCount: number;
  manualReviewCount: number;
  criticalCount: number;
  autoResolvedCount: number;
  manuallyResolvedCount: number;
  outboxAttentionCount: number;
  lastRun?: ReconciliationRunDTO | null;
}

export interface ReconciliationListResponseDTO {
  success: boolean;
  data: ReconciliationDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
