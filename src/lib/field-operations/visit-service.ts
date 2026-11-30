import crypto from "crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Visit, Outlet, Beat, Route, Membership, User } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateVisitInput,
  CheckInInput,
  CheckOutInput,
  CancelVisitInput,
  VisitQueryInput,
  VisitDTO,
} from "@/types/field-operations";
import { requireDealershipAccess } from "@/lib/auth/authorization";
import { resolveTenantScope } from "@/lib/auth/tenant";
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
} from "@/lib/auth/errors";
import { mapVisitToDTO } from "./mappers";

export class VisitService {
  public static async createVisit(
    auth: AuthContext,
    input: CreateVisitInput
  ): Promise<VisitDTO> {
    await connectToDatabase();

    if (
      (auth.role === "DEALERSHIP_ADMIN" || auth.role === "SALES_REPRESENTATIVE") &&
      input.dealershipId &&
      input.dealershipId !== auth.membership.dealershipId
    ) {
      throw new ForbiddenError(
        `User cannot create records for another dealership '${input.dealershipId}'.`
      );
    }

    const targetDealershipId =
      auth.role === "DEALERSHIP_ADMIN" || auth.role === "SALES_REPRESENTATIVE"
        ? auth.membership.dealershipId!
        : input.dealershipId;

    requireDealershipAccess(auth, targetDealershipId);

    const cleanBusinessId = auth.membership.businessId!;

    const outlet = await Outlet.findOne({
      outletId: input.outletId.trim(),
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
    }).lean();

    if (!outlet) {
      throw new NotFoundError(
        `Outlet '${input.outletId}' was not found in dealership '${targetDealershipId}'.`
      );
    }

    const targetSrId = auth.role === "SALES_REPRESENTATIVE" ? auth.user.id : input.srId.trim();
    const srMembership = await Membership.findOne({
      userId: targetSrId,
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      role: "SALES_REPRESENTATIVE",
      status: "ACTIVE",
    }).lean();

    if (!srMembership) {
      throw new ValidationError(
        `Assigned SR '${targetSrId}' is not an active Sales Representative in dealership '${targetDealershipId}'.`
      );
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

    const dto = mapVisitToDTO(newVisit);
    dto.outletName = outlet.name;
    dto.outletCode = outlet.outletCode;
    dto.outletAddress = outlet.address;
    return dto;
  }

  public static async checkIn(
    auth: AuthContext,
    visitId: string,
    input: CheckInInput
  ): Promise<VisitDTO> {
    await connectToDatabase();

    const visit = await Visit.findOne({ visitId });
    if (!visit) {
      throw new NotFoundError(`Visit '${visitId}' was not found.`);
    }

    requireDealershipAccess(auth, visit.dealershipId);

    if (auth.role === "SALES_REPRESENTATIVE" && visit.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check in to a visit assigned to another Sales Representative.");
    }

    if (visit.status !== "PLANNED") {
      throw new ValidationError(
        `Cannot check in to visit '${visitId}'. Current status is '${visit.status}' (expected 'PLANNED').`
      );
    }

    const activeVisit = await Visit.findOne({
      srId: visit.srId,
      status: "IN_PROGRESS",
      _id: { $ne: visit._id },
    }).lean();

    if (activeVisit) {
      throw new ConflictError(
        `Sales Representative already has an active visit in progress ('${activeVisit.visitId}'). Check out from that visit before starting a new one.`
      );
    }

    const now = new Date();

    visit.status = "IN_PROGRESS";
    visit.checkIn = {
      timestamp: now,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      accuracy: input.accuracy ?? null,
      verified: input.latitude !== null && input.latitude !== undefined,
    };
    visit.updatedBy = auth.user.id;

    await visit.save();

    return this.getVisitById(auth, visit.visitId);
  }

  public static async checkOut(
    auth: AuthContext,
    visitId: string,
    input: CheckOutInput
  ): Promise<VisitDTO> {
    await connectToDatabase();

    const visit = await Visit.findOne({ visitId });
    if (!visit) {
      throw new NotFoundError(`Visit '${visitId}' was not found.`);
    }

    requireDealershipAccess(auth, visit.dealershipId);

    if (auth.role === "SALES_REPRESENTATIVE" && visit.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check out of a visit assigned to another Sales Representative.");
    }

    if (visit.status !== "IN_PROGRESS") {
      throw new ValidationError(
        `Cannot check out of visit '${visitId}'. Current status is '${visit.status}' (expected 'IN_PROGRESS').`
      );
    }

    const checkoutTime = new Date();
    const checkinTime = visit.checkIn?.timestamp || visit.createdAt;
    const durationMs = checkoutTime.getTime() - new Date(checkinTime).getTime();
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));

    visit.status = "COMPLETED";
    visit.checkOut = {
      timestamp: checkoutTime,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      accuracy: input.accuracy ?? null,
    };
    visit.durationMinutes = durationMinutes;
    if (input.notes) visit.notes = input.notes.trim();
    if (input.outcome) visit.outcome = input.outcome;
    visit.updatedBy = auth.user.id;

    await visit.save();

    return this.getVisitById(auth, visit.visitId);
  }

  public static async cancelVisit(
    auth: AuthContext,
    visitId: string,
    input: CancelVisitInput
  ): Promise<VisitDTO> {
    await connectToDatabase();

    const visit = await Visit.findOne({ visitId });
    if (!visit) {
      throw new NotFoundError(`Visit '${visitId}' was not found.`);
    }

    requireDealershipAccess(auth, visit.dealershipId);

    if (auth.role === "SALES_REPRESENTATIVE" && visit.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot cancel a visit assigned to another Sales Representative.");
    }

    if (visit.status === "COMPLETED") {
      throw new ValidationError("Completed visits cannot be cancelled.");
    }

    visit.status = "CANCELLED";
    visit.cancellationReason = input.cancellationReason.trim();
    visit.updatedBy = auth.user.id;

    await visit.save();

    return this.getVisitById(auth, visit.visitId);
  }

  public static async listVisits(
    auth: AuthContext,
    query: VisitQueryInput
  ): Promise<{ items: VisitDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    await connectToDatabase();

    const scope = resolveTenantScope(auth, query.dealershipId);
    const mongoFilter: Record<string, any> = {
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    if (auth.role === "SALES_REPRESENTATIVE") {
      mongoFilter.srId = auth.user.id;
      mongoFilter.dealershipId = auth.membership.dealershipId;
    } else if (query.srId) {
      mongoFilter.srId = query.srId.trim();
    }

    if (query.outletId) mongoFilter.outletId = query.outletId.trim();
    if (query.beatId) mongoFilter.beatId = query.beatId.trim();
    if (query.routeId) mongoFilter.routeId = query.routeId.trim();

    if (query.status && query.status !== "ALL") {
      mongoFilter.status = query.status;
    }

    if (query.startDate || query.endDate) {
      mongoFilter.plannedDate = {};
      if (query.startDate) mongoFilter.plannedDate.$gte = query.startDate;
      if (query.endDate) mongoFilter.plannedDate.$lte = query.endDate;
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Visit.find(mongoFilter).sort({ plannedDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Visit.countDocuments(mongoFilter),
    ]);

    const outletIds = Array.from(new Set(items.map((i) => i.outletId)));
    const srIds = Array.from(new Set(items.map((i) => i.srId)));
    const beatIds = Array.from(new Set(items.map((i) => i.beatId).filter(Boolean))) as string[];
    const routeIds = Array.from(new Set(items.map((i) => i.routeId).filter(Boolean))) as string[];

    const [outlets, users, beats, routes] = await Promise.all([
      Outlet.find({ outletId: { $in: outletIds } }).select("outletId name outletCode address").lean(),
      User.find({ _id: { $in: srIds } }).select("name").lean(),
      beatIds.length > 0 ? Beat.find({ beatId: { $in: beatIds } }).select("beatId name").lean() : [],
      routeIds.length > 0 ? Route.find({ routeId: { $in: routeIds } }).select("routeId name").lean() : [],
    ]);

    const outletMap = new Map(outlets.map((o) => [o.outletId, o]));
    const userMap = new Map(users.map((u) => [u._id.toString(), u.name]));
    const beatMap = new Map(beats.map((b) => [b.beatId, b.name]));
    const routeMap = new Map(routes.map((r) => [r.routeId, r.name]));

    const dtos = items.map((doc) => {
      const dto = mapVisitToDTO(doc);
      const o = outletMap.get(doc.outletId);
      if (o) {
        dto.outletName = o.name;
        dto.outletCode = o.outletCode;
        dto.outletAddress = o.address;
      }
      dto.srName = userMap.get(doc.srId) || "Unknown SR";
      if (doc.beatId) dto.beatName = beatMap.get(doc.beatId);
      if (doc.routeId) dto.routeName = routeMap.get(doc.routeId);
      return dto;
    });

    return {
      items: dtos,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  public static async getVisitById(auth: AuthContext, visitId: string): Promise<VisitDTO> {
    await connectToDatabase();

    const visit = await Visit.findOne({ visitId }).lean();
    if (!visit) {
      throw new NotFoundError(`Visit '${visitId}' was not found.`);
    }

    requireDealershipAccess(auth, visit.dealershipId);

    const [outlet, srUser, beat, route] = await Promise.all([
      Outlet.findOne({ outletId: visit.outletId }).select("name outletCode address").lean(),
      mongoose.isValidObjectId(visit.srId)
        ? User.findById(visit.srId).select("name").lean()
        : null,
      visit.beatId ? Beat.findOne({ beatId: visit.beatId }).select("name").lean() : null,
      visit.routeId ? Route.findOne({ routeId: visit.routeId }).select("name").lean() : null,
    ]);

    const dto = mapVisitToDTO(visit);
    if (outlet) {
      dto.outletName = outlet.name;
      dto.outletCode = outlet.outletCode;
      dto.outletAddress = outlet.address;
    }
    dto.srName = srUser?.name || "Unknown SR";
    if (beat) dto.beatName = beat.name;
    if (route) dto.routeName = route.name;

    return dto;
  }
}
