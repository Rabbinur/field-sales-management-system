import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Outlet, User } from "@/models";
import { AuthContext } from "@/types/auth";
import { OutletQueryInput, OutletDTO } from "@/types/field-operations";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { NotFoundError } from "@/lib/auth/errors";
import { mapOutletToDTO } from "./mappers";

export class OutletQueryService {
  public static async listOutlets(
    auth: AuthContext,
    query: OutletQueryInput
  ): Promise<{ items: OutletDTO[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> {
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
}
