import mongoose, { Schema, Model } from "mongoose";
import { OutboxEventState } from "@/types/erp/config";

export interface IntegrationOutboxDocument extends mongoose.Document {
  eventId: string;
  idempotencyKey: string;
  businessId: string;
  dealershipId: string;
  eventType: string;
  payload: Record<string, unknown>;
  status: OutboxEventState;
  retryCount: number;
  maxRetries: number;
  nextRetryAt: Date;
  leasedUntil?: Date | null;
  leaseWorkerId?: string | null;
  correlationId?: string | null;
  lastError?: {
    message: string;
    category: string;
    timestamp: Date;
  } | null;
  response?: Record<string, unknown> | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const IntegrationOutboxSchema = new Schema<IntegrationOutboxDocument>(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    businessId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    dealershipId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "DEAD_LETTER"],
      default: "PENDING",
      required: true,
      index: true,
    },
    retryCount: {
      type: Number,
      default: 0,
      required: true,
    },
    maxRetries: {
      type: Number,
      default: 5,
      required: true,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
      required: true,
      index: true,
    },
    leasedUntil: {
      type: Date,
      default: null,
      index: true,
    },
    leaseWorkerId: {
      type: String,
      default: null,
      trim: true,
    },
    correlationId: {
      type: String,
      trim: true,
    },
    lastError: {
      message: { type: String, trim: true },
      category: { type: String, trim: true },
      timestamp: { type: Date },
    },
    response: {
      type: Schema.Types.Mixed,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Queue polling index for atomic claiming
IntegrationOutboxSchema.index({ status: 1, nextRetryAt: 1, leasedUntil: 1 });
// Tenant query index for admin dashboards and reports
IntegrationOutboxSchema.index({ businessId: 1, dealershipId: 1, status: 1 });

export const IntegrationOutbox: Model<IntegrationOutboxDocument> =
  mongoose.models.IntegrationOutbox ||
  mongoose.model<IntegrationOutboxDocument>("IntegrationOutbox", IntegrationOutboxSchema);
