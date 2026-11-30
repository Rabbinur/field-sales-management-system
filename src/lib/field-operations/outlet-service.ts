import crypto from "crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Outlet, Dealership, Membership, User } from "@/models";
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

export class OutletService {
  public static async createOutlet(
    auth: AuthContext,
    input: CreateOutletInput
  ): Promise<OutletDTO> {
    await connectToDatabase();

    // 1. Authorization: Only Admins can create outlets
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    // 2. Resolve authoritative dealership & tenant boundaries
    if (
      auth.role === "DEALERSHIP_ADMIN" &&
      input.dealershipId &&
      input.dealershipId !== auth.membership.dealershipId
    ) {
      throw new ForbiddenError(
        `Dealership Admin cannot create records for another dealership '${input.dealershipId}'.`
      );
    }

    const targetDealershipId =
      auth.role === "DEALERSHIP_ADMIN"
        ? auth.membership.dealershipId!
        : input.dealershipId;

    requireDealershipAccess(auth, targetDealershipId);

    const cleanBusinessId = auth.membership.businessId;
    if (!cleanBusinessId) {
      throw new ForbiddenError("Missing authoritative organization context.");
    }

    // 3. Verify Dealership exists and is ACTIVE
    const dealership = await Dealership.findOne({
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      status: "ACTIVE",
    }).lean();

    if (!dealership) {
      throw new NotFoundError(
        `Target dealership '${targetDealershipId}' is not active or does not exist.`
      );
    }

    // 4. Verify unique outletCode within this dealership
    const normalizedCode = input.outletCode.trim().toUpperCase();
    const existingCode = await Outlet.findOne({
      dealershipId: targetDealershipId,
      outletCode: normalizedCode,
    }).lean();

    if (existingCode) {
      throw new ConflictError(
        `An outlet with code '${normalizedCode}' already exists in this dealership.`
      );
    }

    // 5. If assignedSrId is provided, verify SR belongs to the same dealership
    if (input.assignedSrId && input.assignedSrId.trim().length > 0) {
      const srMembership = await Membership.findOne({
        userId: input.assignedSrId.trim(),
        dealershipId: targetDealershipId,
        businessId: cleanBusinessId,
        role: "SALES_REPRESENTATIVE",
        status: "ACTIVE",
      }).lean();

      if (!srMembership) {
        throw new ValidationError(
          `Assigned Sales Representative '${input.assignedSrId}' is not an active SR in dealership '${targetDealershipId}'.`
        );
      }
    }

    // 6. Generate collision-safe outletId
    const baseSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const cryptoSuffix = crypto.randomUUID().slice(0, 8);
    const outletId = `out-${baseSlug}-${cryptoSuffix}`;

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

    const mongoFilter: Record<string, any> = {
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    if (auth.role === "SALES_REPRESENTATIVE") {
      mongoFilter.dealershipId = auth.membership.dealershipId;
      mongoFilter.$or = [
        { assignedSrId: auth.user.id },
        { assignedSrId: { $exists: false } },
        { assignedSrId: "" },
        { assignedSrId: null },
      ];
    } else if (query.assignedSrId) {
      mongoFilter.assignedSrId = query.assignedSrId.trim();
    }

    if (query.status && query.status !== "ALL") {
      mongoFilter.status = query.status;
    }

    if (query.search && query.search.trim().length > 0) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      mongoFilter.$or = [
        { name: searchRegex },
        { outletCode: searchRegex },
        { ownerName: searchRegex },
        { phone: searchRegex },
      ];
    }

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
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  public static async getOutletById(auth: AuthContext, outletId: string): Promise<OutletDTO> {
    await connectToDatabase();

    const outlet = await Outlet.findOne({ outletId }).lean();
    if (!outlet) {
      throw new NotFoundError(`Outlet '${outletId}' was not found.`);
    }

    requireDealershipAccess(auth, outlet.dealershipId);

    if (auth.role === "SALES_REPRESENTATIVE") {
      if (outlet.dealershipId !== auth.membership.dealershipId) {
        throw new ForbiddenError("You are not authorized to view this outlet.");
      }
    }

    const dto = mapOutletToDTO(outlet);
    if (outlet.assignedSrId && mongoose.isValidObjectId(outlet.assignedSrId)) {
      const srUser = await User.findById(outlet.assignedSrId).select("name").lean();
      dto.assignedSrName = srUser?.name || "Unknown SR";
    }

    return dto;
  }

  public static async updateOutlet(
    auth: AuthContext,
    outletId: string,
    input: UpdateOutletInput
  ): Promise<OutletDTO> {
    await connectToDatabase();

    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const outlet = await Outlet.findOne({ outletId });
    if (!outlet) {
      throw new NotFoundError(`Outlet '${outletId}' was not found.`);
    }

    requireDealershipAccess(auth, outlet.dealershipId);

    if (input.outletCode) {
      const normalizedCode = input.outletCode.trim().toUpperCase();
      if (normalizedCode !== outlet.outletCode) {
        const existing = await Outlet.findOne({
          dealershipId: outlet.dealershipId,
          outletCode: normalizedCode,
          outletId: { $ne: outletId },
        }).lean();
        if (existing) {
          throw new ConflictError(
            `An outlet with code '${normalizedCode}' already exists in this dealership.`
          );
        }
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
        if (!srMembership) {
          throw new ValidationError(
            `Assigned SR '${newSrId}' is not an active SR in dealership '${outlet.dealershipId}'.`
          );
        }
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
    if (input.status) outlet.status = input.status;

    outlet.updatedBy = auth.user.id;
    await outlet.save();

    return mapOutletToDTO(outlet);
  }
}
