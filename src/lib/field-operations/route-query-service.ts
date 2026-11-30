import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Route, Beat, Outlet, User } from "@/models";
import { AuthContext } from "@/types/auth";
import { RouteQueryInput, RouteDTO } from "@/types/field-operations";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { NotFoundError } from "@/lib/auth/errors";
import { mapRouteToDTO } from "./mappers";

export class RouteQueryService {
  public static async listRoutes(
    auth: AuthContext,
    query: RouteQueryInput
  ): Promise<{ items: RouteDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth, query.dealershipId);

    const andClauses: Record<string, any>[] = [
      { businessId: scope.businessId },
      { dealershipId: scope.dealershipFilter },
    ];

    if (auth.role === "SALES_REPRESENTATIVE") {
      andClauses.push({ dealershipId: auth.membership.dealershipId });
      andClauses.push({ assignedSrId: auth.user.id });
    } else if (query.assignedSrId) {
      andClauses.push({ assignedSrId: query.assignedSrId.trim() });
    }

    if (query.beatId) andClauses.push({ beatId: query.beatId.trim() });
    if (query.status && query.status !== "ALL") andClauses.push({ status: query.status });

    if (query.search && query.search.trim().length > 0) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      andClauses.push({
        $or: [{ name: searchRegex }, { routeCode: searchRegex }, { description: searchRegex }],
      });
    }

    const mongoFilter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Route.find(mongoFilter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Route.countDocuments(mongoFilter),
    ]);

    const srIds = Array.from(new Set(items.map((i) => i.assignedSrId).filter(Boolean))) as string[];
    const beatIds = Array.from(new Set(items.map((i) => i.beatId).filter(Boolean))) as string[];

    const [srUsers, beats] = await Promise.all([
      srIds.length > 0 ? User.find({ _id: { $in: srIds } }).select("name").lean() : [],
      beatIds.length > 0
        ? Beat.find({ beatId: { $in: beatIds }, businessId: scope.businessId, dealershipId: scope.dealershipFilter })
            .select("beatId name")
            .lean()
        : [],
    ]);

    const srNameMap = new Map(srUsers.map((u) => [u._id.toString(), u.name]));
    const beatNameMap = new Map(beats.map((b) => [b.beatId, b.name]));

    const dtos = items.map((doc) => {
      const dto = mapRouteToDTO(doc);
      if (doc.assignedSrId) dto.assignedSrName = srNameMap.get(doc.assignedSrId) || "Unknown SR";
      if (doc.beatId) dto.beatName = beatNameMap.get(doc.beatId) || "Unknown Beat";
      return dto;
    });

    return {
      items: dtos,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getRouteById(auth: AuthContext, routeId: string): Promise<RouteDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const query: Record<string, any> = {
      routeId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    if (auth.role === "SALES_REPRESENTATIVE") {
      query.dealershipId = auth.membership.dealershipId;
      query.assignedSrId = auth.user.id;
    }

    const route = await Route.findOne(query).lean();
    if (!route) throw new NotFoundError(`Route '${routeId}' was not found in your authorized territory.`);

    const dto = mapRouteToDTO(route);
    if (route.assignedSrId && mongoose.isValidObjectId(route.assignedSrId)) {
      const srUser = await User.findById(route.assignedSrId).select("name").lean();
      dto.assignedSrName = srUser?.name || "Unknown SR";
    }

    if (route.beatId) {
      const beat = await Beat.findOne({
        beatId: route.beatId,
        businessId: route.businessId,
        dealershipId: route.dealershipId,
      }).select("name").lean();
      dto.beatName = beat?.name || "Unknown Beat";
    }

    const outletIds = route.outlets.map((o) => o.outletId);
    if (outletIds.length > 0) {
      const outlets = await Outlet.find({
        outletId: { $in: outletIds },
        businessId: route.businessId,
        dealershipId: route.dealershipId,
      }).select("outletId name outletCode").lean();
      const outletMap = new Map(outlets.map((o) => [o.outletId, o]));
      dto.outlets = dto.outlets.map((stop) => {
        const found = outletMap.get(stop.outletId);
        return {
          ...stop,
          outletName: found?.name,
          outletCode: found?.outletCode,
        };
      });
    }

    return dto;
  }
}
