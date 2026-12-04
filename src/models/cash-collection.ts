import mongoose, { Schema, Model } from "mongoose";

export interface CashCollectionDocument extends mongoose.Document {
  collectionId: string;
  clientCollectionUuid: string;
  idempotencyKey: string;
  businessId: string;
  dealershipId: string;
  srId: string;
  srName: string;
  outletId: string;
  outletName: string;
  erpCustomerId?: string;
  orderId?: string;
  amount: number;
  paymentMethod: "cash";
  collectedAt: Date;
  deviceId?: string;
  localReceiptNumber: string;
  officialReceiptNumber: string;
  serverCollectionId?: string;
  transactionReference?: string;
  notes?: string;
  status: "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";
  erpSyncStatus: "SUBMITTED_TO_ERP" | "PENDING_ERP_LINK" | "REJECTED";
  rejectionReason?: string;
  verifiedAt?: Date;
  verifiedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CashCollectionSchema = new Schema<CashCollectionDocument>(
  {
    collectionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    clientCollectionUuid: {
      type: String,
      required: true,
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
      trim: true,
      index: true,
    },
    dealershipId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    srId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    srName: {
      type: String,
      default: "",
      trim: true,
    },
    outletId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    outletName: {
      type: String,
      required: true,
      trim: true,
    },
    erpCustomerId: {
      type: String,
      trim: true,
    },
    orderId: {
      type: String,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    paymentMethod: {
      type: String,
      enum: ["cash"],
      default: "cash",
      required: true,
    },
    collectedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    deviceId: {
      type: String,
      trim: true,
    },
    localReceiptNumber: {
      type: String,
      required: true,
      trim: true,
    },
    officialReceiptNumber: {
      type: String,
      required: true,
      trim: true,
    },
    serverCollectionId: {
      type: String,
      trim: true,
    },
    transactionReference: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    status: {
      type: String,
      enum: ["PENDING_VERIFICATION", "VERIFIED", "REJECTED"],
      default: "PENDING_VERIFICATION",
      required: true,
      index: true,
    },
    erpSyncStatus: {
      type: String,
      enum: ["SUBMITTED_TO_ERP", "PENDING_ERP_LINK", "REJECTED"],
      default: "PENDING_ERP_LINK",
      required: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    verifiedAt: {
      type: Date,
    },
    verifiedBy: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

CashCollectionSchema.index({ businessId: 1, srId: 1, updatedAt: -1 });
CashCollectionSchema.index({ businessId: 1, dealershipId: 1, status: 1 });

export const CashCollection: Model<CashCollectionDocument> =
  mongoose.models.CashCollection ||
  mongoose.model<CashCollectionDocument>("CashCollection", CashCollectionSchema);
