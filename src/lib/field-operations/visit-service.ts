import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Visit, Outlet, Beat, Route, Membership } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateVisitInput,
  CheckInInput,
  CheckOutInput,
  CancelVisitInput,
  VisitQueryInput,
  VisitDTO,
} from "@/types/field-operations";
import { requireRole, requireDealershipAccess } from "@/lib/auth/authorization";
import { resolveTenantScope } from "@/lib/auth/tenant";
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
} from "@/lib/auth/errors";
import { VisitQueryService } from "./visit-query-service";

export class VisitService {
  public static async createVisit(auth: AuthContext, input: CreateVisitInput): Promise<VisitDTO> {
    await connectToDatabase();

    // 1. Explicit Role Authorization: SOFTWARE_SUPER_ADMIN must not create commercial visits
    if (auth.role === "SOFTWARE_SUPER_ADMIN") {
      throw new ForbiddenError("Software Super Admin is restricted from creating commercial field operations visits.");
    }
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    // 2. Resolve authoritative target dealership
    if (
      (auth.role === "DEALERSHIP_ADMIN" || auth.role === "SALES_REPRESENTATIVE") &&
      input.dealershipId &&
      input.dealershipId !== auth.membership.dealershipId
    ) {
      throw new ForbiddenError(`User cannot create records for another dealership '${input.dealershipId}'.`);
    }

    const targetDealershipId =
      auth.role === "DEALERSHIP_ADMIN" || auth.role === "SALES_REPRESENTATIVE"
        ? auth.membership.dealershipId!
        : input.dealershipId;

    requireDealershipAccess(auth, targetDealershipId);

    const cleanBusinessId = auth.membership.businessId;
    if (!cleanBusinessId) throw new ForbiddenError("Missing authoritative organization context.");

    // 3. Verify outlet belongs to authoritative businessId and dealershipId
    const outlet = await Outlet.findOne({
      outletId: input.outletId.trim(),
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
    }).lean();
    if (!outlet) {
      throw new NotFoundError(`Outlet '${input.outletId}' was not found in dealership '${targetDealershipId}'.`);
    }

    // 4. Resolve and verify target SR (Never trust client input for SR role)
    const targetSrId = auth.role === "SALES_REPRESENTATIVE" ? auth.user.id : input.srId.trim();
    const srMembership = await Membership.findOne({
      userId: targetSrId,
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      role: "SALES_REPRESENTATIVE",
      status: "ACTIVE",
    }).lean();
    if (!srMembership) {
      throw new ValidationError(`Assigned SR '${targetSrId}' is not an active Sales Representative in dealership '${targetDealershipId}'.`);
    }

    // 5. If beatId is supplied, verify it belongs to same business/dealership and SR is authorized
    let beatDoc: any = null;
    if (input.beatId && input.beatId.trim().length > 0) {
      beatDoc = await Beat.findOne({
        beatId: input.beatId.trim(),
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
        status: "ACTIVE",
      }).lean();
      if (!beatDoc) {
        throw new ValidationError(`Referenced beat '${input.beatId}' does not exist or is inactive in dealership '${targetDealershipId}'.`);
      }
      if (beatDoc.assignedSrId && beatDoc.assignedSrId !== targetSrId) {
        throw new ValidationError(`Sales Representative '${targetSrId}' is not authorized for beat '${beatDoc.beatId}'.`);
      }
    }

    // 6. If routeId is supplied, verify it belongs to same business/dealership and SR is authorized
    let routeDoc: any = null;
    if (input.routeId && input.routeId.trim().length > 0) {
      routeDoc = await Route.findOne({
        routeId: input.routeId.trim(),
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
        status: "ACTIVE",
      }).lean();
      if (!routeDoc) {
        throw new ValidationError(`Referenced route '${input.routeId}' does not exist or is inactive in dealership '${targetDealershipId}'.`);
      }
      if (routeDoc.assignedSrId && routeDoc.assignedSrId !== targetSrId) {
        throw new ValidationError(`Sales Representative '${targetSrId}' is not authorized for route '${routeDoc.routeId}'.`);
      }
      if (beatDoc && routeDoc.beatId && routeDoc.beatId !== beatDoc.beatId) {
        throw new ValidationError(`Route '${routeDoc.routeId}' is not associated with beat '${beatDoc.beatId}'.`);
      }
      const isStopInRoute = routeDoc.outlets.some((o: any) => o.outletId === outlet.outletId);
      if (!isStopInRoute) {
        throw new ValidationError(`Outlet '${outlet.outletId}' is not a scheduled stop in route '${routeDoc.routeId}'.`);
      }
    }

    // 7. Enforce SR creation assignment rules
    if (auth.role === "SALES_REPRESENTATIVE") {
      const isDirectlyAssigned = outlet.assignedSrId === auth.user.id;
      const isRouteAssigned = routeDoc && routeDoc.assignedSrId === auth.user.id;
      const isBeatAssigned = beatDoc && beatDoc.assignedSrId === auth.user.id;
      if (!isDirectlyAssigned && !isRouteAssigned && !isBeatAssigned) {
        throw new ForbiddenError("Sales Representative can only create visits for assigned outlets or within assigned routes/beats.");
      }
    }

    const visitId = `vst-${crypto.randomUUID().slice(0, 10)}`;
    const newVisit = await Visit.create({
      visitId,
      outletId: outlet.outletId,
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      srId: targetSrId,
      beatId: input.beatId?.trim() || undefined,
      routeId: input.routeId?.trim() || undefined,
      plannedDate: input.plannedDate,
      status: "PLANNED",
      notes: input.notes || "",
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });

    return VisitQueryService.getVisitById(auth, newVisit.visitId);
  }

  public static async checkIn(auth: AuthContext, visitId: string, input: CheckInInput): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const existing = await Visit.findOne({
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!existing) throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);

    if (auth.role === "SALES_REPRESENTATIVE" && existing.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check in to a visit assigned to another Sales Representative.");
    }

    if (existing.status !== "PLANNED") {
      if (existing.status === "IN_PROGRESS") {
        throw new ConflictError(`Visit '${visitId}' is already checked in and in progress.`);
      }
      throw new ValidationError(`Cannot check in to visit '${visitId}'. Current status is '${existing.status}' (expected 'PLANNED').`);
    }

    const activeVisit = await Visit.findOne({
      srId: existing.srId,
      status: "IN_PROGRESS",
      _id: { $ne: existing._id },
    }).lean();
    if (activeVisit) {
      throw new ConflictError(
        `Sales Representative already has an active visit in progress ('${activeVisit.visitId}'). Check out from that visit before starting a new one.`
      );
    }

    const now = new Date();
    try {
      const updated = await Visit.findOneAndUpdate(
        {
          visitId,
          status: "PLANNED",
          businessId: existing.businessId,
          dealershipId: existing.dealershipId,
        },
        {
          $set: {
            status: "IN_PROGRESS",
            checkIn: {
              timestamp: now,
              latitude: input.latitude ?? null,
              longitude: input.longitude ?? null,
              accuracy: input.accuracy ?? null,
              verified: input.latitude !== null && input.latitude !== undefined,
            },
            updatedBy: auth.user.id,
          },
        },
        { returnDocument: "after" }
      );

      if (!updated) {
        const recheck = await Visit.findOne({ visitId }).lean();
        if (recheck?.status === "IN_PROGRESS") {
          throw new ConflictError(`Visit '${visitId}' was already checked in by a concurrent request.`);
        }
        throw new ConflictError(`Concurrent check-in conflict on visit '${visitId}'. Current status: '${recheck?.status}'.`);
      }

      return VisitQueryService.getVisitById(auth, updated.visitId);
    } catch (err: any) {
      if (err.code === 11000 || err.message?.includes("unique_active_visit_per_sr")) {
        throw new ConflictError("Sales Representative already has an active visit in progress. Concurrency constraint prevented duplicate active visits.");
      }
      throw err;
    }
  }

  public static async checkOut(auth: AuthContext, visitId: string, input: CheckOutInput): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const existing = await Visit.findOne({
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!existing) throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);

    if (auth.role === "SALES_REPRESENTATIVE" && existing.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check out of a visit assigned to another Sales Representative.");
    }

    if (existing.status === "COMPLETED") {
      return VisitQueryService.getVisitById(auth, existing.visitId);
    }

    if (existing.status !== "IN_PROGRESS") {
      throw new ValidationError(`Cannot check out of visit '${visitId}'. Current status is '${existing.status}' (expected 'IN_PROGRESS').`);
    }

    const checkoutTime = new Date();
    const checkinTime = existing.checkIn?.timestamp || existing.createdAt;
    const durationMs = checkoutTime.getTime() - new Date(checkinTime).getTime();
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));

    const updated = await Visit.findOneAndUpdate(
      {
        visitId,
        status: "IN_PROGRESS",
        businessId: existing.businessId,
        dealershipId: existing.dealershipId,
      },
      {
        $set: {
          status: "COMPLETED",
          checkOut: {
            timestamp: checkoutTime,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            accuracy: input.accuracy ?? null,
          },
          durationMinutes,
          ...(input.notes ? { notes: input.notes.trim() } : {}),
          ...(input.outcome ? { outcome: input.outcome } : {}),
          updatedBy: auth.user.id,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      const recheck = await Visit.findOne({ visitId }).lean();
      if (recheck?.status === "COMPLETED") {
        return VisitQueryService.getVisitById(auth, recheck.visitId);
      }
      throw new ConflictError(`Concurrent check-out conflict on visit '${visitId}'. Current status: '${recheck?.status}'.`);
    }

    return VisitQueryService.getVisitById(auth, updated.visitId);
  }

  public static async cancelVisit(auth: AuthContext, visitId: string, input: CancelVisitInput): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const existing = await Visit.findOne({
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!existing) throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);

    if (auth.role === "SALES_REPRESENTATIVE" && existing.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot cancel a visit assigned to another Sales Representative.");
    }

    if (existing.status === "COMPLETED") {
      throw new ValidationError("Completed visits cannot be cancelled.");
    }

    const updated = await Visit.findOneAndUpdate(
      {
        visitId,
        status: { $in: ["PLANNED", "IN_PROGRESS"] },
        businessId: existing.businessId,
        dealershipId: existing.dealershipId,
      },
      {
        $set: {
          status: "CANCELLED",
          cancellationReason: input.cancellationReason.trim(),
          updatedBy: auth.user.id,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      throw new ConflictError(`Cannot cancel visit '${visitId}'. Current status is '${existing.status}'.`);
    }

    return VisitQueryService.getVisitById(auth, updated.visitId);
  }

  public static async listVisits(auth: AuthContext, query: VisitQueryInput) {
    return VisitQueryService.listVisits(auth, query);
  }

  public static async getVisitById(auth: AuthContext, visitId: string) {
    return VisitQueryService.getVisitById(auth, visitId);
  }
}
