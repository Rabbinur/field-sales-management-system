import mongoose, { Schema, Model } from "mongoose";
import {
  ReconciliationSourceType,
  ReconciliationType,
  ReconciliationStatus,
  DiscrepancyType,
  DiscrepancySeverity,
  ResolutionType,
  ReconciliationHistoryEventDTO,
  ReconciliationResolutionEventDTO,
} from "@/types/reconciliation/reconciliation";

export interface ReconciliationDocument extends mongoose.Document {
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
  lastAttemptAt?: Date | null;
  nextAttemptAt?: Date | null;
  processingLockUntil?: Date | null;
  processingOwner?: string | null;
  failureReason?: string | null;
  resolutionType?: ResolutionType | null;
  resolutionNotes?: string | null;
  resolvedBy?: string | null;
  detectedAt: Date;
  resolvedAt?: Date | null;
  resolutionHistory: ReconciliationResolutionEventDTO[];
  statusHistory: ReconciliationHistoryEventDTO[];
  createdAt: Date;
  updatedAt: Date;
}

const ResolutionHistorySchema = new Schema<ReconciliationResolutionEventDTO>(
  {
    previousState: { type: String, required: true },
    newState: { type: String, required: true },
    evidenceSource: { type: String, required: true },
    runId: { type: String },
    resolutionRule: { type: String, required: true },
    actorId: { type: String, required: true },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const StatusHistorySchema = new Schema<ReconciliationHistoryEventDTO>(
  {
    status: { type: String, required: true },
    note: { type: String, required: true },
    actorId: { type: String, required: true },
    rule: { type: String },
    runId: { type: String },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const ReconciliationSchema = new Schema<ReconciliationDocument>(
  {
    reconciliationNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    dealershipId: { type: String, required: true, trim: true, index: true },
    sourceType: {
      type: String,
      enum: ["REGULAR_ORDER", "OUTBOX_EVENT", "CUSTOM_ORDER", "PRODUCT_SYNC"],
      required: true,
    },
    sourceRecordId: { type: String, required: true, trim: true },
    sourceReference: { type: String, required: true, trim: true },
    sourceExternalId: { type: String, default: null },
    idempotencyKey: { type: String, default: null },
    reconciliationType: {
      type: String,
      enum: ["ORDER_STATUS", "OUTBOX_DELIVERY", "CUSTOM_ORDER_RECOVERY", "PRODUCT_CATALOG"],
      required: true,
    },
    reconciliationStatus: {
      type: String,
      enum: [
        "OPEN",
        "AUTO_RESOLVED",
        "MANUAL_REVIEW_REQUIRED",
        "MANUALLY_RESOLVED",
        "DISMISSED",
        "FAILED",
      ],
      default: "OPEN",
      index: true,
    },
    discrepancyType: { type: String, required: true },
    discrepancySeverity: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      default: "MEDIUM",
    },
    localSnapshot: { type: Schema.Types.Mixed, required: true },
    erpSnapshot: { type: Schema.Types.Mixed, default: null },
    differenceSummary: { type: String, required: true },
    suggestedAction: { type: String, required: true },
    evidenceSource: { type: String, default: null },
    runId: { type: String, default: null },
    attemptCount: { type: Number, default: 1 },
    lastAttemptAt: { type: Date, default: Date.now },
    nextAttemptAt: { type: Date, default: null },
    processingLockUntil: { type: Date, default: null },
    processingOwner: { type: String, default: null },
    failureReason: { type: String, default: null },
    resolutionType: { type: String, default: null },
    resolutionNotes: { type: String, default: null },
    resolvedBy: { type: String, default: null },
    detectedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
    resolutionHistory: { type: [ResolutionHistorySchema], default: [] },
    statusHistory: { type: [StatusHistorySchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

ReconciliationSchema.index({ businessId: 1, reconciliationNumber: 1 }, { unique: true });
ReconciliationSchema.index(
  { businessId: 1, sourceType: 1, sourceRecordId: 1, discrepancyType: 1 },
  { unique: true }
);
ReconciliationSchema.index({
  businessId: 1,
  dealershipId: 1,
  reconciliationStatus: 1,
  detectedAt: -1,
});
ReconciliationSchema.index({ businessId: 1, reconciliationStatus: 1, discrepancySeverity: 1 });
ReconciliationSchema.index({ processingLockUntil: 1, nextAttemptAt: 1 });

export const Reconciliation: Model<ReconciliationDocument> =
  mongoose.models.Reconciliation ||
  mongoose.model<ReconciliationDocument>("Reconciliation", ReconciliationSchema);
