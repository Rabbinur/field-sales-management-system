import { connectToDatabase } from "@/lib/db/mongodb";
import { SalesTarget } from "@/models";
import { requireRole } from "@/lib/auth/authorization";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import type { AuthContext } from "@/types/auth";
import type { SalesTargetDTO, TargetStatus } from "@/types/targets-analytics";
import type { SalesTargetDocument } from "@/models/sales-target";
import { assertValidTargetTransition } from "./target-lifecycle";
import { TargetAchievementService } from "./target-achievement-service";
import { toTargetDTO } from "./target-mappers";
import { AuditService } from "@/lib/audit/audit-service";
import { notifyTargetEvent } from "@/lib/notifications/notification-events";

export async function getMutableTargetDoc(
  auth: AuthContext,
  targetId: string
): Promise<SalesTargetDocument> {
  const businessId = auth.membership.businessId;
  if (!businessId) throw new ForbiddenError("Missing authoritative business context.");
  const doc = await SalesTarget.findOne({ businessId, targetId });
  if (!doc) throw new NotFoundError(`Target '${targetId}' not found.`);
  if (auth.role === "DEALERSHIP_ADMIN") {
    if (doc.targetLevel === "COMPANY" || doc.dealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError("Dealership Admin cannot modify targets outside their dealership.");
    }
  }
  return doc;
}

export async function transitionTargetStatus(
  auth: AuthContext,
  targetId: string,
  nextStatus: TargetStatus,
  reason?: string
): Promise<SalesTargetDTO> {
  await connectToDatabase();
  requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
  const doc = await getMutableTargetDoc(auth, targetId);
  assertValidTargetTransition(doc.status, nextStatus);

  const prev = doc.status;
  doc.status = nextStatus;
  doc.updatedBy = auth.user.id;
  doc.history.push({
    event: `STATUS_${nextStatus}`,
    fromStatus: prev,
    toStatus: nextStatus,
    note: reason || `Status transitioned from ${prev} to ${nextStatus}.`,
    actorId: auth.user.id,
    actorName: auth.user.name,
    actorRole: auth.role,
    timestamp: new Date().toISOString(),
  });
  await doc.save();

  await AuditService.recordSafely({
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    actorUserId: auth.user.id,
    actorName: auth.user.name,
    actorRole: auth.role,
    eventCategory: "TARGETS",
    action: `TARGET_${nextStatus}`,
    resourceType: "TARGET",
    resourceId: doc.targetId,
    description: `Target ${doc.targetNumber} transitioned from ${prev} to ${nextStatus}.`,
    beforeSnapshot: { status: prev },
    afterSnapshot: { status: nextStatus },
  });
  await notifyTargetEvent({
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    srId: doc.srId,
    targetId: doc.targetId,
    targetNumber: doc.targetNumber,
    eventType: nextStatus === "PAUSED" ? "TARGET_PAUSED" : nextStatus === "CANCELLED" ? "TARGET_CANCELLED" : "TARGET_UPDATED",
    title: `Target ${doc.targetNumber} ${nextStatus}`,
    message: `Target "${doc.targetName}" is now ${nextStatus}.`,
  });

  const ach = await TargetAchievementService.computeTargetAchievement(doc);
  return toTargetDTO(doc, ach);
}
