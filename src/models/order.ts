import mongoose, { Schema, Model } from "mongoose";
import {
  OrderStatus,
  ERPSyncStatus,
  OrderSource,
  OrderItemDTO,
  OrderTimelineEventDTO,
} from "@/types/orders/order";

export interface OrderDocument extends mongoose.Document {
  orderNumber: string;
  businessId: string;
  dealershipId: string;
  dealershipName: string;
  dealershipCode: string;
  erpCustomerId: string;
  salesRepId: string;
  salesRepName: string;
  erpOrderId?: string | null;
  idempotencyKey: string;
  source: OrderSource;
  items: OrderItemDTO[];
  totalQuantity: number;
  subtotal: number;
  totalDiscount: number;
  grandTotal: number;
  currency: string;
  status: OrderStatus;
  erpSyncStatus: ERPSyncStatus;
  notes?: string;
  failureReason?: string | null;
  erpMessage?: string | null;
  erpResponseMetadata?: Record<string, unknown>;
  isMock: boolean;
  submittedAt: Date;
  erpAcceptedAt?: Date | null;
  timeline: OrderTimelineEventDTO[];
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<OrderItemDTO>(
  {
    productId: { type: String, required: true },
    erpProductId: { type: String, required: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    discountPercentage: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: { type: Number, default: 0, min: 0 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OrderTimelineSchema = new Schema<OrderTimelineEventDTO>(
  {
    status: { type: String, required: true },
    erpSyncStatus: { type: String, required: true },
    message: { type: String, required: true },
    timestamp: { type: String, required: true },
    actorId: { type: String },
  },
  { _id: false }
);

const OrderSchema = new Schema<OrderDocument>(
  {
    orderNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    dealershipId: { type: String, required: true, trim: true, index: true },
    dealershipName: { type: String, required: true, trim: true },
    dealershipCode: { type: String, required: true, trim: true },
    erpCustomerId: { type: String, required: true, trim: true },
    salesRepId: { type: String, required: true, trim: true, index: true },
    salesRepName: { type: String, required: true, trim: true },
    erpOrderId: { type: String, default: null, sparse: true, index: true },
    idempotencyKey: { type: String, required: true, trim: true },
    source: {
      type: String,
      enum: ["WEB_PORTAL", "SR_MOBILE"],
      default: "WEB_PORTAL",
    },
    items: { type: [OrderItemSchema], required: true },
    totalQuantity: { type: Number, required: true, min: 1 },
    subtotal: { type: Number, required: true, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "BDT" },
    status: {
      type: String,
      enum: [
        "DRAFT",
        "SUBMITTED",
        "PENDING_ERP",
        "ERP_ACCEPTED",
        "ERP_REJECTED",
        "HELD_FOR_CREDIT",
        "FAILED",
      ],
      default: "PENDING_ERP",
      index: true,
    },
    erpSyncStatus: {
      type: String,
      enum: [
        "NOT_SUBMITTED",
        "PENDING",
        "ACCEPTED",
        "REJECTED",
        "HELD_FOR_CREDIT",
        "FAILED",
        "TIMEOUT_UNKNOWN",
      ],
      default: "PENDING",
    },
    notes: { type: String, trim: true, maxlength: 500 },
    failureReason: { type: String, default: null },
    erpMessage: { type: String, default: null },
    erpResponseMetadata: { type: Schema.Types.Mixed, default: {} },
    isMock: { type: Boolean, default: true },
    submittedAt: { type: Date, default: Date.now },
    erpAcceptedAt: { type: Date, default: null },
    timeline: { type: [OrderTimelineSchema], default: [] },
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

OrderSchema.index({ businessId: 1, orderNumber: 1 }, { unique: true });
OrderSchema.index({ businessId: 1, idempotencyKey: 1 }, { unique: true });
OrderSchema.index({ businessId: 1, dealershipId: 1, createdAt: -1 });
OrderSchema.index({ businessId: 1, salesRepId: 1, createdAt: -1 });
OrderSchema.index({ businessId: 1, status: 1, createdAt: -1 });
OrderSchema.index({ businessId: 1, updatedAt: 1 });

export const Order: Model<OrderDocument> =
  mongoose.models.Order || mongoose.model<OrderDocument>("Order", OrderSchema);
