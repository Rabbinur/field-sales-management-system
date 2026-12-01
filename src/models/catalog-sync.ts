import mongoose, { Schema, Model } from "mongoose";

export interface CatalogSyncDocument extends mongoose.Document {
  businessId: string;
  syncId: string;
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED" | "PARTIAL";
  providerType: string;
  productsFetched: number;
  productsUpserted: number;
  errorsCount: number;
  errorMessage?: string | null;
  startedAt: Date;
  completedAt?: Date | null;
  durationMs?: number | null;
  triggeredBy?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const CatalogSyncSchema = new Schema<CatalogSyncDocument>(
  {
    businessId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    syncId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["IN_PROGRESS", "COMPLETED", "FAILED", "PARTIAL"],
      default: "IN_PROGRESS",
      required: true,
      index: true,
    },
    providerType: {
      type: String,
      default: "MOCK",
      required: true,
      trim: true,
    },
    productsFetched: {
      type: Number,
      default: 0,
      required: true,
    },
    productsUpserted: {
      type: Number,
      default: 0,
      required: true,
    },
    errorsCount: {
      type: Number,
      default: 0,
      required: true,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
      required: true,
      index: true,
    },
    completedAt: {
      type: Date,
    },
    durationMs: {
      type: Number,
    },
    triggeredBy: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

CatalogSyncSchema.index({ businessId: 1, startedAt: -1 });
CatalogSyncSchema.index({ businessId: 1, status: 1 });

export const CatalogSync: Model<CatalogSyncDocument> =
  mongoose.models.CatalogSync ||
  mongoose.model<CatalogSyncDocument>("CatalogSync", CatalogSyncSchema);
