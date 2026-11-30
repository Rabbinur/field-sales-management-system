import mongoose, { Schema, Model } from "mongoose";

export interface IdempotencyRecordDocument extends mongoose.Document {
  key: string;
  businessId: string;
  dealershipId: string;
  requestHash: string; // SHA-256 of request payload
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  response?: Record<string, unknown> | null;
  errorMessage?: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const IdempotencyRecordSchema = new Schema<IdempotencyRecordDocument>(
  {
    key: {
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
    requestHash: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["IN_PROGRESS", "COMPLETED", "FAILED"],
      default: "IN_PROGRESS",
      required: true,
    },
    response: {
      type: Schema.Types.Mixed,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // MongoDB TTL index to auto-expire old idempotency records (e.g. after 14 days)
    },
  },
  {
    timestamps: true,
  }
);

IdempotencyRecordSchema.index({ businessId: 1, dealershipId: 1, key: 1 });

export const IdempotencyRecord: Model<IdempotencyRecordDocument> =
  mongoose.models.IdempotencyRecord ||
  mongoose.model<IdempotencyRecordDocument>("IdempotencyRecord", IdempotencyRecordSchema);
