import crypto from "crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Outlet, Beat, Route, Visit, Dealership, Membership, User } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateOutletInput,
  UpdateOutletInput,
  OutletQueryInput,
  OutletDTO,
  CreateBeatInput,
  UpdateBeatInput,
  BeatQueryInput,
  BeatDTO,
  CreateRouteInput,
  UpdateRouteInput,
  RouteQueryInput,
  RouteDTO,
  CreateVisitInput,
  CheckInInput,
  CheckOutInput,
  CancelVisitInput,
  VisitQueryInput,
  VisitDTO,
  SrDashboardSummaryDTO,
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

export class FieldOperationsService {
  // ==========================================
  // OUTLET SERVICE METHODS
  // ==========================================

  public static async createOutlet(
    auth: AuthContext,
    input: CreateOutletInput
  ): Promise<OutletDTO> {
    await connectToDatabase();

    // 1. Authorization: Only Admins can create outlets (SR cannot create or change dealership ownership)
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

    return this.mapOutletToDTO(newOutlet);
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

    // Role-specific scoping: If SR, can only access assigned outlets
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

    // Populate SR names
    const srIds = Array.from(new Set(items.map((i) => i.assignedSrId).filter(Boolean))) as string[];
    const srUsers = srIds.length > 0
      ? await User.find({ _id: { $in: srIds } }).select("name").lean()
      : [];
    const srNameMap = new Map(srUsers.map((u) => [u._id.toString(), u.name]));

    const dtos = items.map((doc) => {
      const dto = this.mapOutletToDTO(doc);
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

    const dto = this.mapOutletToDTO(outlet);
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

    // If code is modified, check collision within dealership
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

    // If assignedSrId updated, verify SR is valid in this dealership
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

    return this.mapOutletToDTO(outlet);
  }

  // ==========================================
  // BEAT SERVICE METHODS
  // ==========================================

  public static async createBeat(
    auth: AuthContext,
    input: CreateBeatInput
  ): Promise<BeatDTO> {
    await connectToDatabase();

    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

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

    const cleanBusinessId = auth.membership.businessId!;
    const normalizedCode = input.beatCode.trim().toUpperCase();

    // Check duplicate beatCode
    const existingCode = await Beat.findOne({
      dealershipId: targetDealershipId,
      beatCode: normalizedCode,
    }).lean();

    if (existingCode) {
      throw new ConflictError(
        `A beat with code '${normalizedCode}' already exists in this dealership.`
      );
    }

    // Verify all outletIds belong to the same dealership
    if (input.outletIds && input.outletIds.length > 0) {
      const validOutlets = await Outlet.find({
        outletId: { $in: input.outletIds },
        dealershipId: targetDealershipId,
      }).select("outletId").lean();

      if (validOutlets.length !== input.outletIds.length) {
        throw new ValidationError(
          "One or more assigned outlets do not exist or belong to a different dealership."
        );
      }
    }

    // If SR assigned, verify SR belongs to same dealership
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
          `Assigned SR '${input.assignedSrId}' is not an active SR in dealership '${targetDealershipId}'.`
        );
      }
    }

    const baseSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const cryptoSuffix = crypto.randomUUID().slice(0, 8);
    const beatId = `beat-${baseSlug}-${cryptoSuffix}`;

    const newBeat = await Beat.create({
      beatId,
      beatCode: normalizedCode,
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      dealershipId: targetDealershipId,
      businessId: cleanBusinessId,
      assignedSrId: input.assignedSrId?.trim() || undefined,
      plannedVisitDays: input.plannedVisitDays,
      outletIds: input.outletIds || [],
      status: input.status || "ACTIVE",
      createdBy: auth.user.id,
      updatedBy: auth.user.id,
    });

    return this.mapBeatToDTO(newBeat);
  }

  public static async listBeats(
    auth: AuthContext,
    query: BeatQueryInput
  ): Promise<{ items: BeatDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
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

    if (query.day) {
      mongoFilter.plannedVisitDays = query.day;
    }

    if (query.status && query.status !== "ALL") {
      mongoFilter.status = query.status;
    }

    if (query.search && query.search.trim().length > 0) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      mongoFilter.$or = [{ name: searchRegex }, { beatCode: searchRegex }, { description: searchRegex }];
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Beat.find(mongoFilter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Beat.countDocuments(mongoFilter),
    ]);

    // Populate SR names
    const srIds = Array.from(new Set(items.map((i) => i.assignedSrId).filter(Boolean))) as string[];
    const srUsers = srIds.length > 0
      ? await User.find({ _id: { $in: srIds } }).select("name").lean()
      : [];
    const srNameMap = new Map(srUsers.map((u) => [u._id.toString(), u.name]));

    const dtos = items.map((doc) => {
      const dto = this.mapBeatToDTO(doc);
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

  public static async getBeatById(auth: AuthContext, beatId: string): Promise<BeatDTO> {
    await connectToDatabase();

    const beat = await Beat.findOne({ beatId }).lean();
    if (!beat) {
      throw new NotFoundError(`Beat '${beatId}' was not found.`);
    }

    requireDealershipAccess(auth, beat.dealershipId);

    const dto = this.mapBeatToDTO(beat);
    if (beat.assignedSrId && mongoose.isValidObjectId(beat.assignedSrId)) {
      const srUser = await User.findById(beat.assignedSrId).select("name").lean();
      dto.assignedSrName = srUser?.name || "Unknown SR";
    }

    return dto;
  }

  public static async updateBeat(
    auth: AuthContext,
    beatId: string,
    input: UpdateBeatInput
  ): Promise<BeatDTO> {
    await connectToDatabase();

    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const beat = await Beat.findOne({ beatId });
    if (!beat) {
      throw new NotFoundError(`Beat '${beatId}' was not found.`);
    }

    requireDealershipAccess(auth, beat.dealershipId);

    if (input.beatCode) {
      const normalizedCode = input.beatCode.trim().toUpperCase();
      if (normalizedCode !== beat.beatCode) {
        const existing = await Beat.findOne({
          dealershipId: beat.dealershipId,
          beatCode: normalizedCode,
          beatId: { $ne: beatId },
        }).lean();
        if (existing) {
          throw new ConflictError(
            `A beat with code '${normalizedCode}' already exists in this dealership.`
          );
        }
        beat.beatCode = normalizedCode;
      }
    }

    if (input.outletIds) {
      const validOutlets = await Outlet.find({
        outletId: { $in: input.outletIds },
        dealershipId: beat.dealershipId,
      }).select("outletId").lean();

      if (validOutlets.length !== input.outletIds.length) {
        throw new ValidationError(
          "One or more assigned outlets do not exist or belong to a different dealership."
        );
      }
      beat.outletIds = input.outletIds;
    }

    if (input.assignedSrId !== undefined) {
      const newSrId = input.assignedSrId?.trim() || "";
      if (newSrId.length > 0) {
        const srMembership = await Membership.findOne({
          userId: newSrId,
          dealershipId: beat.dealershipId,
          businessId: beat.businessId,
          role: "SALES_REPRESENTATIVE",
          status: "ACTIVE",
        }).lean();
        if (!srMembership) {
          throw new ValidationError(
            `Assigned SR '${newSrId}' is not an active SR in dealership '${beat.dealershipId}'.`
          );
        }
        beat.assignedSrId = newSrId;
      } else {
        beat.assignedSrId = undefined;
      }
    }

    if (input.name) beat.name = input.name.trim();
    if (input.description !== undefined) beat.description = input.description?.trim() || undefined;
    if (input.plannedVisitDays) beat.plannedVisitDays = input.plannedVisitDays;
    if (input.status) beat.status = input.status;

    beat.updatedBy = auth.user.id;
    await beat.save();

    return this.mapBeatToDTO(beat);
  }

  // ==========================================
  // ROUTE SERVICE METHODS
  // ==========================================

  public static async createRoute(
    auth: AuthContext,
    input: CreateRouteInput
  ): Promise<RouteDTO> {
    await connectToDatabase();

    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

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

    const cleanBusinessId = auth.membership.businessId!;
    const normalizedCode = input.routeCode.trim().toUpperCase();

    const existingCode = await Route.findOne({
      dealershipId: targetDealershipId,
      routeCode: normalizedCode,
    }).lean();

    if (existingCode) {
      throw new ConflictError(
        `A route with code '${normalizedCode}' already exists in this dealership.`
      );
    }

    // If beatId provided, verify beat belongs to same dealership
    if (input.beatId && input.beatId.trim().length > 0) {
      const beat = await Beat.findOne({
        beatId: input.beatId.trim(),
        dealershipId: targetDealershipId,
      }).lean();
      if (!beat) {
        throw new ValidationError(
          `Associated beat '${input.beatId}' was not found in dealership '${targetDealershipId}'.`
        );
      }
    }

    // Verify all route stop outlets belong to target dealership
    if (input.outlets && input.outlets.length > 0) {
      const outletIds = input.outlets.map((o) => o.outletId);
      const validOutlets = await Outlet.find({
        outletId: { $in: outletIds },
        dealershipId: targetDealershipId,
      }).select("outletId").lean();

      if (validOutlets.length !== outletIds.length) {
        throw new ValidationError(
          "One or more route outlets do not exist or belong to a different dealership."
        );
      }
    }

    // Verify SR if provided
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
          `Assigned SR '${input.assignedSrId}' is not an active SR in dealership '${targetDealershipId}'.`
        );
      }
    }

    const baseSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const cryptoSuffix = crypto.randomUUID().slice(0, 8);
    const routeId = `route-${baseSlug}-${cryptoSuffix}`;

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

    return this.mapRouteToDTO(newRoute);
  }

  public static async listRoutes(
    auth: AuthContext,
    query: RouteQueryInput
  ): Promise<{ items: RouteDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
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

    if (query.beatId) {
      mongoFilter.beatId = query.beatId.trim();
    }

    if (query.status && query.status !== "ALL") {
      mongoFilter.status = query.status;
    }

    if (query.search && query.search.trim().length > 0) {
      const searchRegex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      mongoFilter.$or = [{ name: searchRegex }, { routeCode: searchRegex }, { description: searchRegex }];
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Route.find(mongoFilter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Route.countDocuments(mongoFilter),
    ]);

    // Populate SR and Beat names
    const srIds = Array.from(new Set(items.map((i) => i.assignedSrId).filter(Boolean))) as string[];
    const beatIds = Array.from(new Set(items.map((i) => i.beatId).filter(Boolean))) as string[];

    const [srUsers, beats] = await Promise.all([
      srIds.length > 0 ? User.find({ _id: { $in: srIds } }).select("name").lean() : [],
      beatIds.length > 0 ? Beat.find({ beatId: { $in: beatIds } }).select("beatId name").lean() : [],
    ]);

    const srNameMap = new Map(srUsers.map((u) => [u._id.toString(), u.name]));
    const beatNameMap = new Map(beats.map((b) => [b.beatId, b.name]));

    const dtos = items.map((doc) => {
      const dto = this.mapRouteToDTO(doc);
      if (doc.assignedSrId) dto.assignedSrName = srNameMap.get(doc.assignedSrId) || "Unknown SR";
      if (doc.beatId) dto.beatName = beatNameMap.get(doc.beatId) || "Unknown Beat";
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

  public static async getRouteById(auth: AuthContext, routeId: string): Promise<RouteDTO> {
    await connectToDatabase();

    const route = await Route.findOne({ routeId }).lean();
    if (!route) {
      throw new NotFoundError(`Route '${routeId}' was not found.`);
    }

    requireDealershipAccess(auth, route.dealershipId);

    const dto = this.mapRouteToDTO(route);
    if (route.assignedSrId && mongoose.isValidObjectId(route.assignedSrId)) {
      const srUser = await User.findById(route.assignedSrId).select("name").lean();
      dto.assignedSrName = srUser?.name || "Unknown SR";
    }
    if (route.beatId) {
      const beat = await Beat.findOne({ beatId: route.beatId }).select("name").lean();
      dto.beatName = beat?.name || "Unknown Beat";
    }

    // Populate outlet names for stops
    const outletIds = route.outlets.map((o) => o.outletId);
    if (outletIds.length > 0) {
      const outlets = await Outlet.find({ outletId: { $in: outletIds } }).select("outletId name outletCode").lean();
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

  public static async updateRoute(
    auth: AuthContext,
    routeId: string,
    input: UpdateRouteInput
  ): Promise<RouteDTO> {
    await connectToDatabase();

    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const route = await Route.findOne({ routeId });
    if (!route) {
      throw new NotFoundError(`Route '${routeId}' was not found.`);
    }

    requireDealershipAccess(auth, route.dealershipId);

    if (input.routeCode) {
      const normalizedCode = input.routeCode.trim().toUpperCase();
      if (normalizedCode !== route.routeCode) {
        const existing = await Route.findOne({
          dealershipId: route.dealershipId,
          routeCode: normalizedCode,
          routeId: { $ne: routeId },
        }).lean();
        if (existing) {
          throw new ConflictError(
            `A route with code '${normalizedCode}' already exists in this dealership.`
          );
        }
        route.routeCode = normalizedCode;
      }
    }

    if (input.beatId !== undefined) {
      const newBeatId = input.beatId?.trim() || "";
      if (newBeatId.length > 0) {
        const beat = await Beat.findOne({ beatId: newBeatId, dealershipId: route.dealershipId }).lean();
        if (!beat) {
          throw new ValidationError(
            `Associated beat '${newBeatId}' was not found in dealership '${route.dealershipId}'.`
          );
        }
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
      }).select("outletId").lean();

      if (validOutlets.length !== outletIds.length) {
        throw new ValidationError(
          "One or more route outlets do not exist or belong to a different dealership."
        );
      }
      route.outlets = input.outlets as any;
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
        if (!srMembership) {
          throw new ValidationError(
            `Assigned SR '${newSrId}' is not an active SR in dealership '${route.dealershipId}'.`
          );
        }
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

    return this.mapRouteToDTO(route);
  }

  // ==========================================
  // VISIT SERVICE METHODS
  // ==========================================

  public static async createVisit(
    auth: AuthContext,
    input: CreateVisitInput
  ): Promise<VisitDTO> {
    await connectToDatabase();

    // Verify dealership access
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

    // Verify outlet exists and belongs to dealership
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

    // Verify target SR exists and belongs to dealership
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

    const dto = this.mapVisitToDTO(newVisit);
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

    // If SR, must be the assigned SR
    if (auth.role === "SALES_REPRESENTATIVE" && visit.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check in to a visit assigned to another Sales Representative.");
    }

    // Validate lifecycle state transition
    if (visit.status !== "PLANNED") {
      throw new ValidationError(
        `Cannot check in to visit '${visitId}'. Current status is '${visit.status}' (expected 'PLANNED').`
      );
    }

    // Prevent duplicate active check-ins for this SR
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

    // Server-side authoritative timestamp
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

    // Populate Outlets, SRs, Beats, Routes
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
      const dto = this.mapVisitToDTO(doc);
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

    const dto = this.mapVisitToDTO(visit);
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

  // ==========================================
  // SR MOBILE DASHBOARD SUMMARY
  // ==========================================

  public static async getSrDashboardSummary(
    auth: AuthContext,
    targetDate?: string
  ): Promise<SrDashboardSummaryDTO> {
    await connectToDatabase();

    const todayDate = targetDate || new Date().toISOString().slice(0, 10);
    const srId = auth.user.id;
    const dealershipId = auth.membership.dealershipId;

    if (!dealershipId) {
      throw new ForbiddenError("Sales Representative must be assigned to an active dealership.");
    }

    const [dealership, activeVisitDoc, todayVisitsDocs, beatsDocs] = await Promise.all([
      Dealership.findOne({ dealershipId }).select("name").lean(),
      Visit.findOne({ srId, status: "IN_PROGRESS" }).lean(),
      Visit.find({ srId, dealershipId, plannedDate: todayDate }).sort({ createdAt: 1 }).lean(),
      Beat.find({ dealershipId, assignedSrId: srId, status: "ACTIVE" }).lean(),
    ]);

    // Populate outlet names for todayVisits
    const outletIds = Array.from(
      new Set([
        ...todayVisitsDocs.map((v) => v.outletId),
        ...(activeVisitDoc ? [activeVisitDoc.outletId] : []),
      ])
    );

    const outlets = outletIds.length > 0
      ? await Outlet.find({ outletId: { $in: outletIds } }).select("outletId name outletCode address").lean()
      : [];
    const outletMap = new Map(outlets.map((o) => [o.outletId, o]));

    const todayVisits = todayVisitsDocs.map((doc) => {
      const dto = this.mapVisitToDTO(doc);
      const o = outletMap.get(doc.outletId);
      if (o) {
        dto.outletName = o.name;
        dto.outletCode = o.outletCode;
        dto.outletAddress = o.address;
      }
      dto.srName = auth.user.name;
      return dto;
    });

    let activeVisit: VisitDTO | null = null;
    if (activeVisitDoc) {
      activeVisit = this.mapVisitToDTO(activeVisitDoc);
      const o = outletMap.get(activeVisitDoc.outletId);
      if (o) {
        activeVisit.outletName = o.name;
        activeVisit.outletCode = o.outletCode;
        activeVisit.outletAddress = o.address;
      }
      activeVisit.srName = auth.user.name;
    }

    const completedCount = todayVisitsDocs.filter((v) => v.status === "COMPLETED").length;
    const inProgressCount = todayVisitsDocs.filter((v) => v.status === "IN_PROGRESS").length;
    const pendingCount = todayVisitsDocs.filter((v) => v.status === "PLANNED").length;

    const assignedBeats = beatsDocs.map((b) => this.mapBeatToDTO(b));

    return {
      srId,
      srName: auth.user.name,
      dealershipId,
      dealershipName: dealership?.name,
      todayDate,
      metrics: {
        todayPlannedCount: todayVisitsDocs.length,
        completedCount,
        inProgressCount,
        pendingCount,
      },
      activeVisit,
      assignedBeats,
      todayVisits,
    };
  }

  // ==========================================
  // DTO MAPPERS
  // ==========================================

  private static mapOutletToDTO(doc: any): OutletDTO {
    return {
      id: doc._id?.toString() || doc.outletId,
      outletId: doc.outletId,
      outletCode: doc.outletCode,
      name: doc.name,
      ownerName: doc.ownerName,
      phone: doc.phone,
      email: doc.email,
      address: doc.address,
      dealershipId: doc.dealershipId,
      businessId: doc.businessId,
      assignedSrId: doc.assignedSrId,
      latitude: doc.latitude,
      longitude: doc.longitude,
      status: doc.status,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
    };
  }

  private static mapBeatToDTO(doc: any): BeatDTO {
    return {
      id: doc._id?.toString() || doc.beatId,
      beatId: doc.beatId,
      beatCode: doc.beatCode,
      name: doc.name,
      description: doc.description,
      dealershipId: doc.dealershipId,
      businessId: doc.businessId,
      assignedSrId: doc.assignedSrId,
      plannedVisitDays: doc.plannedVisitDays || [],
      outletIds: doc.outletIds || [],
      outletCount: (doc.outletIds || []).length,
      status: doc.status,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
    };
  }

  private static mapRouteToDTO(doc: any): RouteDTO {
    return {
      id: doc._id?.toString() || doc.routeId,
      routeId: doc.routeId,
      routeCode: doc.routeCode,
      name: doc.name,
      description: doc.description,
      dealershipId: doc.dealershipId,
      businessId: doc.businessId,
      beatId: doc.beatId,
      assignedSrId: doc.assignedSrId,
      outlets: (doc.outlets || []).map((o: any) => ({
        outletId: o.outletId,
        sequenceOrder: o.sequenceOrder,
        stopName: o.stopName,
        latitude: o.latitude,
        longitude: o.longitude,
      })),
      status: doc.status,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
    };
  }

  private static mapVisitToDTO(doc: any): VisitDTO {
    return {
      id: doc._id?.toString() || doc.visitId,
      visitId: doc.visitId,
      outletId: doc.outletId,
      dealershipId: doc.dealershipId,
      businessId: doc.businessId,
      srId: doc.srId,
      beatId: doc.beatId,
      routeId: doc.routeId,
      plannedDate: doc.plannedDate,
      status: doc.status,
      checkIn: doc.checkIn
        ? {
            timestamp: doc.checkIn.timestamp instanceof Date ? doc.checkIn.timestamp.toISOString() : String(doc.checkIn.timestamp || ""),
            latitude: doc.checkIn.latitude,
            longitude: doc.checkIn.longitude,
            accuracy: doc.checkIn.accuracy,
            verified: doc.checkIn.verified,
          }
        : null,
      checkOut: doc.checkOut
        ? {
            timestamp: doc.checkOut.timestamp instanceof Date ? doc.checkOut.timestamp.toISOString() : String(doc.checkOut.timestamp || ""),
            latitude: doc.checkOut.latitude,
            longitude: doc.checkOut.longitude,
            accuracy: doc.checkOut.accuracy,
          }
        : null,
      durationMinutes: doc.durationMinutes || 0,
      notes: doc.notes || "",
      outcome: doc.outcome,
      cancellationReason: doc.cancellationReason,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || ""),
    };
  }
}
