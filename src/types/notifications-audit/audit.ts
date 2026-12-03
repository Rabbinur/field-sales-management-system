import type { NotificationCategory } from "./notifications";

export type AuditActorType = "USER" | "SYSTEM" | "BACKGROUND_WORKER" | "ERP_PROVIDER";

export type AuditOutcome = "SUCCESS" | "FAILURE" | "DENIED";

export interface AuditLogDTO {
  auditId: string;
  auditNumber: string;
  businessId: string;
  dealershipId?: string | null;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  actorType: AuditActorType;
  eventCategory: NotificationCategory | "AUTH";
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
  occurredAt: string;
  createdAt: string;
}

export interface AuditSummaryDTO {
  totalEvents: number;
  successCount: number;
  failureCount: number;
  deniedCount: number;
  byCategory: Array<{ category: string; count: number }>;
  byAction: Array<{ action: string; count: number }>;
  topActors: Array<{ actorUserId: string; actorName: string; count: number }>;
}
