import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership, Membership, Organization, DealershipRecovery } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  CreateDealershipInput,
  UpdateDealershipInput,
  ChangeDealershipStatusInput,
  DealershipPaginationResult,
  IDealership,
  DealershipStatus,
  IDealershipRecovery,
} from "@/types/dealership";
import {
  requireRole,
  requireDealershipAccess,
} from "@/lib/auth/authorization";
import { resolveTenantScope } from "@/lib/auth/tenant";
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
} from "@/lib/auth/errors";

export interface ListDealershipsOptions {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

/**
 * Dealership Domain Service
 * Encapsulates domain logic, multi-tenant isolation, organization governance,
 * lifecycle state machines, and data integrity.
 */
export class DealershipService {
  /**
   * List authorized dealerships with server-side pagination, search, and filtering.
   * Bound strictly to the actor's authoritative businessId and authorized dealership IDs.
   */
  public static async listDealerships(
    auth: AuthContext,
    options: ListDealershipsOptions = {}
  ): Promise<DealershipPaginationResult> {
    // 1. Authoritative tenant scoping (Fail fast)
    const scope = resolveTenantScope(auth);

    await connectToDatabase();

    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(options.limit) || 10));
    const skip = (page - 1) * limit;

    // 2. Build multi-tenant MongoDB query
    const query: Record<string, any> = {
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    };

    // Filter by status if requested
    if (options.status) {
      const upperStatus = options.status.toUpperCase();
      if (!["ACTIVE", "INACTIVE", "SUSPENDED"].includes(upperStatus)) {
        throw new ForbiddenError(`Invalid status filter '${options.status}'.`);
      }
      query.status = upperStatus;
    }

    // Search by name, code, city, or region (sanitized against ReDoS / regex injection)
    if (options.search && options.search.trim().length > 0) {
      const sanitized = options.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: sanitized, $options: "i" } },
        { code: { $regex: sanitized, $options: "i" } },
        { city: { $regex: sanitized, $options: "i" } },
        { region: { $regex: sanitized, $options: "i" } },
      ];
    }

    // 3. Query database with count & pagination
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
    // 1. Enforce tenant boundary (Fail fast)
    requireDealershipAccess(auth, dealershipId);

    const businessId = auth.membership.businessId;
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "User membership is missing an authoritative organization/businessId."
      );
    }

    await connectToDatabase();

    // Query must be scoped to both businessId and dealershipId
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
   * - Restricted strictly to MOTHER_COMPANY_ADMIN.
   * - Verifies that the referenced organization exists and is ACTIVE.
   * - Derives businessId authoritatively from session membership (NEVER falls back).
   * - Generates cryptographically collision-safe dealership IDs.
   * - Appends new hub to creator's allowlist with safe compensation on failure.
   */
  public static async createDealership(
    auth: AuthContext,
    input: CreateDealershipInput
  ): Promise<IDealership> {
    // 1. Role validation (Fail fast): Only Mother Company Admin can register new dealerships
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);

    // 2. Authoritative organization context verification (Zero hardcoded fallbacks)
    const businessId = auth.membership.businessId;
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "Mother Company Admin membership is missing an authoritative organization/businessId."
      );
    }
    const cleanBusinessId = businessId.trim();

    await connectToDatabase();

    // 3. Organization Integrity: Verify organization exists and is ACTIVE in database
    const orgDoc = await Organization.findOne({
      organizationId: cleanBusinessId,
    }).lean();

    if (!orgDoc) {
      throw new NotFoundError(
        `Referenced organization '${cleanBusinessId}' does not exist.`
      );
    }

    if (orgDoc.status !== "ACTIVE") {
      throw new ForbiddenError(
        `Organization '${cleanBusinessId}' is currently inactive. Dealership registration is blocked.`
      );
    }

    // 4. Validate code uniqueness within the organization
    const normalizedCode = input.code.trim().toUpperCase();
    const existingByCode = await Dealership.findOne({
      businessId: cleanBusinessId,
      code: normalizedCode,
    }).lean();

    if (existingByCode) {
      throw new ConflictError(
        `A dealership with code '${normalizedCode}' already exists in organization '${cleanBusinessId}'.`
      );
    }

    // 5. Collision-Safe ID Generation with Cryptographic Randomness and Bounded Retries
    const baseSlug = normalizedCode.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const maxRetries = 3;
    let createdDoc: any = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const cryptoSuffix = crypto.randomUUID().slice(0, 8);
      const dealershipId = `dlr-${baseSlug}-${cryptoSuffix}`;

      try {
        createdDoc = await Dealership.create({
          dealershipId,
          name: input.name.trim(),
          legalName: input.legalName?.trim(),
          code: normalizedCode,
          businessId: cleanBusinessId,
          erpDealershipCode: input.erpDealershipCode?.trim(),
          contactPerson: input.contactPerson.trim(),
          phone: input.phone.trim(),
          email: input.email.trim().toLowerCase(),
          address: input.address.trim(),
          city: input.city.trim(),
          district: input.district.trim(),
          region: input.region.trim(),
          status: "ACTIVE",
          createdBy: auth.user.id,
          updatedBy: auth.user.id,
          metadata: {
            creatorRole: auth.role,
            creationTimestamp: new Date().toISOString(),
            statusHistory: [
              {
                from: "INITIAL",
                to: "ACTIVE",
                changedBy: auth.user.id,
                changedAt: new Date().toISOString(),
                reason: "Initial dealership provisioning",
              },
            ],
          },
        });
        break; // Successfully created
      } catch (err: any) {
        // If error is duplicate key on dealershipId (11000), retry with new UUID
        if (err.code === 11000 && attempt < maxRetries) {
          // If collision was on code, fail immediately
          if (err.keyPattern?.code) {
            throw new ConflictError(
              `A dealership with code '${normalizedCode}' already exists.`
            );
          }
          continue;
        }
        if (err.code === 11000) {
          throw new ConflictError(
            `Database conflict creating dealership. Code '${normalizedCode}' or ID already registered.`
          );
        }
        throw err;
      }
    }

    if (!createdDoc) {
      throw new ConflictError("Failed to provision dealership after collision retries.");
    }

    // 6. Membership Allowlist Synchronization with durable compensation recovery
    // Standalone MongoDB does not provide multi-document ACID transaction guarantees.
    // An application-level compensation pattern with durable recovery records is employed.
    try {
      const updateResult = await Membership.findOneAndUpdate(
        {
          _id: auth.membership.id,
          businessId: cleanBusinessId, // Ensure creator's membership belongs to same business
        },
        {
          $addToSet: { allowedDealershipIds: createdDoc.dealershipId },
        },
        { new: true }
      );

      if (!updateResult) {
        throw new Error("Creator membership not found or business scope mismatch.");
      }
    } catch (membershipError: any) {
      console.error(
        "Membership allowlist update failed. Executing compensation cleanup for dealership:",
        createdDoc.dealershipId,
        membershipError
      );

      let deletionConfirmed = false;
      try {
        const deleteResult = await Dealership.deleteOne({
          _id: createdDoc._id,
          dealershipId: createdDoc.dealershipId,
          businessId: cleanBusinessId,
        });
        if (deleteResult && deleteResult.deletedCount === 1) {
          deletionConfirmed = true;
        }
      } catch (cleanupErr: any) {
        console.error("Critical cleanup error during dealership compensation:", cleanupErr);
      }

      if (deletionConfirmed) {
        throw new Error(
          "Failed to update creator membership allowlist. Created dealership was safely deleted as part of compensation cleanup."
        );
      }

      // Cleanup failed or unconfirmed: persist a durable reconciliation record
      const errorMsg =
        membershipError instanceof Error
          ? membershipError.message
          : String(membershipError);
      try {
        await DealershipRecovery.create({
          dealershipId: createdDoc.dealershipId,
          dealershipDocId: createdDoc._id.toString(),
          businessId: cleanBusinessId,
          failureReason:
            "Membership allowlist update failed and initial compensation cleanup did not confirm deletion.",
          cleanupStatus: "PENDING_CLEANUP",
          attemptCount: 1,
          lastAttemptedAt: new Date(),
          errorDetails: errorMsg.slice(0, 500),
        });
      } catch (recoveryPersistErr: any) {
        console.error(
          "Critical: Failed to persist durable recovery record:",
          recoveryPersistErr
        );
      }

      throw new Error(
        "Failed to update creator membership allowlist. Dealership cleanup could not be immediately confirmed and has been queued for reconciliation."
      );
    }

    return {
      ...createdDoc.toObject(),
      _id: createdDoc._id.toString(),
    } as IDealership;
  }

  /**
   * Edit dealership details.
   * - MOTHER_COMPANY_ADMIN: Can update full profile (cannot change businessId or dealershipId).
   * - DEALERSHIP_ADMIN: Can update only contact info for their own dealership.
   * - Enforces immutability of tenancy ownership and code.
   */
  public static async updateDealership(
    auth: AuthContext,
    dealershipId: string,
    input: UpdateDealershipInput
  ): Promise<IDealership> {
    // 1. Authoritative access check (Fail fast)
    requireDealershipAccess(auth, dealershipId);
    if (auth.role !== "DEALERSHIP_ADMIN" && auth.role !== "MOTHER_COMPANY_ADMIN") {
      throw new ForbiddenError("Your role is not authorized to edit dealerships.");
    }

    const businessId = auth.membership.businessId;
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "User membership is missing an authoritative organization/businessId."
      );
    }

    await connectToDatabase();

    // Query scoped to both businessId and dealershipId
    const dealership = await Dealership.findOne({
      businessId: businessId.trim(),
      dealershipId,
    });

    if (!dealership) {
      throw new NotFoundError(
        `Dealership with ID '${dealershipId}' not found in your organization.`
      );
    }

    // 2. Role-specific field authorization
    if (auth.role === "DEALERSHIP_ADMIN") {
      // Dealership Admin may only update operational contact details
      if (input.contactPerson !== undefined) dealership.contactPerson = input.contactPerson.trim();
      if (input.phone !== undefined) dealership.phone = input.phone.trim();
      if (input.email !== undefined) dealership.email = input.email.trim().toLowerCase();
      if (input.address !== undefined) dealership.address = input.address.trim();
      if (input.city !== undefined) dealership.city = input.city.trim();
      if (input.district !== undefined) dealership.district = input.district.trim();
      if (input.region !== undefined) dealership.region = input.region.trim();
    } else if (auth.role === "MOTHER_COMPANY_ADMIN") {
      // Mother Company Admin can update profile fields (never businessId, dealershipId, or code)
      if (input.name !== undefined) dealership.name = input.name.trim();
      if (input.legalName !== undefined) dealership.legalName = input.legalName?.trim();
      if (input.contactPerson !== undefined) dealership.contactPerson = input.contactPerson.trim();
      if (input.phone !== undefined) dealership.phone = input.phone.trim();
      if (input.email !== undefined) dealership.email = input.email.trim().toLowerCase();
      if (input.address !== undefined) dealership.address = input.address.trim();
      if (input.city !== undefined) dealership.city = input.city.trim();
      if (input.district !== undefined) dealership.district = input.district.trim();
      if (input.region !== undefined) dealership.region = input.region.trim();
      if (input.erpDealershipCode !== undefined) dealership.erpDealershipCode = input.erpDealershipCode?.trim();
    }

    dealership.updatedBy = auth.user.id;
    await dealership.save();

    return {
      ...dealership.toObject(),
      _id: dealership._id.toString(),
    } as IDealership;
  }

  /**
   * Safely transition dealership lifecycle status (ACTIVE, INACTIVE, SUSPENDED).
   * - Restricted strictly to MOTHER_COMPANY_ADMIN.
   * - Mandatory non-empty audit reason (minimum 5 characters).
   * - Validates permitted transitions explicitly.
   * - Appends immutable audit entry to metadata.statusHistory.
   */
  public static async changeDealershipStatus(
    auth: AuthContext,
    dealershipId: string,
    input: ChangeDealershipStatusInput
  ): Promise<IDealership> {
    // 1. Role validation (Fail fast): Only Mother Company Admin can change dealership lifecycle states
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);
    requireDealershipAccess(auth, dealershipId);

    // 2. Strict audit reason enforcement (No silent fallbacks)
    if (!input.reason || typeof input.reason !== "string" || input.reason.trim().length < 5) {
      throw new ForbiddenError(
        "A mandatory audit reason of at least 5 characters is required for status transitions."
      );
    }
    const cleanReason = input.reason.trim();

    const businessId = auth.membership.businessId;
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "User membership is missing an authoritative organization/businessId."
      );
    }

    await connectToDatabase();

    // Query scoped to both businessId and dealershipId
    const dealership = await Dealership.findOne({
      businessId: businessId.trim(),
      dealershipId,
    });

    if (!dealership) {
      throw new NotFoundError(
        `Dealership with ID '${dealershipId}' not found in your organization.`
      );
    }

    // 3. State machine validation
    if (dealership.status === input.status) {
      throw new ConflictError(
        `Dealership is already in '${input.status}' status. Transition rejected.`
      );
    }

    // Validate permitted lifecycle transitions explicitly
    const permittedTransitions: Record<DealershipStatus, DealershipStatus[]> = {
      ACTIVE: ["INACTIVE", "SUSPENDED"],
      INACTIVE: ["ACTIVE", "SUSPENDED"],
      SUSPENDED: ["ACTIVE", "INACTIVE"],
    };

    const allowedTargets = permittedTransitions[dealership.status as DealershipStatus] || [];
    if (!allowedTargets.includes(input.status)) {
      throw new ForbiddenError(
        `Invalid status transition from '${dealership.status}' to '${input.status}'.`
      );
    }

    // 4. Audit status transition in metadata
    const previousStatus = dealership.status;
    dealership.status = input.status;
    dealership.updatedBy = auth.user.id;

    if (!dealership.metadata) {
      dealership.metadata = {};
    }
    if (!Array.isArray(dealership.metadata.statusHistory)) {
      dealership.metadata.statusHistory = [];
    }

    dealership.metadata.statusHistory.push({
      from: previousStatus,
      to: input.status,
      changedBy: auth.user.id,
      changedAt: new Date().toISOString(),
      reason: cleanReason,
    });

    dealership.markModified("metadata");
    await dealership.save();

    return {
      ...dealership.toObject(),
      _id: dealership._id.toString(),
    } as IDealership;
  }

  /**
   * Idempotent recovery operation for failed dealership creations.
   * - Recovery is safely retryable.
   * - Never deletes an unrelated dealership by scoping deletion to exact
   *   dealershipDocId, dealershipId, and businessId.
   * - Returns safe responses without exposing raw database internals.
   */
  public static async reconcileDealershipCleanup(
    dealershipId: string,
    businessId?: string
  ): Promise<{
    success: boolean;
    resolved: boolean;
    message: string;
    dealershipId: string;
  }> {
    await connectToDatabase();

    const query: any = { dealershipId };
    if (businessId && businessId.trim()) {
      query.businessId = businessId.trim();
    }

    // Find latest pending or failed recovery record for this dealership
    const recoveryRecord = await DealershipRecovery.findOne(query).sort({
      createdAt: -1,
    });

    if (!recoveryRecord) {
      // If no recovery record exists, verify if the dealership exists
      const existingDealership = await Dealership.findOne(query).lean();
      if (!existingDealership) {
        return {
          success: true,
          resolved: true,
          message: "No orphaned dealership or recovery record found. System is clean.",
          dealershipId,
        };
      }
      return {
        success: false,
        resolved: false,
        message: "Dealership exists without a recovery record. Manual inspection recommended.",
        dealershipId,
      };
    }

    // Idempotent: If already resolved, return without attempting further deletion
    if (recoveryRecord.cleanupStatus === "RESOLVED") {
      return {
        success: true,
        resolved: true,
        message: "Dealership cleanup was already previously resolved.",
        dealershipId,
      };
    }

    // Increment attempt count and update last attempted timestamp
    recoveryRecord.attemptCount = (recoveryRecord.attemptCount || 1) + 1;
    recoveryRecord.lastAttemptedAt = new Date();

    try {
      // Scoped deletion: STRICTLY matches docId, dealershipId, AND businessId
      // This guarantees recovery cannot delete an unrelated dealership.
      await Dealership.deleteOne({
        _id: recoveryRecord.dealershipDocId,
        dealershipId: recoveryRecord.dealershipId,
        businessId: recoveryRecord.businessId,
      });

      // Verify dealership document is deleted
      const stillExists = await Dealership.exists({
        _id: recoveryRecord.dealershipDocId,
      });

      if (!stillExists) {
        recoveryRecord.cleanupStatus = "RESOLVED";
        recoveryRecord.resolvedAt = new Date();
        try {
          await recoveryRecord.save();
        } catch (saveErr) {
          console.error(
            "Non-fatal error: Failed to save recovery record status to RESOLVED:",
            saveErr
          );
        }

        return {
          success: true,
          resolved: true,
          message: "Dealership successfully cleaned up and reconciled.",
          dealershipId,
        };
      } else {
        recoveryRecord.cleanupStatus = "FAILED";
        try {
          await recoveryRecord.save();
        } catch (saveErr) {
          console.error(
            "Non-fatal error: Failed to save recovery record status to FAILED:",
            saveErr
          );
        }

        return {
          success: false,
          resolved: false,
          message: "Dealership document still exists after cleanup attempt.",
          dealershipId,
        };
      }
    } catch (cleanupErr: any) {
      console.error("Error during reconciliation execution:", cleanupErr);
      recoveryRecord.cleanupStatus = "FAILED";
      recoveryRecord.errorDetails =
        cleanupErr instanceof Error
          ? cleanupErr.message.slice(0, 500)
          : String(cleanupErr).slice(0, 500);

      try {
        await recoveryRecord.save();
      } catch (saveErr) {
        console.error(
          "Non-fatal error: Failed to persist recovery failure state:",
          saveErr
        );
      }

      return {
        success: false,
        resolved: false,
        message: "Reconciliation attempt failed. Error recorded for subsequent retry.",
        dealershipId,
      };
    }
  }

  /**
   * List all pending or failed recovery records for an organization (or all if omitted).
   */
  public static async listPendingRecoveries(
    businessId?: string
  ): Promise<IDealershipRecovery[]> {
    await connectToDatabase();
    const query: any = {
      cleanupStatus: { $in: ["PENDING_CLEANUP", "FAILED"] },
    };
    if (businessId && businessId.trim()) {
      query.businessId = businessId.trim();
    }
    const docs = await DealershipRecovery.find(query)
      .sort({ createdAt: -1 })
      .lean();

    return docs.map((doc: any) => ({
      ...doc,
      _id: doc._id.toString(),
    })) as IDealershipRecovery[];
  }
}
