import { connectToDatabase } from "@/lib/db/mongodb";
import { Dealership } from "@/models";
import { AuthContext } from "@/types/auth";
import {
  UpdateDealershipInput,
  ChangeDealershipStatusInput,
  IDealership,
  DealershipStatus,
} from "@/types/dealership";
import {
  requireRole,
  requireDealershipAccess,
} from "@/lib/auth/authorization";
import {
  ForbiddenError,
  NotFoundError,
  ConflictError,
} from "@/lib/auth/errors";

export class DealershipMutationService {
  /**
   * Edit dealership details.
   */
  public static async updateDealership(
    auth: AuthContext,
    dealershipId: string,
    input: UpdateDealershipInput
  ): Promise<IDealership> {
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

    const dealership = await Dealership.findOne({
      businessId: businessId.trim(),
      dealershipId,
    });

    if (!dealership) {
      throw new NotFoundError(
        `Dealership with ID '${dealershipId}' not found in your organization.`
      );
    }

    if (auth.role === "DEALERSHIP_ADMIN") {
      if (input.contactPerson !== undefined) dealership.contactPerson = input.contactPerson.trim();
      if (input.phone !== undefined) dealership.phone = input.phone.trim();
      if (input.email !== undefined) dealership.email = input.email.trim().toLowerCase();
      if (input.address !== undefined) dealership.address = input.address.trim();
      if (input.city !== undefined) dealership.city = input.city.trim();
      if (input.district !== undefined) dealership.district = input.district.trim();
      if (input.region !== undefined) dealership.region = input.region.trim();
    } else if (auth.role === "MOTHER_COMPANY_ADMIN") {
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
   */
  public static async changeDealershipStatus(
    auth: AuthContext,
    dealershipId: string,
    input: ChangeDealershipStatusInput
  ): Promise<IDealership> {
    requireRole(auth, ["MOTHER_COMPANY_ADMIN"]);
    requireDealershipAccess(auth, dealershipId);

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

    const dealership = await Dealership.findOne({
      businessId: businessId.trim(),
      dealershipId,
    });

    if (!dealership) {
      throw new NotFoundError(
        `Dealership with ID '${dealershipId}' not found in your organization.`
      );
    }

    if (dealership.status === input.status) {
      throw new ConflictError(
        `Dealership is already in '${input.status}' status. Transition rejected.`
      );
    }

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
}
