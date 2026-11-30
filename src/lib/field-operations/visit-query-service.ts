import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Visit, Outlet, Beat, Route, User } from "@/models";
import { AuthContext } from "@/types/auth";
import { VisitQueryInput, VisitDTO } from "@/types/field-operations";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import { mapVisitToDTO } from "./mappers";

export class VisitQueryService {
  public static async listVisits(
    auth: AuthContext,
    query: VisitQueryInput
  ): Promise<{ items: VisitDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth, query.dealershipId);

    const andClauses: Record<string, any>[] = [
      { businessId: scope.businessId },
      { dealershipId: scope.dealershipFilter },
    ];

    if (auth.role === "SALES_REPRESENTATIVE") {
      andClauses.push({ dealershipId: auth.membership.dealershipId });
      andClauses.push({ srId: auth.user.id });
    } else if (query.srId) {
      andClauses.push({ srId: query.srId.trim() });
    }

    if (query.outletId) andClauses.push({ outletId: query.outletId.trim() });
    if (query.beatId) andClauses.push({ beatId: query.beatId.trim() });
    if (query.routeId) andClauses.push({ routeId: query.routeId.trim() });
    if (query.status && query.status !== "ALL") andClauses.push({ status: query.status });

    if (query.startDate || query.endDate) {
      const dateRange: Record<string, string> = {};
      if (query.startDate) dateRange.$gte = query.startDate;
      if (query.endDate) dateRange.$lte = query.endDate;
      andClauses.push({ plannedDate: dateRange });
    }

    const mongoFilter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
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

    // Tenant-isolated related-record lookups
    const [outlets, users, beats, routes] = await Promise.all([
      Outlet.find({
        outletId: { $in: outletIds },
        businessId: scope.businessId,
        dealershipId: scope.dealershipFilter,
      }).select("outletId name outletCode address").lean(),
      User.find({ _id: { $in: srIds } }).select("name").lean(),
      beatIds.length > 0
        ? Beat.find({
            beatId: { $in: beatIds },
            businessId: scope.businessId,
            dealershipId: scope.dealershipFilter,
          }).select("beatId name").lean()
        : [],
      routeIds.length > 0
        ? Route.find({
            routeId: { $in: routeIds },
            businessId: scope.businessId,
            dealershipId: scope.dealershipFilter,
          }).select("routeId name").lean()
        : [],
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
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getVisitById(auth: AuthContext, visitId: string): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const query: Record<string, any> = {
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    if (auth.role === "SALES_REPRESENTATIVE") {
      query.dealershipId = auth.membership.dealershipId;
      query.srId = auth.user.id;
    }

    const visit = await Visit.findOne(query).lean();
    if (!visit) {
      throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);
    }

    if (auth.role === "SALES_REPRESENTATIVE" && visit.srId !== auth.user.id) {
      throw new ForbiddenError("You are not authorized to view visits assigned to another Sales Representative.");
    }

    // Tenant-isolated lookups for related entities
    const [outlet, srUser, beat, route] = await Promise.all([
      Outlet.findOne({
        outletId: visit.outletId,
        businessId: visit.businessId,
        dealershipId: visit.dealershipId,
      }).select("name outletCode address").lean(),
      mongoose.isValidObjectId(visit.srId) ? User.findById(visit.srId).select("name").lean() : null,
      visit.beatId
        ? Beat.findOne({
            beatId: visit.beatId,
            businessId: visit.businessId,
            dealershipId: visit.dealershipId,
          }).select("name").lean()
        : null,
      visit.routeId
        ? Route.findOne({
            routeId: visit.routeId,
            businessId: visit.businessId,
            dealershipId: visit.dealershipId,
          }).select("name").lean()
        : null,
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
