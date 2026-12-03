import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership, Membership, SalesTarget, User } from "@/models";
import { requireDealershipAccess, requireRole } from "@/lib/auth/authorization";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/auth/errors";
import { resolveTenantScope } from "@/lib/auth/tenant";
import type { AuthContext } from "@/types/auth";
import type { SalesTargetDTO, TargetMetric, TargetStatus } from "@/types/targets-analytics";
import type { SalesTargetDocument } from "@/models/sales-target";
import { periodsOverlap, validatePeriodRange } from "./period-utils";
import { roundFinancial } from "./calculations";
import { assertTargetEditable } from "./target-lifecycle";
import { TargetAchievementService } from "./target-achievement-service";
import { defaultUnitForMetric, toTargetDTO } from "./target-mappers";
import { getMutableTargetDoc, transitionTargetStatus } from "./target-assignment-service";

export class TargetService {
  private static getBusinessId(auth: AuthContext): string {
    const biz = auth.membership.businessId;
    if (!biz) throw new ForbiddenError("Missing authoritative business context.");
    return biz;
  }

  public static async createTarget(auth: AuthContext, input: {
    targetName: string;
    targetLevel: "COMPANY" | "DEALERSHIP" | "SALES_REPRESENTATIVE";
    targetMetric: TargetMetric;
    periodType: "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM";
    periodStart: string;
    periodEnd: string;
    timezone: string;
    targetValue: number;
    dealershipId?: string;
    srId?: string;
    parentTargetId?: string;
    activateImmediately?: boolean;
    notes?: string;
  }): Promise<SalesTargetDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    validatePeriodRange(input.periodStart, input.periodEnd);

    const businessId = this.getBusinessId(auth);

    if (input.targetLevel === "COMPANY" && auth.role !== "MOTHER_COMPANY_ADMIN") {
      throw new ForbiddenError("Only Mother Company Admin can create company-level targets.");
    }

    let targetDealershipId: string | null = null;
    let dealershipName: string | null = null;
    if (input.targetLevel === "DEALERSHIP" || input.targetLevel === "SALES_REPRESENTATIVE") {
      const requestedDlr =
        auth.role === "DEALERSHIP_ADMIN" ? auth.membership.dealershipId : input.dealershipId;
      if (!requestedDlr) throw new ValidationError("dealershipId is required for dealership or SR targets.");
      requireDealershipAccess(auth, requestedDlr);
      const dlr = await Dealership.findOne({ businessId, dealershipId: requestedDlr }).lean();
      if (!dlr) throw new NotFoundError(`Dealership '${requestedDlr}' not found.`);
      targetDealershipId = requestedDlr;
      dealershipName = dlr.name;
    }

    let targetSrId: string | null = null;
    let srName: string | null = null;
    if (input.targetLevel === "SALES_REPRESENTATIVE") {
      if (!input.srId) throw new ValidationError("srId is required for SR targets.");
      const mem = await Membership.findOne({
        businessId,
        dealershipId: targetDealershipId,
        userId: input.srId,
        role: "SALES_REPRESENTATIVE",
        status: "ACTIVE",
      }).lean();
      if (!mem) throw new ValidationError(`User '${input.srId}' is not an active SR in this dealership.`);
      const userDoc = await User.findOne({ userId: input.srId }).lean();
      targetSrId = input.srId;
      srName = userDoc?.name || input.srId;
    }

    const status: TargetStatus = input.activateImmediately !== false ? "ACTIVE" : "DRAFT";

    // Prevent duplicate active target for same scope, metric, and overlapping period
    if (status === "ACTIVE") {
      const existingActive = await SalesTarget.find({
        businessId,
        targetLevel: input.targetLevel,
        targetMetric: input.targetMetric,
        dealershipId: targetDealershipId,
        srId: targetSrId,
        status: "ACTIVE",
      }).lean();

      const overlapping = existingActive.find((t) =>
        periodsOverlap(t.periodStart, t.periodEnd, input.periodStart, input.periodEnd)
      );
      if (overlapping) {
        throw new ConflictError(
          `An active target ('${overlapping.targetNumber}') already exists for this scope, metric, and overlapping period.`
        );
      }
    }

    // Validate parent hierarchy if parentTargetId supplied
    let parentDoc: SalesTargetDocument | null = null;
    if (input.parentTargetId) {
      parentDoc = await SalesTarget.findOne({ businessId, targetId: input.parentTargetId });
      if (!parentDoc) throw new NotFoundError(`Parent target '${input.parentTargetId}' not found.`);
      if (parentDoc.targetMetric !== input.targetMetric) {
        throw new ValidationError("Child target metric must match parent target metric.");
      }
      if (parentDoc.allocatedValue + input.targetValue > parentDoc.targetValue + 0.01) {
        throw new ValidationError(
          `Allocation (${input.targetValue}) exceeds parent remaining unallocated target (${roundFinancial(parentDoc.targetValue - parentDoc.allocatedValue)}).`
        );
      }
    }

    const now = new Date().toISOString();
    const targetId = `tgt-${crypto.randomUUID()}`;
    const targetNumber = `TGT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

    const doc = await SalesTarget.create({
      targetId,
      targetNumber,
      businessId,
      parentTargetId: parentDoc ? parentDoc.targetId : null,
      targetLevel: input.targetLevel,
      dealershipId: targetDealershipId,
      dealershipName,
      srId: targetSrId,
      srName,
      targetName: input.targetName,
      targetMetric: input.targetMetric,
      periodType: input.periodType,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      timezone: input.timezone || "Asia/Dhaka",
      targetValue: roundFinancial(input.targetValue),
      allocatedValue: 0,
      unit: defaultUnitForMetric(input.targetMetric),
      currency: "BDT",
      status,
      notes: input.notes || "",
      createdBy: auth.user.id,
      createdByName: auth.user.name,
      updatedBy: auth.user.id,
      history: [
        {
          event: "CREATED",
          toStatus: status,
          note: `Target created (${input.targetLevel} / ${input.targetMetric}).`,
          actorId: auth.user.id,
          actorName: auth.user.name,
          actorRole: auth.role,
          timestamp: now,
        },
      ],
    });

    if (parentDoc) {
      parentDoc.allocatedValue = roundFinancial(parentDoc.allocatedValue + input.targetValue);
      await parentDoc.save();
    }

    const achievement = await TargetAchievementService.computeTargetAchievement(doc);
    return toTargetDTO(doc, achievement);
  }

  public static async listTargets(
    auth: AuthContext,
    query: {
      targetLevel?: string;
      targetMetric?: string;
      status?: string;
      dealershipId?: string;
      srId?: string;
      page: number;
      limit: number;
    }
  ) {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const scope = resolveTenantScope(auth, query.dealershipId);

    const filter: Record<string, unknown> = { businessId: scope.businessId };
    if (auth.role === "SALES_REPRESENTATIVE") {
      filter.srId = auth.user.id;
      filter.dealershipId = scope.dealershipFilter;
    } else if (auth.role === "DEALERSHIP_ADMIN") {
      filter.dealershipId = scope.dealershipFilter;
    } else if (query.dealershipId && query.dealershipId !== "ALL") {
      filter.dealershipId = scope.dealershipFilter;
    }

    if (query.targetLevel) filter.targetLevel = query.targetLevel;
    if (query.targetMetric) filter.targetMetric = query.targetMetric;
    if (query.status) filter.status = query.status;
    if (query.srId && auth.role !== "SALES_REPRESENTATIVE") filter.srId = query.srId;

    const skip = (query.page - 1) * query.limit;
    const [docs, total] = await Promise.all([
      SalesTarget.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
      SalesTarget.countDocuments(filter),
    ]);

    const targets = await Promise.all(
      docs.map(async (doc) => {
        const ach = await TargetAchievementService.computeTargetAchievement(doc);
        return toTargetDTO(doc, ach);
      })
    );

    return {
      targets,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  public static async getTargetById(auth: AuthContext, targetId: string): Promise<SalesTargetDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const scope = resolveTenantScope(auth);
    const doc = await SalesTarget.findOne({ businessId: scope.businessId, targetId });
    if (!doc) throw new NotFoundError(`Target '${targetId}' not found.`);

    if (auth.role === "SALES_REPRESENTATIVE" && doc.srId !== auth.user.id) {
      throw new ForbiddenError("You can only view targets assigned to you.");
    }
    if (auth.role === "DEALERSHIP_ADMIN" && doc.dealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError("Target is outside your authorized dealership.");
    }

    const ach = await TargetAchievementService.computeTargetAchievement(doc);
    return toTargetDTO(doc, ach);
  }

  public static async updateTarget(
    auth: AuthContext,
    targetId: string,
    input: { targetName?: string; targetValue?: number; notes?: string }
  ): Promise<SalesTargetDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const doc = await this.getMutableTarget(auth, targetId);
    assertTargetEditable(doc.status);

    if (input.targetValue !== undefined && input.targetValue < doc.allocatedValue) {
      throw new ValidationError(
        `Cannot reduce targetValue below already allocated amount (${doc.allocatedValue}).`
      );
    }

    if (input.targetName !== undefined) doc.targetName = input.targetName;
    if (input.targetValue !== undefined) doc.targetValue = roundFinancial(input.targetValue);
    if (input.notes !== undefined) doc.notes = input.notes;
    doc.updatedBy = auth.user.id;
    doc.history.push({
      event: "UPDATED",
      note: "Target details updated.",
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: new Date().toISOString(),
    });
    await doc.save();

    const ach = await TargetAchievementService.computeTargetAchievement(doc);
    return toTargetDTO(doc, ach);
  }

  public static async transitionStatus(
    auth: AuthContext,
    targetId: string,
    nextStatus: TargetStatus,
    reason?: string
  ): Promise<SalesTargetDTO> {
    return transitionTargetStatus(auth, targetId, nextStatus, reason);
  }

  public static async assignChildTarget(
    auth: AuthContext,
    parentTargetId: string,
    input: {
      targetLevel: "DEALERSHIP" | "SALES_REPRESENTATIVE";
      dealershipId: string;
      srId?: string;
      targetValue: number;
      targetName?: string;
      notes?: string;
    }
  ): Promise<SalesTargetDTO> {
    const parent = await getMutableTargetDoc(auth, parentTargetId);
    if (parent.targetLevel === "COMPANY" && input.targetLevel !== "DEALERSHIP") {
      throw new ValidationError("Company targets must be assigned to a Dealership first.");
    }
    if (parent.targetLevel === "DEALERSHIP" && input.targetLevel !== "SALES_REPRESENTATIVE") {
      throw new ValidationError("Dealership targets can only be assigned to a Sales Representative.");
    }
    if (parent.targetLevel === "SALES_REPRESENTATIVE") {
      throw new ValidationError("SR targets cannot be subdivided further.");
    }

    return this.createTarget(auth, {
      targetName: input.targetName || `${parent.targetName} (${input.srId || input.dealershipId})`,
      targetLevel: input.targetLevel,
      targetMetric: parent.targetMetric,
      periodType: parent.periodType,
      periodStart: parent.periodStart,
      periodEnd: parent.periodEnd,
      timezone: parent.timezone,
      targetValue: input.targetValue,
      dealershipId: input.dealershipId,
      srId: input.srId,
      parentTargetId: parent.targetId,
      activateImmediately: parent.status === "ACTIVE",
      notes: input.notes,
    });
  }

  private static async getMutableTarget(auth: AuthContext, targetId: string): Promise<SalesTargetDocument> {
    return getMutableTargetDoc(auth, targetId);
  }
}
