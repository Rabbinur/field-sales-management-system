import mongoose, { Schema, Model } from "mongoose";
import { BeatStatus, WeekDay } from "@/types/field-operations";

export interface BeatDocument extends mongoose.Document {
  beatId: string;
  beatCode: string;
  name: string;
  description?: string;
  dealershipId: string;
  businessId: string;
  assignedSrId?: string;
  plannedVisitDays: WeekDay[];
  outletIds: string[];
  status: BeatStatus;
  createdBy?: string;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BeatSchema = new Schema<BeatDocument>(
  {
    beatId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    beatCode: {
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
    assignedSrId: {
      type: String,
      trim: true,
      index: true,
    },
    plannedVisitDays: {
      type: [String],
      enum: [
        "MONDAY",
        "TUESDAY",
        "WEDNESDAY",
        "THURSDAY",
        "FRIDAY",
        "SATURDAY",
        "SUNDAY",
      ],
      default: [],
    },
    outletIds: {
      type: [String],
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

// Prevent duplicate beat codes within the same dealership
BeatSchema.index({ dealershipId: 1, beatCode: 1 }, { unique: true });

// Scoped query indexes
BeatSchema.index({ businessId: 1, dealershipId: 1, status: 1 });
BeatSchema.index({ dealershipId: 1, assignedSrId: 1, status: 1 });
BeatSchema.index({ name: "text", beatCode: "text", description: "text" });

export const Beat: Model<BeatDocument> =
  mongoose.models.Beat || mongoose.model<BeatDocument>("Beat", BeatSchema);
