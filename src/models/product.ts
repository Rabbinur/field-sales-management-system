import mongoose, { Schema, Model } from "mongoose";

export interface ProductDocument extends mongoose.Document {
  businessId: string;
  dealershipId?: string;
  erpProductId: string;
  sku: string;
  name: string;
  description?: string;
  category: string;
  unit: string;
  basePrice: number;
  currency: string;
  isActive: boolean;
  isMock: boolean;
  sourceProvider: string;
  lastSyncedAt: Date;
  erpUpdatedAt?: Date;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<ProductDocument>(
  {
    businessId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    dealershipId: {
      type: String,
      index: true,
      trim: true,
    },
    erpProductId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    currency: {
      type: String,
      required: true,
      default: "BDT",
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
      index: true,
    },
    isMock: {
      type: Boolean,
      default: true,
      required: true,
    },
    sourceProvider: {
      type: String,
      default: "MOCK",
      required: true,
      trim: true,
    },
    lastSyncedAt: {
      type: Date,
      default: Date.now,
      required: true,
      index: true,
    },
    erpUpdatedAt: {
      type: Date,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index enforcing tenant-scoped SKU uniqueness
ProductSchema.index({ businessId: 1, sku: 1 }, { unique: true });
// Compound index for ERP product identifier per tenant
ProductSchema.index({ businessId: 1, erpProductId: 1 }, { unique: true });
// Compound index for catalog querying and category filtering
ProductSchema.index({ businessId: 1, category: 1, isActive: 1 });
// Compound index for sorted catalog listing & incremental sync pulls
ProductSchema.index({ businessId: 1, isActive: 1, name: 1 });
ProductSchema.index({ businessId: 1, updatedAt: 1 });

export const Product: Model<ProductDocument> =
  mongoose.models.Product || mongoose.model<ProductDocument>("Product", ProductSchema);
