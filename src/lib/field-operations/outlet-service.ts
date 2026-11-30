import crypto from "crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Outlet, Dealership, Membership, User, Route, Visit } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateOutletInput,
  UpdateOutletInput,
  OutletQueryInput,
  OutletDTO,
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
import { mapOutletToDTO } from "./mappers";

function buildLocation(lat?: number | null, lng?: number | null) {
  if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new ValidationError("Invalid coordinates: latitude must be in [-90, 90], longitude in [-180, 180].");
    }
    return { type: "Point" as const, coordinates: [lng, lat] as [number, number] };
  }
  return null;
}

export class OutletService {
  public static async createOutlet(auth: AuthContext, input: CreateOutletInput): Promise<OutletDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    if (auth.role === "DEALERSHIP_ADMIN" && input.dealershipId && input.dealershipId !== auth.membership.dealershipId) {
      throw new ForbiddenError(`Dealership Admin cannot create records for another dealership '${input.dealershipId}'.`);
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
    if (!dealership) {
      throw new NotFoundError(`Target dealership '${targetDealershipId}' is not active or does not exist.`);
    }

    const normalizedCode = input.outletCode.trim().toUpperCase();
    const existingCode = await Outlet.findOne({ dealershipId: targetDealershipId, outletCode: normalizedCode }).lean();
    if (existingCode) {
      throw new ConflictError(`An outlet with code '${normalizedCode}' already exists in this dealership.`);
    }

    if (input.assignedSrId && input.assignedSrId.trim().length > 0) {
      const srMembership = await Membership.findOne({
        userId: input.assignedSrId.trim(),
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
        role: "SALES_REPRESENTATIVE",
        status: "ACTIVE",
      }).lean();
      if (!srMembership) {
        throw new ValidationError(`Assigned Sales Representative '${input.assignedSrId}' is not an active SR in dealership '${targetDealershipId}'.`);
      }
    }

    const baseSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const cryptoSuffix = crypto.randomUUID().slice(0, 8);
    const outletId = `out-${baseSlug}-${cryptoSuffix}`;
    const location = buildLocation(input.latitude, input.longitude);

    const newOutlet = await Outlet.create({
      outletId,
      outletCode: normalizedCode,
      name: input.name.trim(),
      ownerName: input.ownerName.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim().toLowerCase() || undefined,
      address: input.address.trim(),
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      assignedSrId: input.assignedSrId?.trim() || undefined,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      location,
      status: input.status || "ACTIVE",
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });

    return mapOutletToDTO(newOutlet);
  }

  public static async listOutlets(
    auth: AuthContext,
    query: OutletQueryInput
  ): Promise<{ items: OutletDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth, query.dealershipId);

    // Compose filters using strict $and query composition to prevent search bypass
    const andClauses: Record<string, any>[] = [
      { businessId: scope.businessId },
      { dealershipId: scope.dealershipFilter },
    ];

    if (auth.role === "SALES_REPRESENTATIVE") {
      andClauses.push({ dealershipId: auth.membership.dealershipId });
      // SR must only access assigned outlets
      andClauses.push({ assignedSrId: auth.user.id });
    } else if (query.assignedSrId) {
      andClauses.push({ assignedSrId: query.assignedSrId.trim() });
    }

    if (query.status && query.status !== "ALL") {
      andClauses.push({ status: query.status });
    }

    if (query.nearLng !== undefined && query.nearLat !== undefined) {
      andClauses.push({
        location: {
          $nearSphere: {
            $geometry: { type: "Point", coordinates: [query.nearLng, query.nearLat] },
            ...(query.maxDistanceMeters ? { $maxDistance: query.maxDistanceMeters } : {}),
          },
        },
      });
    }

    if (query.search && query.search.trim().length > 0) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      andClauses.push({
        $or: [
          { name: searchRegex },
          { outletCode: searchRegex },
          { ownerName: searchRegex },
          { phone: searchRegex },
        ],
      });
    }

    const mongoFilter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Outlet.find(mongoFilter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Outlet.countDocuments(mongoFilter),
    ]);

    const srIds = Array.from(new Set(items.map((i) => i.assignedSrId).filter(Boolean))) as string[];
    const srUsers = srIds.length > 0
      ? await User.find({ _id: { $in: srIds } }).select("name").lean()
      : [];
    const srNameMap = new Map(srUsers.map((u) => [u._id.toString(), u.name]));

    const dtos = items.map((doc) => {
      const dto = mapOutletToDTO(doc);
      if (doc.assignedSrId) {
        dto.assignedSrName = srNameMap.get(doc.assignedSrId) || "Unknown SR";
      }
      return dto;
    });

    return {
      items: dtos,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getOutletById(auth: AuthContext, outletId: string): Promise<OutletDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const query: Record<string, any> = {
      outletId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    if (auth.role === "SALES_REPRESENTATIVE") {
      query.dealershipId = auth.membership.dealershipId;
      query.assignedSrId = auth.user.id;
    }

    const outlet = await Outlet.findOne(query).lean();
    if (!outlet) {
      throw new NotFoundError(`Outlet '${outletId}' was not found in your authorized territory.`);
    }

    const dto = mapOutletToDTO(outlet);
    if (outlet.assignedSrId && mongoose.isValidObjectId(outlet.assignedSrId)) {
      const srUser = await User.findById(outlet.assignedSrId).select("name").lean();
      dto.assignedSrName = srUser?.name || "Unknown SR";
    }

    return dto;
  }

  public static async updateOutlet(auth: AuthContext, outletId: string, input: UpdateOutletInput): Promise<OutletDTO> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const scope = resolveTenantScope(auth);

    const outlet = await Outlet.findOne({
      outletId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!outlet) throw new NotFoundError(`Outlet '${outletId}' was not found in your organization.`);

    if (input.outletCode) {
      const normalizedCode = input.outletCode.trim().toUpperCase();
      if (normalizedCode !== outlet.outletCode) {
        const existing = await Outlet.findOne({
          dealershipId: outlet.dealershipId,
          businessId: outlet.businessId,
          outletCode: normalizedCode,
          outletId: { $ne: outletId },
        }).lean();
        if (existing) throw new ConflictError(`An outlet with code '${normalizedCode}' already exists in this dealership.`);
        outlet.outletCode = normalizedCode;
      }
    }

    if (input.assignedSrId !== undefined) {
      const newSrId = input.assignedSrId?.trim() || "";
      if (newSrId.length > 0) {
        const srMembership = await Membership.findOne({
          userId: newSrId,
          dealershipId: outlet.dealershipId,
          businessId: outlet.businessId,
          role: "SALES_REPRESENTATIVE",
          status: "ACTIVE",
        }).lean();
        if (!srMembership) throw new ValidationError(`Assigned SR '${newSrId}' is not an active SR in dealership '${outlet.dealershipId}'.`);
        outlet.assignedSrId = newSrId;
      } else {
        outlet.assignedSrId = undefined;
      }
    }

    if (input.name) outlet.name = input.name.trim();
    if (input.ownerName) outlet.ownerName = input.ownerName.trim();
    if (input.phone) outlet.phone = input.phone.trim();
    if (input.email !== undefined) outlet.email = input.email?.trim().toLowerCase() || undefined;
    if (input.address) outlet.address = input.address.trim();
    if (input.latitude !== undefined) outlet.latitude = input.latitude;
    if (input.longitude !== undefined) outlet.longitude = input.longitude;

    if (input.latitude !== undefined || input.longitude !== undefined) {
      const lat = input.latitude !== undefined ? input.latitude : outlet.latitude;
      const lng = input.longitude !== undefined ? input.longitude : outlet.longitude;
      outlet.location = buildLocation(lat, lng);
    }
    if (input.status) outlet.status = input.status;

    outlet.updatedBy = auth.user.id;
    await outlet.save();
    return mapOutletToDTO(outlet);
  }

  public static async deleteOutlet(auth: AuthContext, outletId: string): Promise<{ success: boolean; message: string }> {
    await connectToDatabase();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const scope = resolveTenantScope(auth);

    const outlet = await Outlet.findOne({
      outletId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!outlet) throw new NotFoundError(`Outlet '${outletId}' was not found in your organization.`);

    // Safe referential integrity: check active routes and pending visits
    const [referencingRoute, pendingVisit] = await Promise.all([
      Route.findOne({ dealershipId: outlet.dealershipId, "outlets.outletId": outletId, status: "ACTIVE" }).lean(),
      Visit.findOne({ dealershipId: outlet.dealershipId, outletId, status: { $in: ["PLANNED", "IN_PROGRESS"] } }).lean(),
    ]);

    if (pendingVisit) {
      throw new ConflictError("Cannot delete or deactivate outlet with active or planned field visits. Reassign or cancel visits first.");
    }

    if (referencingRoute) {
      outlet.status = "INACTIVE";
      outlet.updatedBy = auth.user.id;
      await outlet.save();
      return { success: true, message: `Outlet '${outletId}' is referenced by active route '${referencingRoute.routeCode}' and has been safely deactivated.` };
    }

    outlet.status = "INACTIVE";
    outlet.updatedBy = auth.user.id;
    await outlet.save();
    return { success: true, message: `Outlet '${outletId}' successfully deactivated.` };
  }
}
