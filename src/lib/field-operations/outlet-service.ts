import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Outlet, Dealership, Membership, Route, Visit } from "@/models";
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
import { OutletQueryService } from "./outlet-query-service";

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

  public static async listOutlets(auth: AuthContext, query: OutletQueryInput) {
    return OutletQueryService.listOutlets(auth, query);
  }

  public static async getOutletById(auth: AuthContext, outletId: string): Promise<OutletDTO> {
    return OutletQueryService.getOutletById(auth, outletId);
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
