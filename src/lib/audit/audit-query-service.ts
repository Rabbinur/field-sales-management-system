import { connectToDatabase } from "@/lib/db/mongodb";
import { AuditLog } from "@/models/audit-log";
import { requireRole } from "@/lib/auth/authorization";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { toUtcDateRange } from "@/lib/targets/period-utils";
import type { AuthContext } from "@/types/auth";
import type { AuditLogDTO, AuditSummaryDTO } from "@/types/notifications-audit";
import { toAuditLogDTO } from "./audit-service";

export class AuditQueryService {
  private static buildAuditFilter(
    auth: AuthContext,
    query: {
      startDate?: string;
      endDate?: string;
      actorUserId?: string;
      actorRole?: string;
      action?: string;
      resourceType?: string;
      resourceId?: string;
      outcome?: string;
      dealershipId?: string;
      correlationId?: string;
    }
  ): Record<string, unknown> {
    // SOFTWARE_SUPER_ADMIN is separated from commercial tenant audit logs
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const scope = resolveTenantScope(auth, query.dealershipId);

    const filter: Record<string, unknown> = {
      businessId: scope.businessId,
    };

    if (auth.role === "DEALERSHIP_ADMIN") {
      filter.dealershipId = scope.dealershipFilter;
    } else if (query.dealershipId && query.dealershipId !== "ALL" && query.dealershipId !== "all") {
      filter.dealershipId = scope.dealershipFilter;
    }

    if (query.startDate || query.endDate) {
      const start = query.startDate || "2020-01-01";
      const end = query.endDate || new Date().toISOString().slice(0, 10);
      const { startUtc, endUtc } = toUtcDateRange(start, end, "Asia/Dhaka");
      filter.occurredAt = { $gte: startUtc, $lte: endUtc };
    }

    if (query.actorUserId) filter.actorUserId = query.actorUserId;
    if (query.actorRole) filter.actorRole = query.actorRole;
    if (query.action) filter.action = query.action;
    if (query.resourceType) filter.resourceType = query.resourceType;
    if (query.resourceId) filter.resourceId = query.resourceId;
    if (query.outcome) filter.outcome = query.outcome;
    if (query.correlationId) filter.correlationId = query.correlationId;

    return filter;
  }

  public static async listAuditLogs(
    auth: AuthContext,
    query: {
      startDate?: string;
      endDate?: string;
      actorUserId?: string;
      actorRole?: string;
      action?: string;
      resourceType?: string;
      resourceId?: string;
      outcome?: string;
      dealershipId?: string;
      correlationId?: string;
      page: number;
      limit: number;
    }
  ) {
    await connectToDatabase();
    const filter = this.buildAuditFilter(auth, query);
    const skip = (query.page - 1) * query.limit;

    const [docs, total] = await Promise.all([
      AuditLog.find(filter).sort({ occurredAt: -1 }).skip(skip).limit(query.limit),
      AuditLog.countDocuments(filter),
    ]);

    return {
      logs: docs.map(toAuditLogDTO),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  public static async getAuditLogById(auth: AuthContext, auditId: string): Promise<AuditLogDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const scope = resolveTenantScope(auth);

    const doc = await AuditLog.findOne({ businessId: scope.businessId, auditId });
    if (!doc) throw new NotFoundError(`Audit record '${auditId}' not found.`);

    if (auth.role === "DEALERSHIP_ADMIN" && doc.dealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError("Audit record is outside your authorized dealership.");
    }
    return toAuditLogDTO(doc);
  }

  public static async getResourceHistory(
    auth: AuthContext,
    resourceType: string,
    resourceId: string
  ): Promise<AuditLogDTO[]> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const scope = resolveTenantScope(auth);

    const filter: Record<string, unknown> = {
      businessId: scope.businessId,
      resourceType,
      resourceId,
    };
    if (auth.role === "SALES_REPRESENTATIVE") {
      filter.actorUserId = auth.user.id;
      filter.dealershipId = scope.dealershipFilter;
    } else if (auth.role === "DEALERSHIP_ADMIN") {
      filter.dealershipId = scope.dealershipFilter;
    }

    const docs = await AuditLog.find(filter).sort({ occurredAt: -1 }).limit(50);
    return docs.map(toAuditLogDTO);
  }

  public static async getAuditSummary(
    auth: AuthContext,
    query: { startDate?: string; endDate?: string; dealershipId?: string }
  ): Promise<AuditSummaryDTO> {
    await connectToDatabase();
    const filter = this.buildAuditFilter(auth, query);

    const [outcomeAgg, catAgg, actionAgg, actorAgg] = await Promise.all([
      AuditLog.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalEvents: { $sum: 1 },
            successCount: { $sum: { $cond: [{ $eq: ["$outcome", "SUCCESS"] }, 1, 0] } },
            failureCount: { $sum: { $cond: [{ $eq: ["$outcome", "FAILURE"] }, 1, 0] } },
            deniedCount: { $sum: { $cond: [{ $eq: ["$outcome", "DENIED"] }, 1, 0] } },
          },
        },
      ]),
      AuditLog.aggregate([
        { $match: filter },
        { $group: { _id: "$eventCategory", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      AuditLog.aggregate([
        { $match: filter },
        { $group: { _id: "$action", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      AuditLog.aggregate([
        { $match: filter },
        { $group: { _id: "$actorUserId", actorName: { $first: "$actorName" }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const row = outcomeAgg[0] || {};
    return {
      totalEvents: row.totalEvents ?? 0,
      successCount: row.successCount ?? 0,
      failureCount: row.failureCount ?? 0,
      deniedCount: row.deniedCount ?? 0,
      byCategory: catAgg.map((c) => ({ category: String(c._id), count: c.count ?? 0 })),
      byAction: actionAgg.map((a) => ({ action: String(a._id), count: a.count ?? 0 })),
      topActors: actorAgg.map((a) => ({
        actorUserId: String(a._id),
        actorName: String(a.actorName || a._id),
        count: a.count ?? 0,
      })),
    };
  }
}
