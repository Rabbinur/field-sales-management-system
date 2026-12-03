import mongoose, { Schema, Model } from "mongoose";
import type { NotificationCategory, NotificationStatus } from "@/types/notifications-audit";

export interface NotificationDocument extends mongoose.Document {
  notificationId: string;
  notificationNumber: string;
  businessId: string;
  dealershipId?: string | null;
  recipientUserId: string;
  deduplicationKey: string;
  notificationType: string;
  category: NotificationCategory;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string | null;
  metadata?: Record<string, unknown>;
  status: NotificationStatus;
  isRead: boolean;
  readAt?: Date | null;
  deliveredAt: Date;
  archivedAt?: Date | null;
  expiresAt?: Date | null;
  sourceType: string;
  sourceId: string;
  sourceEventId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<NotificationDocument>(
  {
    notificationId: { type: String, required: true, unique: true, trim: true, index: true },
    notificationNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true, index: true },
    dealershipId: { type: String, default: null },
    recipientUserId: { type: String, required: true, trim: true },
    deduplicationKey: { type: String, required: true, trim: true },
    notificationType: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "ORDERS",
        "PRE_ORDERS",
        "CUSTOM_ORDERS",
        "FIELD_OPERATIONS",
        "ERP",
        "RECONCILIATION",
        "TARGETS",
        "SYSTEM",
        "SECURITY",
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    actionUrl: { type: String, default: null },
    actionLabel: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["UNREAD", "READ", "ARCHIVED", "EXPIRED"],
      default: "UNREAD",
    },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: () => new Date() },
    archivedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    sourceType: { type: String, required: true, trim: true },
    sourceId: { type: String, required: true, trim: true },
    sourceEventId: { type: String, default: null },
  },
  { timestamps: true }
);

NotificationSchema.index({ businessId: 1, recipientUserId: 1, status: 1, createdAt: -1 });
NotificationSchema.index({ businessId: 1, recipientUserId: 1, isRead: 1 });
NotificationSchema.index({ recipientUserId: 1, deduplicationKey: 1 }, { unique: true });
NotificationSchema.index({ expiresAt: 1 });
NotificationSchema.index({ sourceType: 1, sourceId: 1 });

export const Notification: Model<NotificationDocument> =
  mongoose.models.Notification ||
  mongoose.model<NotificationDocument>("Notification", NotificationSchema);
