import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership, Membership, Organization, DealershipRecovery } from "@/models";
import { AuthContext } from "@/types/auth";
import { CreateDealershipInput, IDealership } from "@/types/dealership";
import { requireRole } from "@/lib/auth/authorization";
import { ForbiddenError, NotFoundError, ConflictError } from "@/lib/auth/errors";
import { sanitizeDiagnosticError } from "./recovery-service";

export class DealershipCreationService {
  /**
   * Create a new dealership with compensation rollback on allowlist failure.
   */
  public static async createDealership(
    auth: AuthContext,
    input: CreateDealershipInput
  ): Promise<IDealership> {
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);

    const businessId = auth.membership.businessId;
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "Mother Company Admin membership is missing an authoritative organization/businessId."
      );
    }
    const cleanBusinessId = businessId.trim();

    await connectToDatabase();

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
        break;
      } catch (err: any) {
        if (err.code === 11000 && attempt < maxRetries) {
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

    try {
      const updateResult = await Membership.findOneAndUpdate(
        {
          _id: auth.membership.id,
          businessId: cleanBusinessId,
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

      if (deletionConfirmed) {
        throw new Error(
          "Failed to update creator membership allowlist. Created dealership was safely deleted as part of compensation cleanup."
        );
      }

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

      if (recoveryRecordPersisted) {
        throw new Error(
          "Failed to update creator membership allowlist. Dealership cleanup could not be immediately confirmed and has been queued for reconciliation."
        );
      }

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
}
