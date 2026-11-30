import crypto from "crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Beat, Outlet, Membership, User } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateBeatInput,
  UpdateBeatInput,
  BeatQueryInput,
  BeatDTO,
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
import { mapBeatToDTO } from "./mappers";

export class BeatService {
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

    const existingCode = await Beat.findOne({
      dealershipId: targetDealershipId,
      beatCode: normalizedCode,
    }).lean();

    if (existingCode) {
      throw new ConflictError(
        `A beat with code '${normalizedCode}' already exists in this dealership.`
      );
    }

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

    return mapBeatToDTO(newBeat);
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

    const srIds = Array.from(new Set(items.map((i) => i.assignedSrId).filter(Boolean))) as string[];
    const srUsers = srIds.length > 0
      ? await User.find({ _id: { $in: srIds } }).select("name").lean()
      : [];
    const srNameMap = new Map(srUsers.map((u) => [u._id.toString(), u.name]));

    const dtos = items.map((doc) => {
      const dto = mapBeatToDTO(doc);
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

    const dto = mapBeatToDTO(beat);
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

    return mapBeatToDTO(beat);
  }
}
