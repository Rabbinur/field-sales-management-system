import mongoose, { Schema, Model } from "mongoose";
import {
  PreOrderStatus,
  PreOrderErpSyncStatus,
  PreOrderSource,
  PreOrderItemDTO,
  PreOrderHistoryEventDTO,
} from "@/types/pre-orders/pre-order";

export interface PreOrderDocument extends mongoose.Document {
  preOrderNumber: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  createdBy: string;
  createdByName: string;
  idempotencyKey?: string;
  source: PreOrderSource;
  items: PreOrderItemDTO[];
  totalQuantity: number;
  subtotal: number;
  totalDiscount: number;
  totalAmount: number;
  currency: string;
  status: PreOrderStatus;
  erpSyncStatus: PreOrderErpSyncStatus;
  expectedAvailabilityDate?: Date | null;
  notes?: string;
  internalNotes?: string;
  cancellationReason?: string | null;
  rejectionReason?: string | null;
  submittedAt?: Date | null;
  confirmedAt?: Date | null;
  statusHistory: PreOrderHistoryEventDTO[];
  createdAt: Date;
  updatedAt: Date;
}

const PreOrderItemSchema = new Schema<PreOrderItemDTO>(
  {
    productId: { type: String, required: true },
    erpProductId: { type: String, required: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    productName: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    requestedQuantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    discountPercentage: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: { type: Number, default: 0, min: 0 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const PreOrderHistorySchema = new Schema<PreOrderHistoryEventDTO>(
  {
    status: { type: String, required: true },
    previousStatus: { type: String },
    note: { type: String, required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const PreOrderSchema = new Schema<PreOrderDocument>(
  {
    preOrderNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    dealershipId: { type: String, required: true, trim: true, index: true },
    dealershipName: { type: String, required: true, trim: true },
    dealershipCode: { type: String, required: true, trim: true },
    createdBy: { type: String, required: true, trim: true, index: true },
    createdByName: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, trim: true, sparse: true },
    source: {
      type: String,
      enum: ["WEB_PORTAL", "SR_MOBILE"],
      default: "WEB_PORTAL",
    },
    items: { type: [PreOrderItemSchema], required: true },
    totalQuantity: { type: Number, required: true, min: 1 },
    subtotal: { type: Number, required: true, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "BDT" },
    status: {
      type: String,
      enum: [
        "DRAFT",
        "SUBMITTED",
        "UNDER_REVIEW",
        "CONFIRMED",
        "PARTIALLY_AVAILABLE",
        "READY_FOR_FULFILLMENT",
        "CANCELLED",
        "REJECTED",
      ],
      default: "DRAFT",
      index: true,
    },
    erpSyncStatus: {
      type: String,
      enum: ["NOT_APPLICABLE"],
      default: "NOT_APPLICABLE",
    },
    expectedAvailabilityDate: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500 },
    internalNotes: { type: String, trim: true, maxlength: 500 },
    cancellationReason: { type: String, default: null },
    rejectionReason: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    statusHistory: { type: [PreOrderHistorySchema], default: [] },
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

PreOrderSchema.index({ businessId: 1, preOrderNumber: 1 }, { unique: true });
PreOrderSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
PreOrderSchema.index({ businessId: 1, dealershipId: 1, createdAt: -1 });
PreOrderSchema.index({ businessId: 1, createdBy: 1, createdAt: -1 });
PreOrderSchema.index({ businessId: 1, status: 1, createdAt: -1 });

export const PreOrder: Model<PreOrderDocument> =
  mongoose.models.PreOrder ||
  mongoose.model<PreOrderDocument>("PreOrder", PreOrderSchema);
