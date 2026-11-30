import mongoose, { Schema, Model } from "mongoose";
import { OutletStatus } from "@/types/field-operations";

export interface OutletDocument extends mongoose.Document {
  outletId: string;
  outletCode: string;
  name: string;
  ownerName: string;
  phone: string;
  email?: string;
  address: string;
  dealershipId: string;
  businessId: string;
  assignedSrId?: string;
  latitude?: number | null;
  longitude?: number | null;
  status: OutletStatus;
  createdBy?: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OutletSchema = new Schema<OutletDocument>(
  {
    outletId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    outletCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    ownerName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      minlength: 6,
      maxlength: 20,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 250,
    },
    dealershipId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    businessId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    assignedSrId: {
      type: String,
      trim: true,
      index: true,
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    createdBy: {
      type: String,
    },
    updatedBy: {
      type: String,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, any>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate outlet codes within the same dealership
OutletSchema.index({ dealershipId: 1, outletCode: 1 }, { unique: true });

// Multi-tenant scoped indexes for search, filtering, and SR routing
OutletSchema.index({ businessId: 1, dealershipId: 1, status: 1 });
OutletSchema.index({ dealershipId: 1, assignedSrId: 1, status: 1 });
OutletSchema.index({
  name: "text",
  outletCode: "text",
  ownerName: "text",
  phone: "text",
});

export const Outlet: Model<OutletDocument> =
  mongoose.models.Outlet ||
  mongoose.model<OutletDocument>("Outlet", OutletSchema);
