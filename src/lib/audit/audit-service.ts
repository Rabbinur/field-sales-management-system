import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { AuditLog, type AuditLogDocument } from "@/models/audit-log";
import type { AuditActorType, AuditLogDTO, AuditOutcome, NotificationCategory } from "@/types/notifications-audit";
import { computeChangedFields, redactSensitiveData } from "./redactor";

export interface RecordAuditEventInput {
  businessId: string;
  dealershipId?: string | null;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  actorType?: AuditActorType;
  eventCategory: NotificationCategory | "AUTH";
  action: string;
  resourceType: string;
  resourceId: string;
  description: string;
  outcome?: AuditOutcome;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  correlationId?: string;
  requestId?: string | null;
  source?: string;
}

export function toAuditLogDTO(doc: AuditLogDocument): AuditLogDTO {
  return {
    auditId: doc.auditId,
    auditNumber: doc.auditNumber,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    actorUserId: doc.actorUserId,
    actorName: doc.actorName,
    actorRole: doc.actorRole,
    actorType: doc.actorType,
    eventCategory: doc.eventCategory as AuditLogDTO["eventCategory"],
    action: doc.action,
    resourceType: doc.resourceType,
    resourceId: doc.resourceId,
    description: doc.description,
    outcome: doc.outcome,
    beforeSnapshot: doc.beforeSnapshot ?? null,
    afterSnapshot: doc.afterSnapshot ?? null,
    changedFields: doc.changedFields || [],
    metadata: doc.metadata ?? {},
    correlationId: doc.correlationId,
    requestId: doc.requestId ?? null,
    source: doc.source,
    occurredAt: doc.occurredAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * Append-only AuditService. Intentionally provides NO update or delete methods.
 */
export class AuditService {
  public static async recordEvent(input: RecordAuditEventInput): Promise<AuditLogDTO> {
    await connectDB();
    const auditId = `aud-${crypto.randomUUID()}`;
    const auditNumber = `AUD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

    const safeBefore = input.beforeSnapshot
      ? (redactSensitiveData(input.beforeSnapshot) as Record<string, unknown>)
      : null;
    const safeAfter = input.afterSnapshot
      ? (redactSensitiveData(input.afterSnapshot) as Record<string, unknown>)
      : null;
    const safeMeta = input.metadata
      ? (redactSensitiveData(input.metadata) as Record<string, unknown>)
      : {};

    const doc = await AuditLog.create({
      auditId,
      auditNumber,
      businessId: input.businessId,
      dealershipId: input.dealershipId ?? null,
      actorUserId: input.actorUserId,
      actorName: input.actorName,
      actorRole: input.actorRole,
      actorType: input.actorType || "USER",
      eventCategory: input.eventCategory,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      description: input.description,
      outcome: input.outcome || "SUCCESS",
      beforeSnapshot: safeBefore,
      afterSnapshot: safeAfter,
      changedFields: computeChangedFields(safeBefore, safeAfter),
      metadata: safeMeta,
      correlationId: input.correlationId || crypto.randomUUID(),
      requestId: input.requestId ?? null,
      source: input.source || "WEB_API",
      occurredAt: new Date(),
    });

    return toAuditLogDTO(doc);
  }

  public static async recordSafely(input: RecordAuditEventInput): Promise<AuditLogDTO | null> {
    try {
      return await this.recordEvent(input);
    } catch (err) {
      console.error("AuditService.recordSafely failed:", err);
      return null;
    }
  }
}
