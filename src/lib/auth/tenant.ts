import { AuthContext } from "@/types/auth";
import { ForbiddenError } from "./errors";

export interface TenantScope {
  businessId: string;
  dealershipFilter: string | { $in: string[] };
}

/**
 * Resolves authoritative dealership tenant scope for database queries.
 *
 * STRICT TENANT ISOLATION GUARANTEES:
 * - Reject any missing or invalid business context (no silent fallbacks).
 * - Enforce that queries are bound to the actor's authoritative businessId (organizationId).
 * - Client-provided `dealershipId` or `businessId` is NEVER trusted for DEALERSHIP_ADMIN or SR.
 * - SR is locked to their server-resolved assigned dealership.
 * - DEALERSHIP_ADMIN is locked to their assigned dealership.
 * - MOTHER_COMPANY_ADMIN can only query within their allowedDealershipIds and business scope.
 * - SOFTWARE_SUPER_ADMIN cannot query commercial tenant data without explicit diagnostic permission.
 */
export function resolveTenantScope(
  auth: AuthContext,
  clientRequestedDealershipId?: string
): TenantScope {
  switch (auth.role) {
    case "DEALERSHIP_ADMIN":
    case "SALES_REPRESENTATIVE": {
      const businessId = auth.membership.businessId;
      if (!businessId || typeof businessId !== "string" || businessId.trim().length === 0) {
        throw new ForbiddenError(
          "User membership is missing an authoritative organization/businessId."
        );
      }

      // Completely ignore any client-supplied dealership ID
      const assignedId = auth.membership.dealershipId;
      if (!assignedId || typeof assignedId !== "string" || assignedId.trim().length === 0) {
        throw new ForbiddenError("User is not assigned to an active dealership.");
      }

      return {
        businessId: businessId.trim(),
        dealershipFilter: assignedId.trim(),
      };
    }

    case "MOTHER_COMPANY_ADMIN": {
      const businessId = auth.membership.businessId;
      if (!businessId || typeof businessId !== "string" || businessId.trim().length === 0) {
        throw new ForbiddenError(
          "Mother Company Admin membership is missing an authoritative organization/businessId."
        );
      }

      const allowed = auth.membership.allowedDealershipIds || [];
      if (allowed.length === 0) {
        throw new ForbiddenError(
          "Mother Company Admin has no authorized dealerships assigned."
        );
      }

      // If client requests a specific dealership, ensure it is in the allowlist
      if (clientRequestedDealershipId && clientRequestedDealershipId !== "all") {
        if (!allowed.includes(clientRequestedDealershipId)) {
          throw new ForbiddenError(
            `Unauthorized access to dealership '${clientRequestedDealershipId}'.`
          );
        }
        return {
          businessId: businessId.trim(),
          dealershipFilter: clientRequestedDealershipId.trim(),
        };
      }

      // Otherwise, filter by all allowed dealerships within their organization
      return {
        businessId: businessId.trim(),
        dealershipFilter: { $in: allowed },
      };
    }

    case "SOFTWARE_SUPER_ADMIN": {
      // Deny commercial tenant queries by default
      if (!auth.membership.permissions.includes("commercial:diagnostics:override")) {
        throw new ForbiddenError(
          "Software Super Admin is restricted from accessing commercial tenant data."
        );
      }

      const businessId = auth.membership.businessId;
      if (!businessId) {
        throw new ForbiddenError(
          "Super Admin diagnostics requires an authoritative target business scope."
        );
      }

      if (clientRequestedDealershipId && clientRequestedDealershipId !== "all") {
        return {
          businessId,
          dealershipFilter: clientRequestedDealershipId,
        };
      }
      return {
        businessId,
        dealershipFilter: { $in: [] },
      };
    }

    default:
      throw new ForbiddenError("Unauthorized role for tenant scoping.");
  }
}
