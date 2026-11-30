import mongoose, { Schema, Model } from "mongoose";
import { VisitStatus, VisitOutcome } from "@/types/field-operations";

export interface VisitLocationStampDoc {
  timestamp: Date;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  verified?: boolean;
}

export interface VisitDocument extends mongoose.Document {
  visitId: string;
  outletId: string;
  dealershipId: string;
  businessId: string;
  srId: string;
  beatId?: string;
  routeId?: string;
  plannedDate: string; // YYYY-MM-DD format
  status: VisitStatus;
  checkIn?: VisitLocationStampDoc | null;
  checkOut?: VisitLocationStampDoc | null;
  durationMinutes: number;
  notes: string;
  outcome?: VisitOutcome | null;
  cancellationReason?: string | null;
  idempotencyKey?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const VisitLocationStampSchema = new Schema<VisitLocationStampDoc>(
  {
    timestamp: {
      type: Date,
      required: true,
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
    accuracy: {
      type: Number,
      default: null,
    },
    verified: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const VisitSchema = new Schema<VisitDocument>(
  {
    visitId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    outletId: {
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
    businessId: {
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
    beatId: {
      type: String,
      trim: true,
      index: true,
    },
    routeId: {
      type: String,
      trim: true,
      index: true,
    },
    plannedDate: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "MISSED"],
      default: "PLANNED",
      index: true,
    },
    checkIn: {
      type: VisitLocationStampSchema,
      default: null,
    },
    checkOut: {
      type: VisitLocationStampSchema,
      default: null,
    },
    durationMinutes: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      default: "",
      maxlength: 2000,
    },
    outcome: {
      type: String,
      enum: [
        "ORDER_COLLECTED",
        "NO_ORDER",
        "OUTLET_CLOSED",
        "FOLLOW_UP_REQUIRED",
        "INQUIRY",
        "OTHER",
      ],
      default: null,
    },
    cancellationReason: {
      type: String,
      maxlength: 500,
    },
    idempotencyKey: {
      type: String,
      sparse: true,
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

// Performance & tenancy indexes
VisitSchema.index({ businessId: 1, dealershipId: 1, plannedDate: 1, status: 1 });
VisitSchema.index({ dealershipId: 1, srId: 1, plannedDate: 1 });
VisitSchema.index({ srId: 1, status: 1 }); // Quick lookup for active check-ins
VisitSchema.index({ outletId: 1, createdAt: -1 }); // Outlet visit history

// Database-enforced concurrency constraint: At most ONE active (IN_PROGRESS) visit per SR
VisitSchema.index(
  { srId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "IN_PROGRESS" },
    name: "unique_active_visit_per_sr",
  }
);

export const Visit: Model<VisitDocument> =
  mongoose.models.Visit || mongoose.model<VisitDocument>("Visit", VisitSchema);
