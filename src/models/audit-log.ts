import mongoose, { Schema, Model } from "mongoose";
import type { AuditActorType, AuditOutcome } from "@/types/notifications-audit";

export interface AuditLogDocument extends mongoose.Document {
  auditId: string;
  auditNumber: string;
  businessId: string;
  dealershipId?: string | null;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  actorType: AuditActorType;
  eventCategory: string;
  action: string;
  resourceType: string;
  resourceId: string;
  description: string;
  outcome: AuditOutcome;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  changedFields: string[];
  metadata?: Record<string, unknown>;
  correlationId: string;
  requestId?: string | null;
  source: string;
  occurredAt: Date;
  createdAt: Date;
}

const AuditLogSchema = new Schema<AuditLogDocument>(
  {
    auditId: { type: String, required: true, unique: true, trim: true, index: true },
    auditNumber: { type: String, required: true, trim: true },
    businessId: { type: String, required: true, trim: true },
    dealershipId: { type: String, default: null },
    actorUserId: { type: String, required: true, trim: true },
    actorName: { type: String, required: true, trim: true },
    actorRole: { type: String, required: true, trim: true },
    actorType: {
      type: String,
      enum: ["USER", "SYSTEM", "BACKGROUND_WORKER", "ERP_PROVIDER"],
      default: "USER",
    },
    eventCategory: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    resourceType: { type: String, required: true, trim: true },
    resourceId: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    outcome: {
      type: String,
      enum: ["SUCCESS", "FAILURE", "DENIED"],
      default: "SUCCESS",
    },
    beforeSnapshot: { type: Schema.Types.Mixed, default: null },
    afterSnapshot: { type: Schema.Types.Mixed, default: null },
    changedFields: { type: [String], default: [] },
    metadata: { type: Schema.Types.Mixed, default: {} },
    correlationId: { type: String, required: true, trim: true },
    requestId: { type: String, default: null },
    source: { type: String, required: true, default: "WEB_API" },
    occurredAt: { type: Date, default: () => new Date() },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ businessId: 1, occurredAt: -1 });
AuditLogSchema.index({ businessId: 1, dealershipId: 1, occurredAt: -1 });
AuditLogSchema.index({ businessId: 1, resourceType: 1, resourceId: 1, occurredAt: -1 });
AuditLogSchema.index({ businessId: 1, actorUserId: 1, occurredAt: -1 });
AuditLogSchema.index({ correlationId: 1 });

export const AuditLog: Model<AuditLogDocument> =
  mongoose.models.AuditLog ||
  mongoose.model<AuditLogDocument>("AuditLog", AuditLogSchema);
