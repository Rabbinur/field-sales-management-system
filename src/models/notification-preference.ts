import mongoose, { Schema, Model } from "mongoose";
import type { NotificationCategory } from "@/types/notifications-audit";

export interface NotificationPreferenceDocument extends mongoose.Document {
  businessId: string;
  userId: string;
  inAppEnabled: boolean;
  enabledCategories: NotificationCategory[];
  mutedEventTypes: string[];
  createdAt: Date;
  updatedAt: Date;
}

const DEFAULT_CATEGORIES: NotificationCategory[] = [
  "ORDERS",
  "PRE_ORDERS",
  "CUSTOM_ORDERS",
  "FIELD_OPERATIONS",
  "ERP",
  "RECONCILIATION",
  "TARGETS",
  "SYSTEM",
  "SECURITY",
];

const NotificationPreferenceSchema = new Schema<NotificationPreferenceDocument>(
  {
    businessId: { type: String, required: true, trim: true },
    userId: { type: String, required: true, trim: true },
    inAppEnabled: { type: Boolean, default: true },
    enabledCategories: { type: [String], default: DEFAULT_CATEGORIES },
    mutedEventTypes: { type: [String], default: [] },
  },
  { timestamps: true }
);

NotificationPreferenceSchema.index({ businessId: 1, userId: 1 }, { unique: true });

export const NotificationPreference: Model<NotificationPreferenceDocument> =
  mongoose.models.NotificationPreference ||
  mongoose.model<NotificationPreferenceDocument>(
    "NotificationPreference",
    NotificationPreferenceSchema
  );
