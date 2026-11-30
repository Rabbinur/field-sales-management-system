import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Route, Dealership, Beat, Outlet, Membership, Visit } from "@/models";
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
import { RouteQueryService } from "./route-query-service";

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

  public static async listRoutes(auth: AuthContext, query: RouteQueryInput) {
    return RouteQueryService.listRoutes(auth, query);
  }

  public static async getRouteById(auth: AuthContext, routeId: string): Promise<RouteDTO> {
    return RouteQueryService.getRouteById(auth, routeId);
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

    if (input.outlets) {
      const outletIds = input.outlets.map((o) => o.outletId);
      if (outletIds.length > 0) {
        const validOutlets = await Outlet.find({
          outletId: { $in: outletIds },
          dealershipId: route.dealershipId,
          businessId: route.businessId,
        }).select("outletId").lean();
        if (validOutlets.length !== outletIds.length) {
          throw new ValidationError("One or more stops in this route reference outlets from another dealership or organization.");
        }
      }
      route.outlets = input.outlets as any;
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

    const activeVisit = await Visit.findOne({
      dealershipId: route.dealershipId,
      routeId,
      status: { $in: ["PLANNED", "IN_PROGRESS"] },
    }).lean();

    if (activeVisit) {
      throw new ConflictError("Cannot delete route associated with active or planned field visits. Reassign or cancel visits first.");
    }

    route.status = "INACTIVE";
    route.updatedBy = auth.user.id;
    await route.save();
    return { success: true, message: `Route '${routeId}' successfully deactivated.` };
  }
}
