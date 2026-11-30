import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateDealershipInput,
  UpdateDealershipInput,
  ChangeDealershipStatusInput,
  DealershipPaginationResult,
  IDealership,
  IDealershipRecovery,
} from "@/types/dealership";
import { requireDealershipAccess } from "@/lib/auth/authorization";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  DealershipRecoveryService,
  sanitizeDiagnosticError,
} from "./recovery-service";
import { DealershipCreationService } from "./create-dealership";
import { DealershipMutationService } from "./dealership-mutations";

export { sanitizeDiagnosticError };

export interface ListDealershipsOptions {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

/**
 * Dealership Domain Service Facade
 * Delegates domain operations to modular sub-services while preserving 100% backward compatibility.
 */
export class DealershipService {
  /**
   * List authorized dealerships with server-side pagination, search, and filtering.
   */
  public static async listDealerships(
    auth: AuthContext,
    options: ListDealershipsOptions = {}
  ): Promise<DealershipPaginationResult> {
    const scope = resolveTenantScope(auth);
    await connectToDatabase();

    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(options.limit) || 10));
    const skip = (page - 1) * limit;

    const query: Record<string, any> = {
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    if (options.status) {
      const upperStatus = options.status.toUpperCase();
      if (!["ACTIVE", "INACTIVE", "SUSPENDED"].includes(upperStatus)) {
        throw new ForbiddenError(`Invalid status filter '${options.status}'.`);
      }
      query.status = upperStatus;
    }

    if (options.search && options.search.trim().length > 0) {
      const sanitized = options.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: sanitized, $options: "i" } },
        { code: { $regex: sanitized, $options: "i" } },
        { city: { $regex: sanitized, $options: "i" } },
        { region: { $regex: sanitized, $options: "i" } },
      ];
    }

    const [items, total] = await Promise.all([
      Dealership.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Dealership.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      items: items.map((doc: any) => ({
        ...doc,
        _id: doc._id.toString(),
      })) as IDealership[],
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasMore: page < totalPages,
      },
    };
  }

  /**
   * Get dealership details by unique ID with strict tenant isolation verification.
   */
  public static async getDealershipById(
    auth: AuthContext,
    dealershipId: string
  ): Promise<IDealership> {
    requireDealershipAccess(auth, dealershipId);

    const businessId = auth.membership.businessId;
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "User membership is missing an authoritative organization/businessId."
      );
    }

    await connectToDatabase();

    const dealership = await Dealership.findOne({
      businessId: businessId.trim(),
      dealershipId,
    }).lean();

    if (!dealership) {
      throw new NotFoundError(
        `Dealership with ID '${dealershipId}' not found in your organization.`
      );
    }

    return {
      ...dealership,
      _id: (dealership as any)._id.toString(),
    } as IDealership;
  }

  /**
   * Create a new dealership.
   */
  public static async createDealership(
    auth: AuthContext,
    input: CreateDealershipInput
  ): Promise<IDealership> {
    return DealershipCreationService.createDealership(auth, input);
  }

  /**
   * Edit dealership details.
   */
  public static async updateDealership(
    auth: AuthContext,
    dealershipId: string,
    input: UpdateDealershipInput
  ): Promise<IDealership> {
    return DealershipMutationService.updateDealership(auth, dealershipId, input);
  }

  /**
   * Safely transition dealership lifecycle status (ACTIVE, INACTIVE, SUSPENDED).
   */
  public static async changeDealershipStatus(
    auth: AuthContext,
    dealershipId: string,
    input: ChangeDealershipStatusInput
  ): Promise<IDealership> {
    return DealershipMutationService.changeDealershipStatus(auth, dealershipId, input);
  }

  /**
   * Idempotent recovery operation for failed dealership creations.
   */
  public static async reconcileDealershipCleanup(
    dealershipId: string,
    businessId: string
  ): Promise<{
    success: boolean;
    resolved: boolean;
    message: string;
    dealershipId: string;
  }> {
    return DealershipRecoveryService.reconcileDealershipCleanup(dealershipId, businessId);
  }

  /**
   * List all pending, failed, or in-progress recovery records for an authorized business.
   */
  public static async listPendingRecoveries(
    businessId: string
  ): Promise<IDealershipRecovery[]> {
    return DealershipRecoveryService.listPendingRecoveries(businessId);
  }
}
