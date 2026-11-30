import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership, DealershipRecovery } from "@/models";
import { ForbiddenError } from "@/lib/auth/errors";
import { IDealershipRecovery } from "@/types/dealership";

/**
 * Sanitizes technical error messages to prevent storing connection strings,
 * credentials, authentication tokens, or sensitive internals in recovery records.
 */
export function sanitizeDiagnosticError(err: unknown): string {
  if (!err) return "";
  let message = err instanceof Error ? err.message : String(err);
  message = message.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, "mongodb://[REDACTED_URI]");
  message = message.replace(/(password|token|secret|key|pwd)=([^\s&]+)/gi, "$1=[REDACTED]");
  message = message.replace(/bearer\s+[a-zA-Z0-9_\-\.]+/gi, "Bearer [REDACTED]");
  return message.slice(0, 500);
}

export class DealershipRecoveryService {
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
    if (!businessId || typeof businessId !== "string" || !businessId.trim()) {
      throw new ForbiddenError(
        "Authoritative businessId is strictly required for dealership reconciliation operations."
      );
    }
    const cleanBusinessId = businessId.trim();

    await connectToDatabase();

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
      await Dealership.deleteOne({
        _id: recoveryRecord.dealershipDocId,
        dealershipId: recoveryRecord.dealershipId,
        businessId: recoveryRecord.businessId,
      });

      const docStillExists = await Dealership.exists({
        _id: recoveryRecord.dealershipDocId,
      });
      const dealershipStillExists = await Dealership.exists({
        dealershipId: recoveryRecord.dealershipId,
        businessId: recoveryRecord.businessId,
      });

      if (!docStillExists && !dealershipStillExists) {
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
