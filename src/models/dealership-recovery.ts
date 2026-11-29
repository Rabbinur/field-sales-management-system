import mongoose, { Schema, Model } from "mongoose";
import { CleanupStatus } from "@/types/dealership";

export interface DealershipRecoveryDocument extends mongoose.Document {
  dealershipId: string;
  dealershipDocId: string;
  businessId: string;
  failureReason: string;
  cleanupStatus: CleanupStatus;
  attemptCount: number;
  lastAttemptedAt: Date;
  errorDetails?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DealershipRecoverySchema = new Schema<DealershipRecoveryDocument>(
  {
    dealershipId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    dealershipDocId: {
      type: String,
      required: true,
      trim: true,
    },
    businessId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    failureReason: {
      type: String,
      required: true,
      trim: true,
    },
    cleanupStatus: {
      type: String,
      enum: ["PENDING_CLEANUP", "FAILED", "IN_PROGRESS", "RESOLVED"],
      default: "PENDING_CLEANUP",
      index: true,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 1,
    },
    lastAttemptedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    errorDetails: {
      type: String,
      trim: true,
    },
    resolvedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for querying pending cleanups
DealershipRecoverySchema.index({ businessId: 1, cleanupStatus: 1 });
DealershipRecoverySchema.index({ dealershipId: 1, cleanupStatus: 1 });

export const DealershipRecovery: Model<DealershipRecoveryDocument> =
  mongoose.models.DealershipRecovery ||
  mongoose.model<DealershipRecoveryDocument>(
    "DealershipRecovery",
    DealershipRecoverySchema
  );
