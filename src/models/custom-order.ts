import mongoose, { Schema, Model } from "mongoose";
import {
  CustomOrderStatus,
  ValidationCertainty,
  CustomPricingStatus,
  CustomErpSyncStatus,
  CustomOrderSource,
  CustomOrderHistoryEventDTO,
} from "@/types/custom-orders/custom-order";

export interface CustomOrderDocument extends mongoose.Document {
  customOrderNumber: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  createdBy: string;
  createdByName: string;
  idempotencyKey?: string;
  source: CustomOrderSource;
  customerReference?: string;
  title: string;
  description: string;
  specifications: string;
  referenceSku?: string;
  requestedQuantity: number;
  unit: string;
  customerNotes?: string;
  internalNotes?: string;
  pricingStatus: CustomPricingStatus;
  estimatedUnitPrice?: number | null;
  confirmedUnitPrice?: number | null;
  estimatedTotal?: number | null;
  confirmedTotal?: number | null;
  currency: string;
  status: CustomOrderStatus;
  validationCertainty: ValidationCertainty;
  erpSyncStatus: CustomErpSyncStatus;
  degradedModeCaptured: boolean;
  degradedReason?: string | null;
  erpOrderId?: string | null;
  retryCount: number;
  lastRetryAt?: Date | null;
  failureReason?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  submittedAt?: Date | null;
  approvedAt?: Date | null;
  erpAcceptedAt?: Date | null;
  statusHistory: CustomOrderHistoryEventDTO[];
  createdAt: Date;
  updatedAt: Date;
}

const CustomOrderHistorySchema = new Schema<CustomOrderHistoryEventDTO>(
  {
    status: { type: String, required: true },
    previousStatus: { type: String },
    validationCertainty: { type: String, required: true },
    note: { type: String, required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const CustomOrderSchema = new Schema<CustomOrderDocument>(
  {
    customOrderNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    dealershipId: { type: String, required: true, trim: true, index: true },
    dealershipName: { type: String, required: true, trim: true },
    dealershipCode: { type: String, required: true, trim: true },
    createdBy: { type: String, required: true, trim: true, index: true },
    createdByName: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, trim: true, sparse: true },
    source: { type: String, enum: ["WEB_PORTAL", "SR_MOBILE"], default: "WEB_PORTAL" },
    customerReference: { type: String, trim: true, maxlength: 100 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    specifications: { type: String, required: true, trim: true, maxlength: 2000 },
    referenceSku: { type: String, trim: true, uppercase: true },
    requestedQuantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true, trim: true },
    customerNotes: { type: String, trim: true, maxlength: 500 },
    internalNotes: { type: String, trim: true, maxlength: 500 },
    pricingStatus: {
      type: String,
      enum: ["UNPRICED", "ESTIMATED", "CONFIRMED"],
      default: "UNPRICED",
    },
    estimatedUnitPrice: { type: Number, default: null },
    confirmedUnitPrice: { type: Number, default: null },
    estimatedTotal: { type: Number, default: null },
    confirmedTotal: { type: Number, default: null },
    currency: { type: String, default: "BDT" },
    status: {
      type: String,
      enum: [
        "DRAFT",
        "SUBMITTED",
        "UNDER_REVIEW",
        "AWAITING_CUSTOMER_CONFIRMATION",
        "APPROVED",
        "PENDING_ERP",
        "ERP_ACCEPTED",
        "ERP_REJECTED",
        "REJECTED",
        "CANCELLED",
      ],
      default: "DRAFT",
      index: true,
    },
    validationCertainty: {
      type: String,
      enum: [
        "LOCALLY_VALIDATED",
        "ERP_VALIDATION_PENDING",
        "ERP_VALIDATED",
        "VALIDATION_FAILED",
      ],
      default: "LOCALLY_VALIDATED",
    },
    erpSyncStatus: {
      type: String,
      enum: [
        "NOT_SUBMITTED",
        "DEGRADED_PENDING",
        "PENDING",
        "ACCEPTED",
        "REJECTED",
        "UNSUPPORTED_CAPABILITY",
        "FAILED",
      ],
      default: "NOT_SUBMITTED",
    },
    degradedModeCaptured: { type: Boolean, default: false, index: true },
    degradedReason: { type: String, default: null },
    erpOrderId: { type: String, default: null, sparse: true },
    retryCount: { type: Number, default: 0 },
    lastRetryAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
    rejectionReason: { type: String, default: null },
    cancellationReason: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    approvedAt: { type: Date, default: null },
    erpAcceptedAt: { type: Date, default: null },
    statusHistory: { type: [CustomOrderHistorySchema], default: [] },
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

CustomOrderSchema.index({ businessId: 1, customOrderNumber: 1 }, { unique: true });
CustomOrderSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
CustomOrderSchema.index({ businessId: 1, dealershipId: 1, createdAt: -1 });
CustomOrderSchema.index({ businessId: 1, createdBy: 1, createdAt: -1 });
CustomOrderSchema.index({ businessId: 1, status: 1, createdAt: -1 });
CustomOrderSchema.index({ businessId: 1, degradedModeCaptured: 1, validationCertainty: 1 });

export const CustomOrder: Model<CustomOrderDocument> =
  mongoose.models.CustomOrder ||
  mongoose.model<CustomOrderDocument>("CustomOrder", CustomOrderSchema);
