import mongoose, { Schema, Model } from "mongoose";

export interface ReconciliationRunDocument extends mongoose.Document {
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
  startedAt: Date;
  completedAt?: Date | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  leaseUntil?: Date | null;
  workerId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ReconciliationRunSchema = new Schema<ReconciliationRunDocument>(
  {
    runId: { type: String, required: true, unique: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    dealershipId: { type: String, default: null, trim: true },
    triggerType: { type: String, enum: ["MANUAL", "SCHEDULED"], default: "MANUAL" },
    triggeredBy: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["RUNNING", "COMPLETED", "PARTIAL", "FAILED"],
      default: "RUNNING",
      index: true,
    },
    recordsChecked: { type: Number, default: 0 },
    matchedCount: { type: Number, default: 0 },
    discrepanciesDetected: { type: Number, default: 0 },
    autoResolvedCount: { type: Number, default: 0 },
    manualReviewCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    errorMessage: { type: String, default: null },
    leaseUntil: { type: Date, default: null, index: true },
    workerId: { type: String, default: null },
  },
  { timestamps: true }
);

ReconciliationRunSchema.index({ businessId: 1, startedAt: -1 });
ReconciliationRunSchema.index({ businessId: 1, status: 1, leaseUntil: 1 });

export const ReconciliationRun: Model<ReconciliationRunDocument> =
  mongoose.models.ReconciliationRun ||
  mongoose.model<ReconciliationRunDocument>("ReconciliationRun", ReconciliationRunSchema);
