import mongoose, { Schema, Model } from "mongoose";
import type {
  TargetHistoryEventDTO,
  TargetLevel,
  TargetMetric,
  TargetPeriodType,
  TargetStatus,
} from "@/types/targets-analytics";

export interface SalesTargetDocument extends mongoose.Document {
  targetId: string;
  targetNumber: string;
  businessId: string;
  parentTargetId: string | null;
  targetLevel: TargetLevel;
  dealershipId: string | null;
  dealershipName: string | null;
  srId: string | null;
  srName: string | null;
  targetName: string;
  targetMetric: TargetMetric;
  periodType: TargetPeriodType;
  periodStart: string;
  periodEnd: string;
  timezone: string;
  targetValue: number;
  allocatedValue: number;
  unit: string;
  currency: string;
  status: TargetStatus;
  notes: string;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  history: TargetHistoryEventDTO[];
  createdAt: Date;
  updatedAt: Date;
}

const TargetHistorySchema = new Schema<TargetHistoryEventDTO>(
  {
    event: { type: String, required: true },
    fromStatus: { type: String },
    toStatus: { type: String },
    note: { type: String, required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const SalesTargetSchema = new Schema<SalesTargetDocument>(
  {
    targetId: { type: String, required: true, unique: true, trim: true, index: true },
    targetNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    parentTargetId: { type: String, default: null, index: true },
    targetLevel: {
      type: String,
      enum: ["COMPANY", "DEALERSHIP", "SALES_REPRESENTATIVE"],
      required: true,
    },
    dealershipId: { type: String, default: null },
    dealershipName: { type: String, default: null },
    srId: { type: String, default: null },
    srName: { type: String, default: null },
    targetName: { type: String, required: true, trim: true },
    targetMetric: {
      type: String,
      enum: ["SALES_REVENUE", "ORDER_COUNT", "PRODUCT_QUANTITY", "VISIT_COUNT", "UNIQUE_OUTLET_VISITS"],
      required: true,
    },
    periodType: {
      type: String,
      enum: ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"],
      required: true,
    },
    periodStart: { type: String, required: true },
    periodEnd: { type: String, required: true },
    timezone: { type: String, default: "Asia/Dhaka" },
    targetValue: { type: Number, required: true, min: 0.01 },
    allocatedValue: { type: Number, default: 0, min: 0 },
    unit: { type: String, required: true, default: "BDT" },
    currency: { type: String, required: true, default: "BDT" },
    status: {
      type: String,
      enum: ["DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "CANCELLED", "EXPIRED"],
      default: "ACTIVE",
    },
    notes: { type: String, default: "" },
    createdBy: { type: String, required: true },
    createdByName: { type: String, required: true },
    updatedBy: { type: String, required: true },
    history: { type: [TargetHistorySchema], default: [] },
  },
  { timestamps: true }
);

SalesTargetSchema.index({ businessId: 1, targetNumber: 1 }, { unique: true });
SalesTargetSchema.index({ businessId: 1, dealershipId: 1, periodStart: 1, periodEnd: 1 });
SalesTargetSchema.index({ businessId: 1, srId: 1, periodStart: 1, periodEnd: 1 });
SalesTargetSchema.index({ businessId: 1, targetLevel: 1, targetMetric: 1, status: 1 });

export const SalesTarget: Model<SalesTargetDocument> =
  mongoose.models.SalesTarget ||
  mongoose.model<SalesTargetDocument>("SalesTarget", SalesTargetSchema);
