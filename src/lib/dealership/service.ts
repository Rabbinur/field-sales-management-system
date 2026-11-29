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
 * Sanitizes technical error messages to prevent storing connection strings,
 * credentials, authentication tokens, or sensitive internals in recovery records.
 */
export function sanitizeDiagnosticError(err: unknown): string {
  if (!err) return "";
  let message = err instanceof Error ? err.message : String(err);
  // Redact mongodb connection strings
  message = message.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, "mongodb://[REDACTED_URI]");
  // Redact passwords, bearer tokens, and secrets
  message = message.replace(/(password|token|secret|key|pwd)=([^\s&]+)/gi, "$1=[REDACTED]");
  message = message.replace(/bearer\s+[a-zA-Z0-9_\-\.]+/gi, "Bearer [REDACTED]");
  // Truncate to safe length
  return message.slice(0, 500);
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
        { returnDocument: "after" }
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

      // Case A: Cleanup confirmed
      if (deletionConfirmed) {
        throw new Error(
          "Failed to update creator membership allowlist. Created dealership was safely deleted as part of compensation cleanup."
        );
      }

      // Case B / C: Cleanup unconfirmed. Attempt to persist durable recovery record
      let recoveryRecordPersisted = false;
      const sanitizedError = sanitizeDiagnosticError(membershipError);

      try {
        const recoveryDoc = await DealershipRecovery.create({
          dealershipId: createdDoc.dealershipId,
          dealershipDocId: createdDoc._id.toString(),
          businessId: cleanBusinessId,
          failureReason:
            "Membership allowlist update failed and initial compensation cleanup did not confirm deletion.",
          cleanupStatus: "PENDING_CLEANUP",
          attemptCount: 1,
          lastAttemptedAt: new Date(),
          errorDetails: sanitizedError,
        });

        if (recoveryDoc && recoveryDoc._id) {
          recoveryRecordPersisted = true;
        }
      } catch (recoveryPersistErr: any) {
        console.error(
          "[CRITICAL_ALERT] Failed to persist durable dealership recovery record. High-priority orphaned resource alert:",
          {
            dealershipId: createdDoc.dealershipId,
            dealershipDocId: createdDoc._id.toString(),
            businessId: cleanBusinessId,
            error: sanitizeDiagnosticError(recoveryPersistErr),
          }
        );
      }

      // Case B: Cleanup unconfirmed, recovery record confirmed persisted
      if (recoveryRecordPersisted) {
        throw new Error(
          "Failed to update creator membership allowlist. Dealership cleanup could not be immediately confirmed and has been queued for reconciliation."
        );
      }

      // Case C: Cleanup unconfirmed AND recovery persistence also failed
      console.error(
        "[CRITICAL_ALERT] Unrecovered dealership orphan detected. Dealership compensation cleanup and recovery persistence both failed.",
        {
          dealershipId: createdDoc.dealershipId,
          dealershipDocId: createdDoc._id.toString(),
          businessId: cleanBusinessId,
        }
      );
      throw new Error(
        "Failed to update creator membership allowlist. Resource cleanup and reconciliation tracking could not be completed. Please contact system support."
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
   * - Requires authoritative businessId scope from trusted server context.
   * - Uses atomic conditional claim (lease) to prevent concurrent workers from race conditions.
   * - Execution is bounded and retry-safe (capped at 10 attempts).
   * - Scoped deletion strictly matches docId, dealershipId, AND businessId.
   * - Never returns resolved: true unless status persistence is confirmed.
   * - Returns safe responses without exposing raw database internals.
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
    // 1. Mandatory authoritative businessId validation (anti-cross-tenant lookup)
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "Authoritative businessId is strictly required for dealership reconciliation operations."
      );
    }
    const cleanBusinessId = businessId.trim();

    await connectToDatabase();

    // 2. Concurrency Control: Atomic lease claim to prevent concurrent worker races
    // Stale lease timeout: 5 minutes
    const staleLeaseCutoff = new Date(Date.now() - 5 * 60 * 1000);

    const recoveryRecord = await DealershipRecovery.findOneAndUpdate(
      {
        dealershipId,
        businessId: cleanBusinessId,
        $or: [
          { cleanupStatus: { $in: ["PENDING_CLEANUP", "FAILED"] } },
          { cleanupStatus: "IN_PROGRESS", lastAttemptedAt: { $lt: staleLeaseCutoff } },
        ],
      },
      {
        $set: {
          cleanupStatus: "IN_PROGRESS",
          lastAttemptedAt: new Date(),
        },
        $inc: { attemptCount: 1 },
      },
      { returnDocument: "after" }
    );

    // 3. If atomic claim could not be acquired, inspect existing state safely
    if (!recoveryRecord) {
      const existing = await DealershipRecovery.findOne({
        dealershipId,
        businessId: cleanBusinessId,
      }).lean();

      if (existing?.cleanupStatus === "RESOLVED") {
        return {
          success: true,
          resolved: true,
          message: "Dealership cleanup was already previously resolved.",
          dealershipId,
        };
      }

      if (existing?.cleanupStatus === "IN_PROGRESS") {
        return {
          success: false,
          resolved: false,
          message: "Reconciliation is currently in progress by another worker.",
          dealershipId,
        };
      }

      // No recovery record exists in this tenant scope; verify dealership document existence
      const existingDealership = await Dealership.findOne({
        dealershipId,
        businessId: cleanBusinessId,
      }).lean();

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
        message: "Dealership exists without an active recovery record. Manual inspection recommended.",
        dealershipId,
      };
    }

    // 4. Bounded Retry Protection: Cap attempts at 10 to prevent unbounded execution loops
    if (recoveryRecord.attemptCount > 10) {
      await DealershipRecovery.findOneAndUpdate(
        { _id: recoveryRecord._id },
        {
          $set: {
            cleanupStatus: "FAILED",
            failureReason: "Max retry limit (10) exceeded. Manual intervention required.",
          },
        }
      );
      return {
        success: false,
        resolved: false,
        message: "Max retry limit exceeded. Manual intervention required.",
        dealershipId,
      };
    }

    try {
      // 5. Scoped deletion: STRICTLY matches docId, dealershipId, AND businessId
      // This guarantees recovery cannot delete an unrelated dealership.
      await Dealership.deleteOne({
        _id: recoveryRecord.dealershipDocId,
        dealershipId: recoveryRecord.dealershipId,
        businessId: recoveryRecord.businessId,
      });

      // Verify dealership document is confirmed deleted
      const docStillExists = await Dealership.exists({
        _id: recoveryRecord.dealershipDocId,
      });
      const dealershipStillExists = await Dealership.exists({
        dealershipId: recoveryRecord.dealershipId,
        businessId: recoveryRecord.businessId,
      });

      if (!docStillExists && !dealershipStillExists) {
        // 6. Persistence Confirmation: Ensure status is confirmed saved before claiming resolved
        const updatedDoc = await DealershipRecovery.findOneAndUpdate(
          { _id: recoveryRecord._id, cleanupStatus: "IN_PROGRESS" },
          {
            $set: {
              cleanupStatus: "RESOLVED",
              resolvedAt: new Date(),
            },
          },
          { returnDocument: "after" }
        );

        if (!updatedDoc || updatedDoc.cleanupStatus !== "RESOLVED") {
          return {
            success: false,
            resolved: false,
            message: "Dealership document was deleted, but recovery record status update could not be confirmed.",
            dealershipId,
          };
        }

        return {
          success: true,
          resolved: true,
          message: "Dealership successfully cleaned up and reconciled.",
          dealershipId,
        };
      } else {
        await DealershipRecovery.findOneAndUpdate(
          { _id: recoveryRecord._id },
          {
            $set: {
              cleanupStatus: "FAILED",
              errorDetails: "Dealership document still exists after cleanup attempt.",
            },
          }
        );

        return {
          success: false,
          resolved: false,
          message: "Dealership document still exists after cleanup attempt.",
          dealershipId,
        };
      }
    } catch (cleanupErr: any) {
      console.error("Error during reconciliation execution:", cleanupErr);
      const sanitizedErr = sanitizeDiagnosticError(cleanupErr);

      await DealershipRecovery.findOneAndUpdate(
        { _id: recoveryRecord._id },
        {
          $set: {
            cleanupStatus: "FAILED",
            errorDetails: sanitizedErr,
          },
        }
      ).catch((e) => console.error("Failed to persist FAILED recovery status:", e));

      return {
        success: false,
        resolved: false,
        message: "Reconciliation attempt failed. Error recorded for subsequent retry.",
        dealershipId,
      };
    }
  }

  /**
   * List all pending, failed, or in-progress recovery records for an authorized business.
   * Bound strictly to the actor's authoritative businessId scope.
   */
  public static async listPendingRecoveries(
    businessId: string
  ): Promise<IDealershipRecovery[]> {
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "Authoritative businessId is required to list dealership recovery records."
      );
    }
    await connectToDatabase();
    const docs = await DealershipRecovery.find({
      businessId: businessId.trim(),
      cleanupStatus: { $in: ["PENDING_CLEANUP", "FAILED", "IN_PROGRESS"] },
    })
      .sort({ createdAt: -1 })
      .lean();

    return docs.map((doc: any) => ({
      ...doc,
      _id: doc._id.toString(),
    })) as IDealershipRecovery[];
  }
}
