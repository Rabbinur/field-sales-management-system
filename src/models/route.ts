import mongoose, { Schema, Model } from "mongoose";
import { RouteStatus } from "@/types/field-operations";

export interface RouteStopSubDocument {
  outletId: string;
  sequenceOrder: number;
  stopName?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface RouteDocument extends mongoose.Document {
  routeId: string;
  routeCode: string;
  name: string;
  description?: string;
  dealershipId: string;
  businessId: string;
  beatId?: string;
  assignedSrId?: string;
  outlets: RouteStopSubDocument[];
  status: RouteStatus;
  createdBy?: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RouteStopSchema = new Schema<RouteStopSubDocument>(
  {
    outletId: {
      type: String,
      required: true,
      trim: true,
    },
    sequenceOrder: {
      type: Number,
      required: true,
      min: 1,
    },
    stopName: {
      type: String,
      trim: true,
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
  },
  { _id: false }
);

const RouteSchema = new Schema<RouteDocument>(
  {
    routeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    routeCode: {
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
    description: {
      type: String,
      trim: true,
      maxlength: 500,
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
    beatId: {
      type: String,
      trim: true,
      index: true,
    },
    assignedSrId: {
      type: String,
      trim: true,
      index: true,
    },
    outlets: {
      type: [RouteStopSchema],
      default: [],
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

// Prevent duplicate route codes within the same dealership
RouteSchema.index({ dealershipId: 1, routeCode: 1 }, { unique: true });

// Multi-tenant indexes
RouteSchema.index({ businessId: 1, dealershipId: 1, status: 1 });
RouteSchema.index({ dealershipId: 1, assignedSrId: 1, status: 1 });
RouteSchema.index({ name: "text", routeCode: "text", description: "text" });

export const Route: Model<RouteDocument> =
  mongoose.models.Route || mongoose.model<RouteDocument>("Route", RouteSchema);
