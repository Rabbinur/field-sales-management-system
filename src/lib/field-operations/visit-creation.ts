import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Visit, Outlet, Beat, Route, Membership } from "@/models";
import { AuthContext } from "@/types/auth";
import { CreateVisitInput, VisitDTO } from "@/types/field-operations";
import { requireRole, requireDealershipAccess } from "@/lib/auth/authorization";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/auth/errors";
import { VisitQueryService } from "./visit-query-service";

export class VisitCreationService {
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

    // 3. Verify outlet belongs to authoritative businessId and dealershipId (supports outletId or MongoDB _id)
    const trimmedOutletId = input.outletId.trim();
    const outlet = await Outlet.findOne({
      $or: [
        { outletId: trimmedOutletId },
        ...(/^[a-fA-F0-9]{24}$/.test(trimmedOutletId) ? [{ _id: trimmedOutletId }] : []),
      ],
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

    // 5. If beatId is supplied, verify it belongs to same business/dealership, SR is authorized, and outlet belongs to beat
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
      if (!beatDoc.outletIds || !beatDoc.outletIds.includes(outlet.outletId)) {
        throw new ValidationError(`Outlet '${outlet.outletId}' is not part of beat '${beatDoc.beatId}'.`);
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
}
