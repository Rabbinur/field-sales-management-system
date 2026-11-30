import crypto from "crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Route, Dealership, Beat, Outlet, Membership, User, Visit } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateRouteInput,
  UpdateRouteInput,
  RouteQueryInput,
  RouteDTO,
} from "@/types/field-operations";
import {
  requireRole,
  requireDealershipAccess,
} from "@/lib/auth/authorization";
import { resolveTenantScope } from "@/lib/auth/tenant";
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
} from "@/lib/auth/errors";
import { mapRouteToDTO } from "./mappers";

export class RouteService {
  public static async createRoute(auth: AuthContext, input: CreateRouteInput): Promise<RouteDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    if (auth.role === "DEALERSHIP_ADMIN" && input.dealershipId && input.dealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError(`Dealership Admin cannot create routes for another dealership '${input.dealershipId}'.`);
    }

    const targetDealershipId = auth.role === "DEALERSHIP_ADMIN" ? auth.membership.dealershipId! : input.dealershipId;
    requireDealershipAccess(auth, targetDealershipId);

    const cleanBusinessId = auth.membership.businessId;
    if (!cleanBusinessId) throw new ForbiddenError("Missing authoritative organization context.");

    const dealership = await Dealership.findOne({
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      status: "ACTIVE",
    }).lean();
    if (!dealership) throw new NotFoundError(`Target dealership '${targetDealershipId}' is not active or does not exist.`);

    const normalizedCode = input.routeCode.trim().toUpperCase();
    const existingCode = await Route.findOne({ dealershipId: targetDealershipId, routeCode: normalizedCode }).lean();
    if (existingCode) throw new ConflictError(`A route with code '${normalizedCode}' already exists in this dealership.`);

    if (input.beatId && input.beatId.trim().length > 0) {
      const beat = await Beat.findOne({
        beatId: input.beatId.trim(),
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
      }).lean();
      if (!beat) throw new ValidationError(`Referenced beat '${input.beatId}' does not exist in dealership '${targetDealershipId}'.`);
    }

    if (input.outlets && input.outlets.length > 0) {
      const outletIds = input.outlets.map((o) => o.outletId);
      const validOutlets = await Outlet.find({
        outletId: { $in: outletIds },
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
      }).select("outletId").lean();
      if (validOutlets.length !== outletIds.length) {
        throw new ValidationError("One or more stops in this route reference outlets from another dealership or organization.");
      }
    }

    if (input.assignedSrId && input.assignedSrId.trim().length > 0) {
      const srMembership = await Membership.findOne({
        userId: input.assignedSrId.trim(),
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
        role: "SALES_REPRESENTATIVE",
        status: "ACTIVE",
      }).lean();
      if (!srMembership) throw new ValidationError(`Assigned SR '${input.assignedSrId}' is not an active SR in dealership '${targetDealershipId}'.`);
    }

    const baseSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const cryptoSuffix = crypto.randomUUID().slice(0, 8);
    const routeId = `rt-${baseSlug}-${cryptoSuffix}`;

    const newRoute = await Route.create({
      routeId,
      routeCode: normalizedCode,
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      beatId: input.beatId?.trim() || undefined,
      assignedSrId: input.assignedSrId?.trim() || undefined,
      outlets: input.outlets || [],
      status: input.status || "ACTIVE",
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });

    return mapRouteToDTO(newRoute);
  }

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

  public static async updateRoute(auth: AuthContext, routeId: string, input: UpdateRouteInput): Promise<RouteDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const scope = resolveTenantScope(auth);

    const route = await Route.findOne({
      routeId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!route) throw new NotFoundError(`Route '${routeId}' was not found in your organization.`);

    if (input.routeCode) {
      const normalizedCode = input.routeCode.trim().toUpperCase();
      if (normalizedCode !== route.routeCode) {
        const existing = await Route.findOne({
          dealershipId: route.dealershipId,
          businessId: route.businessId,
          routeCode: normalizedCode,
          routeId: { $ne: routeId },
        }).lean();
        if (existing) throw new ConflictError(`A route with code '${normalizedCode}' already exists in this dealership.`);
        route.routeCode = normalizedCode;
      }
    }

    if (input.beatId !== undefined) {
      const newBeatId = input.beatId?.trim() || "";
      if (newBeatId.length > 0) {
        const beat = await Beat.findOne({
          beatId: newBeatId,
          dealershipId: route.dealershipId,
          businessId: route.businessId,
        }).lean();
        if (!beat) throw new ValidationError(`Referenced beat '${newBeatId}' does not exist in dealership '${route.dealershipId}'.`);
        route.beatId = newBeatId;
      } else {
        route.beatId = undefined;
      }
    }

    if (input.outlets) {
      const outletIds = input.outlets.map((o) => o.outletId);
      const validOutlets = await Outlet.find({
        outletId: { $in: outletIds },
        dealershipId: route.dealershipId,
        businessId: route.businessId,
      }).select("outletId").lean();
      if (validOutlets.length !== outletIds.length) {
        throw new ValidationError("One or more stops in this route reference outlets from another dealership/organization.");
      }
      route.outlets = input.outlets;
    }

    if (input.assignedSrId !== undefined) {
      const newSrId = input.assignedSrId?.trim() || "";
      if (newSrId.length > 0) {
        const srMembership = await Membership.findOne({
          userId: newSrId,
          dealershipId: route.dealershipId,
          businessId: route.businessId,
          role: "SALES_REPRESENTATIVE",
          status: "ACTIVE",
        }).lean();
        if (!srMembership) throw new ValidationError(`Assigned SR '${newSrId}' is not an active SR in dealership '${route.dealershipId}'.`);
        route.assignedSrId = newSrId;
      } else {
        route.assignedSrId = undefined;
      }
    }

    if (input.name) route.name = input.name.trim();
    if (input.description !== undefined) route.description = input.description?.trim() || undefined;
    if (input.status) route.status = input.status;

    route.updatedBy = auth.user.id;
    await route.save();
    return mapRouteToDTO(route);
  }

  public static async deleteRoute(auth: AuthContext, routeId: string): Promise<{ success: boolean; message: string }> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const scope = resolveTenantScope(auth);

    const route = await Route.findOne({
      routeId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!route) throw new NotFoundError(`Route '${routeId}' was not found in your organization.`);

    const pendingVisit = await Visit.findOne({
      dealershipId: route.dealershipId,
      routeId,
      status: { $in: ["PLANNED", "IN_PROGRESS"] },
    }).lean();

    if (pendingVisit) {
      throw new ConflictError("Cannot delete or deactivate route with active or planned field visits. Reassign or cancel visits first.");
    }

    route.status = "INACTIVE";
    route.updatedBy = auth.user.id;
    await route.save();
    return { success: true, message: `Route '${routeId}' successfully deactivated.` };
  }
}
