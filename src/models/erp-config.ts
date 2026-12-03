import mongoose, { Schema, Model } from "mongoose";
import { ERPProviderType } from "@/types/erp/config";

export interface ERPConfigDocument extends mongoose.Document {
  businessId: string;
  dealershipId?: string;
  providerType: ERPProviderType;
  baseUrl: string;
  syncIntervalMinutes: number;
  syncProductsEnabled: boolean;
  syncCustomersEnabled: boolean;
  syncPricesEnabled: boolean;
  syncStockEnabled: boolean;
  realtimeOrdersEnabled: boolean;
  isMock: boolean;
  lastSyncAt?: Date | null;
  lastHealthCheckAt?: Date | null;
  encryptedCredentials?: {
    iv: string;
    authTag: string;
    ciphertext: string;
    version: number;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const ERPConfigSchema = new Schema<ERPConfigDocument>(
  {
    businessId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    dealershipId: {
      type: String,
      trim: true,
      index: true,
    },
    providerType: {
      type: String,
      enum: ["MOCK", "MOTHER_ERP"],
      default: "MOTHER_ERP",
      required: true,
    },
    baseUrl: {
      type: String,
      default: "https://mock-erp.internal/api/v1",
      trim: true,
    },
    syncIntervalMinutes: {
      type: Number,
      default: 60,
    },
    syncProductsEnabled: {
      type: Boolean,
      default: true,
    },
    syncCustomersEnabled: {
      type: Boolean,
      default: true,
    },
    syncPricesEnabled: {
      type: Boolean,
      default: true,
    },
    syncStockEnabled: {
      type: Boolean,
      default: true,
    },
    realtimeOrdersEnabled: {
      type: Boolean,
      default: true,
    },
    isMock: {
      type: Boolean,
      default: false,
    },
    lastSyncAt: {
      type: Date,
    },
    lastHealthCheckAt: {
      type: Date,
    },
    encryptedCredentials: {
      iv: { type: String },
      authTag: { type: String },
      ciphertext: { type: String },
      version: { type: Number, default: 1 },
    },
  },
  {
    timestamps: true,
  }
);

ERPConfigSchema.index({ businessId: 1, dealershipId: 1 }, { unique: true });

export const ERPConfig: Model<ERPConfigDocument> =
  mongoose.models.ERPConfig ||
  mongoose.model<ERPConfigDocument>("ERPConfig", ERPConfigSchema);
