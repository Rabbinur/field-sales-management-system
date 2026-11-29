import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  createDealershipSchema,
  updateDealershipSchema,
  changeDealershipStatusSchema,
  dealershipQuerySchema,
} from "@/types/dealership";
import { DealershipService } from "@/lib/dealership/service";
import { Dealership, Membership, Organization, DealershipRecovery } from "@/models";
import * as authContextModule from "@/lib/auth/context";
import { AuthContext, UserRole } from "@/types/auth";
import { ForbiddenError, NotFoundError, ConflictError } from "@/lib/auth/errors";
import { resolveTenantScope } from "@/lib/auth/tenant";

// Mock MongoDB connection to prevent network timeouts during unit testing
vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

// Import API Route Handlers
import { GET as getDealerships, POST as createDealershipRoute } from "@/app/api/dealerships/route";
import { GET as getDealershipByIdRoute, PUT as updateDealershipRoute } from "@/app/api/dealerships/[id]/route";
import { PATCH as changeStatusRoute } from "@/app/api/dealerships/[id]/status/route";
import { GET as getReconcileRoute, POST as postReconcileRoute } from "@/app/api/dealerships/reconcile/route";

describe("Phase 3: Dealership Schema Validations & Anti-Tampering", () => {
  const validPayload = {
    name: "Sylhet Regional Hub",
    legalName: "Sylhet Distribution Ltd.",
    code: "DLR-SYL-01",
    erpDealershipCode: "ERP-DLR-005",
    contactPerson: "Jamil Chowdhury",
    phone: "+8801712345678",
    email: "sylhet@dealership.field-sales.test",
    address: "Subidbazar Main Road",
    city: "Sylhet",
    district: "Sylhet",
    region: "North-East",
  };

  it("1. Validates valid createDealershipSchema input", () => {
    const parsed = createDealershipSchema.safeParse(validPayload);
    expect(parsed.success).toBe(true);
  });

  it("2. Rejects mass-assignment attempts for businessId, dealershipId, or createdBy", () => {
    const tampered = {
      ...validPayload,
      businessId: "malicious-org-override",
      dealershipId: "dlr-attacker-id",
      createdBy: "attacker-user-id",
    };

    const parsed = createDealershipSchema.safeParse(tampered);
    expect(parsed.success).toBe(false);
  });

  it("3. Rejects lowercase or invalid characters in dealership code", () => {
    const invalidCode = {
      ...validPayload,
      code: "dlr-syl-01!", // lowercase and exclamation mark
    };

    const parsed = createDealershipSchema.safeParse(invalidCode);
    expect(parsed.success).toBe(false);
  });

  it("4. Rejects empty update payload in updateDealershipSchema", () => {
    const parsed = updateDealershipSchema.safeParse({});
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.errors[0].message).toMatch(/Update payload cannot be empty/i);
    }
  });

  it("5. Rejects mass-assignment in updateDealershipSchema", () => {
    const tampered = {
      phone: "+8801799999999",
      businessId: "tampered-business",
      dealershipId: "tampered-id",
    };

    const parsed = updateDealershipSchema.safeParse(tampered);
    expect(parsed.success).toBe(false);
  });

  it("6. Rejects missing, empty, or whitespace-only reason in changeDealershipStatusSchema", () => {
    const missingReason = { status: "SUSPENDED" };
    expect(changeDealershipStatusSchema.safeParse(missingReason).success).toBe(false);

    const whitespaceReason = { status: "SUSPENDED", reason: "    " };
    expect(changeDealershipStatusSchema.safeParse(whitespaceReason).success).toBe(false);

    const tooShortReason = { status: "SUSPENDED", reason: "bad" }; // < 5 chars
    expect(changeDealershipStatusSchema.safeParse(tooShortReason).success).toBe(false);

    const validReason = { status: "SUSPENDED", reason: "Annual compliance audit hold" };
    expect(changeDealershipStatusSchema.safeParse(validReason).success).toBe(true);
  });

  it("7. Strictly validates query parameters (rejects invalid status and out-of-bound limits)", () => {
    // Valid query
    const validQ = dealershipQuerySchema.safeParse({
      status: "ACTIVE",
      page: "2",
      limit: "25",
    });
    expect(validQ.success).toBe(true);
    if (validQ.success) {
      expect(validQ.data.page).toBe(2);
      expect(validQ.data.limit).toBe(25);
    }

    // Invalid status
    const invalidStatus = dealershipQuerySchema.safeParse({ status: "DELETED" });
    expect(invalidStatus.success).toBe(false);

    // Limit out of bounds (> 50)
    const outOfBounds = dealershipQuerySchema.safeParse({ limit: 100 });
    expect(outOfBounds.success).toBe(false);

    // Negative page
    const negPage = dealershipQuerySchema.safeParse({ page: -1 });
    expect(negPage.success).toBe(false);
  });
});

describe("Phase 3: Multi-Tenant Scoping (resolveTenantScope)", () => {
  const createAuth = (
    role: UserRole,
    dealershipId?: string,
    allowedDealershipIds?: string[],
    businessId?: string
  ): AuthContext => ({
    user: {
      id: `usr-${role.toLowerCase()}`,
      name: `User ${role}`,
      email: `${role.toLowerCase()}@field-sales.test`,
      status: "ACTIVE",
    },
    role,
    membership: {
      id: `mem-${role.toLowerCase()}`,
      role,
      businessId,
      dealershipId,
      allowedDealershipIds,
      permissions: [],
    },
    sessionId: `sess-${role.toLowerCase()}`,
  });

  it("1. Rejects missing businessId for all commercial roles (No silent fallback)", () => {
    const dealerNoBiz = createAuth("DEALERSHIP_ADMIN", "dlr-1", undefined, undefined);
    expect(() => resolveTenantScope(dealerNoBiz)).toThrow(ForbiddenError);

    const motherNoBiz = createAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"], undefined);
    expect(() => resolveTenantScope(motherNoBiz)).toThrow(ForbiddenError);

    const srNoBiz = createAuth("SALES_REPRESENTATIVE", "dlr-1", undefined, "");
    expect(() => resolveTenantScope(srNoBiz)).toThrow(ForbiddenError);
  });

  it("2. Returns authoritative businessId and dealershipFilter for Mother Company Admin", () => {
    const motherAdmin = createAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1", "dlr-2"], "org-apex");
    const scope = resolveTenantScope(motherAdmin);

    expect(scope.businessId).toBe("org-apex");
    expect(scope.dealershipFilter).toEqual({ $in: ["dlr-1", "dlr-2"] });
  });

  it("3. Mother Admin requesting specific authorized dealership resolves successfully", () => {
    const motherAdmin = createAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1", "dlr-2"], "org-apex");
    const scope = resolveTenantScope(motherAdmin, "dlr-1");

    expect(scope.businessId).toBe("org-apex");
    expect(scope.dealershipFilter).toBe("dlr-1");
  });

  it("4. Mother Admin requesting unauthorized dealership is rejected (403 Forbidden)", () => {
    const motherAdmin = createAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1", "dlr-2"], "org-apex");
    expect(() => resolveTenantScope(motherAdmin, "dlr-foreign")).toThrow(ForbiddenError);
  });

  it("5. Dealership Admin and SR are strictly locked to their assigned dealership", () => {
    const dealerAdmin = createAuth("DEALERSHIP_ADMIN", "dlr-1", undefined, "org-apex");
    const scope1 = resolveTenantScope(dealerAdmin, "dlr-attempted-bypass");
    expect(scope1.businessId).toBe("org-apex");
    expect(scope1.dealershipFilter).toBe("dlr-1");

    const sr = createAuth("SALES_REPRESENTATIVE", "dlr-2", undefined, "org-apex");
    const scope2 = resolveTenantScope(sr, "dlr-malicious");
    expect(scope2.dealershipFilter).toBe("dlr-2");
  });

  it("6. Software Super Admin is blocked from commercial tenant querying by default", () => {
    const superAdmin = createAuth("SOFTWARE_SUPER_ADMIN", undefined, undefined, "org-apex");
    expect(() => resolveTenantScope(superAdmin)).toThrow(ForbiddenError);
  });
});

describe("Phase 3: DealershipService Domain & Tenant Boundaries", () => {
  const createMockAuth = (
    role: UserRole,
    dealershipId?: string,
    allowedDealershipIds?: string[],
    businessId: string = "org-mother-test"
  ): AuthContext => ({
    user: {
      id: `usr-${role.toLowerCase()}`,
      name: `User ${role}`,
      email: `${role.toLowerCase()}@field-sales.test`,
      status: "ACTIVE",
    },
    role,
    membership: {
      id: `mem-${role.toLowerCase()}`,
      role,
      businessId,
      dealershipId,
      allowedDealershipIds,
      permissions: [],
    },
    sessionId: `sess-${role.toLowerCase()}`,
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("1. Blocks SOFTWARE_SUPER_ADMIN from listing commercial dealerships (403 Forbidden)", async () => {
    const superAdmin = createMockAuth("SOFTWARE_SUPER_ADMIN");
    await expect(DealershipService.listDealerships(superAdmin)).rejects.toThrow(ForbiddenError);
  });

  it("2. Rejects Dealership Admin from creating a new dealership (403 Forbidden)", async () => {
    const dealerAdmin = createMockAuth("DEALERSHIP_ADMIN", "dlr-1");
    await expect(
      DealershipService.createDealership(dealerAdmin, {
        name: "Test Hub",
        code: "DLR-TEST-01",
        contactPerson: "Admin",
        phone: "+8801700000000",
        email: "test@hub.com",
        address: "Address",
        city: "City",
        district: "District",
        region: "Region",
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("3. Organization Integrity: Rejects dealership creation if Organization does not exist", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null),
    } as any);

    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Orphan Hub",
        code: "DLR-ORPHAN-01",
        contactPerson: "Admin",
        phone: "+8801700000000",
        email: "orphan@hub.com",
        address: "Address",
        city: "City",
        district: "District",
        region: "Region",
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("4. Organization Integrity: Rejects dealership creation if Organization is INACTIVE", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "INACTIVE" }),
    } as any);

    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Inactive Org Hub",
        code: "DLR-INACTIVE-01",
        contactPerson: "Admin",
        phone: "+8801700000000",
        email: "inactive@hub.com",
        address: "Address",
        city: "City",
        district: "District",
        region: "Region",
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("5. Throws ConflictError (409) if dealership code already exists in organization", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "ACTIVE" }),
    } as any);

    vi.spyOn(Dealership, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ _id: "existing-id", code: "DLR-DHK-01" }),
    } as any);

    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Duplicate Dhaka Hub",
        code: "DLR-DHK-01",
        contactPerson: "Admin",
        phone: "+8801700000000",
        email: "test@hub.com",
        address: "Address",
        city: "Dhaka",
        district: "Dhaka",
        region: "Central",
      })
    ).rejects.toThrow(ConflictError);
  });

  it("6a. Membership Allowlist Safety: Executes compensation cleanup with confirmed deletion", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "ACTIVE" }),
    } as any);
    vi.spyOn(Dealership, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null),
    } as any);

    const mockCreatedDoc = {
      _id: "created-dealership-id",
      dealershipId: "dlr-rollback-test-abc",
      toObject: vi.fn().mockReturnValue({ dealershipId: "dlr-rollback-test-abc" }),
    };
    vi.spyOn(Dealership, "create").mockResolvedValueOnce(mockCreatedDoc as any);

    // Simulate failure during membership allowlist update
    vi.spyOn(Membership, "findOneAndUpdate").mockRejectedValueOnce(
      new Error("Simulated Database Network Failure during membership allowlist update")
    );
    const deleteSpy = vi.spyOn(Dealership, "deleteOne").mockResolvedValueOnce({ deletedCount: 1 } as any);
    const recoveryCreateSpy = vi.spyOn(DealershipRecovery, "create");

    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Rollback Hub",
        code: "DLR-ROLL-01",
        contactPerson: "Shafiq",
        phone: "+8801711223344",
        email: "rollback@test.com",
        address: "Road 1",
        city: "Dhaka",
        district: "Dhaka",
        region: "Central",
      })
    ).rejects.toThrow(/safely deleted as part of compensation cleanup/i);

    // Verify compensation was triggered strictly with tenant boundary scope
    expect(deleteSpy).toHaveBeenCalledWith({
      _id: "created-dealership-id",
      dealershipId: "dlr-rollback-test-abc",
      businessId: "org-mother-test",
    });
    // No recovery record needed when deletion is confirmed
    expect(recoveryCreateSpy).not.toHaveBeenCalled();
  });

  it("6b. Membership Allowlist Safety: Cleanup failure persists durable recovery record and never claims rollback succeeded", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "ACTIVE" }),
    } as any);
    vi.spyOn(Dealership, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null),
    } as any);

    const mockCreatedDoc = {
      _id: "created-dealership-id",
      dealershipId: "dlr-unconfirmed-test-xyz",
      toObject: vi.fn().mockReturnValue({ dealershipId: "dlr-unconfirmed-test-xyz" }),
    };
    vi.spyOn(Dealership, "create").mockResolvedValueOnce(mockCreatedDoc as any);

    // Simulate membership update failure
    vi.spyOn(Membership, "findOneAndUpdate").mockRejectedValueOnce(
      new Error("Simulated Network Timeout")
    );
    // Simulate cleanup failure (e.g. deleteOne returns deletedCount: 0)
    vi.spyOn(Dealership, "deleteOne").mockResolvedValueOnce({ deletedCount: 0 } as any);
    const recoveryCreateSpy = vi.spyOn(DealershipRecovery, "create").mockResolvedValueOnce({ _id: "rec-id-xyz" } as any);

    // Must NOT claim rollback succeeded
    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Unconfirmed Cleanup Hub",
        code: "DLR-UNCONF-01",
        contactPerson: "Shafiq",
        phone: "+8801711223344",
        email: "unconf@test.com",
        address: "Road 1",
        city: "Dhaka",
        district: "Dhaka",
        region: "Central",
      })
    ).rejects.toThrow(/cleanup could not be immediately confirmed and has been queued for reconciliation/i);

    // Verify durable recovery record was persisted with required metadata
    expect(recoveryCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        dealershipId: "dlr-unconfirmed-test-xyz",
        dealershipDocId: "created-dealership-id",
        businessId: "org-mother-test",
        cleanupStatus: "PENDING_CLEANUP",
        attemptCount: 1,
      })
    );
  });

  it("6c. Durable Recovery Record Creation: Records all mandatory audit & diagnostic fields", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "ACTIVE" }),
    } as any);
    vi.spyOn(Dealership, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null),
    } as any);

    const mockCreatedDoc = {
      _id: "doc-id-999",
      dealershipId: "dlr-audit-test",
      toObject: vi.fn().mockReturnValue({ dealershipId: "dlr-audit-test" }),
    };
    vi.spyOn(Dealership, "create").mockResolvedValueOnce(mockCreatedDoc as any);

    vi.spyOn(Membership, "findOneAndUpdate").mockRejectedValueOnce(
      new Error("Specific database connection lost")
    );
    // Delete throws exception
    vi.spyOn(Dealership, "deleteOne").mockRejectedValueOnce(new Error("Disk IO Error"));
    const recoveryCreateSpy = vi.spyOn(DealershipRecovery, "create").mockResolvedValueOnce({ _id: "rec-id-audit" } as any);

    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Diagnostic Audit Hub",
        code: "DLR-DIAG-01",
        contactPerson: "Faruk",
        phone: "+8801700000000",
        email: "diag@test.com",
        address: "Road 2",
        city: "Dhaka",
        district: "Dhaka",
        region: "Central",
      })
    ).rejects.toThrow(/queued for reconciliation/i);

    expect(recoveryCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        dealershipId: "dlr-audit-test",
        dealershipDocId: "doc-id-999",
        businessId: "org-mother-test",
        cleanupStatus: "PENDING_CLEANUP",
        attemptCount: 1,
        failureReason: expect.stringContaining("Membership allowlist update failed"),
        errorDetails: expect.stringContaining("Specific database connection lost"),
        lastAttemptedAt: expect.any(Date),
      })
    );
  });

  it("6c. Case C: Cleanup unconfirmed and recovery record persistence also fails", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "ACTIVE" }),
    } as any);
    vi.spyOn(Dealership, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null),
    } as any);

    const mockCreatedDoc = {
      _id: "doc-id-fail-both",
      dealershipId: "dlr-crit-fail",
      toObject: vi.fn().mockReturnValue({ dealershipId: "dlr-crit-fail" }),
    };
    vi.spyOn(Dealership, "create").mockResolvedValueOnce(mockCreatedDoc as any);

    vi.spyOn(Membership, "findOneAndUpdate").mockRejectedValueOnce(
      new Error("Membership DB down")
    );
    // Cleanup deleteOne fails
    vi.spyOn(Dealership, "deleteOne").mockResolvedValueOnce({ deletedCount: 0 } as any);
    // Recovery record creation ALSO fails
    vi.spyOn(DealershipRecovery, "create").mockRejectedValueOnce(new Error("Recovery collection write error"));

    // Must NOT claim cleanup succeeded and must NOT claim recovery was queued
    await expect(
      DealershipService.createDealership(motherAdmin, {
        name: "Critical Failure Hub",
        code: "DLR-CRIT-01",
        contactPerson: "Faruk",
        phone: "+8801700000000",
        email: "crit@test.com",
        address: "Road 2",
        city: "Dhaka",
        district: "Dhaka",
        region: "Central",
      })
    ).rejects.toThrow(/reconciliation tracking could not be completed/i);
  });

  it("6d. Reconciliation requires authoritative businessId and rejects missing scope", async () => {
    await expect(
      DealershipService.reconcileDealershipCleanup("dlr-test-1", "")
    ).rejects.toThrow(ForbiddenError);

    await expect(
      DealershipService.listPendingRecoveries("")
    ).rejects.toThrow(ForbiddenError);
  });

  it("6e. Recovery Retry: Idempotent reconciliation succeeds with atomic lease and marks recovery record RESOLVED", async () => {
    const mockClaimedDoc = {
      _id: "rec-claimed-id",
      dealershipId: "dlr-retry-test",
      dealershipDocId: "doc-id-retry",
      businessId: "org-mother-test",
      cleanupStatus: "IN_PROGRESS",
      attemptCount: 2,
    };

    // Atomic lease acquisition
    vi.spyOn(DealershipRecovery, "findOneAndUpdate")
      .mockResolvedValueOnce(mockClaimedDoc as any) // Step 2: Atomic lease claim
      .mockResolvedValueOnce({ ...mockClaimedDoc, cleanupStatus: "RESOLVED" } as any); // Step 6: Confirmation

    const deleteSpy = vi.spyOn(Dealership, "deleteOne").mockResolvedValueOnce({ deletedCount: 1 } as any);
    vi.spyOn(Dealership, "exists").mockResolvedValue(null as any);

    const result = await DealershipService.reconcileDealershipCleanup("dlr-retry-test", "org-mother-test");

    expect(result.success).toBe(true);
    expect(result.resolved).toBe(true);
    expect(result.dealershipId).toBe("dlr-retry-test");
    // Verify scoped deletion strictly prevented deleting unrelated records
    expect(deleteSpy).toHaveBeenCalledWith({
      _id: "doc-id-retry",
      dealershipId: "dlr-retry-test",
      businessId: "org-mother-test",
    });
  });

  it("6f. Concurrency Control: Prevents concurrent worker from processing a record already in progress", async () => {
    // Atomic lease acquisition fails (already claimed by another worker)
    vi.spyOn(DealershipRecovery, "findOneAndUpdate").mockResolvedValueOnce(null as any);
    vi.spyOn(DealershipRecovery, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({
        dealershipId: "dlr-concurrent-test",
        businessId: "org-mother-test",
        cleanupStatus: "IN_PROGRESS",
      }),
    } as any);

    const deleteSpy = vi.spyOn(Dealership, "deleteOne");

    const result = await DealershipService.reconcileDealershipCleanup("dlr-concurrent-test", "org-mother-test");

    expect(result.success).toBe(false);
    expect(result.resolved).toBe(false);
    expect(result.message).toContain("currently in progress by another worker");
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("6g. Repeated Recovery Execution: Idempotent when called on already resolved cleanup", async () => {
    // Atomic lease acquisition returns null because status is RESOLVED
    vi.spyOn(DealershipRecovery, "findOneAndUpdate").mockResolvedValueOnce(null as any);
    vi.spyOn(DealershipRecovery, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({
        dealershipId: "dlr-already-resolved",
        businessId: "org-mother-test",
        cleanupStatus: "RESOLVED",
      }),
    } as any);

    const deleteSpy = vi.spyOn(Dealership, "deleteOne");

    const result = await DealershipService.reconcileDealershipCleanup("dlr-already-resolved", "org-mother-test");

    expect(result.success).toBe(true);
    expect(result.resolved).toBe(true);
    expect(result.message).toContain("already previously resolved");
    // Dealership deleteOne must NOT be invoked again
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("6h. Recovery Record Update Failure: Returns resolved false if status save cannot be confirmed", async () => {
    const mockClaimedDoc = {
      _id: "507f1f77bcf86cd799439011",
      dealershipId: "dlr-save-err-test",
      dealershipDocId: "doc-id-save-err",
      businessId: "org-mother-test",
      cleanupStatus: "IN_PROGRESS",
      attemptCount: 1,
    };

    // Atomic claim succeeds, but confirmation update returns null (unconfirmed persistence)
    vi.spyOn(DealershipRecovery, "findOneAndUpdate")
      .mockResolvedValueOnce(mockClaimedDoc as any)
      .mockResolvedValueOnce(null as any);

    vi.spyOn(Dealership, "deleteOne").mockResolvedValueOnce({ deletedCount: 1 } as any);
    vi.spyOn(Dealership, "exists").mockResolvedValue(null as any);

    const result = await DealershipService.reconcileDealershipCleanup("dlr-save-err-test", "org-mother-test");
    // Must NOT return resolved: true unless persisted status is confirmed
    expect(result.success).toBe(false);
    expect(result.resolved).toBe(false);
    expect(result.message).toContain("recovery record status update could not be confirmed");
  });

  it("6i. Reconcile Administrative API: Role authorization & tenant scoping enforced", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    const dealerAdmin = createMockAuth("DEALERSHIP_ADMIN", "dlr-1");
    const superAdmin = createMockAuth("SOFTWARE_SUPER_ADMIN");

    // 1. Mother Admin can list pending recoveries
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdmin);
    vi.spyOn(DealershipRecovery, "find").mockReturnValueOnce({
      sort: vi.fn().mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "rec-1",
            dealershipId: "dlr-pending-1",
            cleanupStatus: "PENDING_CLEANUP",
            attemptCount: 1,
            failureReason: "Test failure",
            lastAttemptedAt: new Date(),
            createdAt: new Date(),
          },
        ]),
      }),
    } as any);

    const getRes = await getReconcileRoute();
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.success).toBe(true);
    expect(getData.count).toBe(1);

    // 2. Dealership Admin is rejected with 403 Forbidden
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(dealerAdmin);
    const forbiddenRes = await getReconcileRoute();
    expect(forbiddenRes.status).toBe(403);

    // 3. Super Admin is rejected with 403 Forbidden
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(superAdmin);
    const superAdminRes = await getReconcileRoute();
    expect(superAdminRes.status).toBe(403);

    // 4. Mother Admin can execute POST /api/dealerships/reconcile
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdmin);
    vi.spyOn(DealershipService, "reconcileDealershipCleanup").mockResolvedValueOnce({
      success: true,
      resolved: true,
      message: "Dealership successfully cleaned up and reconciled.",
      dealershipId: "dlr-reconcile-target",
    });

    const postReq = new NextRequest("http://localhost:3000/api/dealerships/reconcile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({ dealershipId: "dlr-reconcile-target" }),
    });

    const postRes = await postReconcileRoute(postReq);
    expect(postRes.status).toBe(200);
    const postData = await postRes.json();
    expect(postData.success).toBe(true);
    expect(postData.data.resolved).toBe(true);
  });

  it("7. Cross-Dealership Boundary: Dealership Admin cannot view another dealership (403 Forbidden)", async () => {
    const dealerAdmin1 = createMockAuth("DEALERSHIP_ADMIN", "dlr-1");
    await expect(DealershipService.getDealershipById(dealerAdmin1, "dlr-2")).rejects.toThrow(ForbiddenError);
  });

  it("8. Cross-Dealership Boundary: Dealership Admin cannot edit another dealership (403 Forbidden)", async () => {
    const dealerAdmin1 = createMockAuth("DEALERSHIP_ADMIN", "dlr-1");
    await expect(
      DealershipService.updateDealership(dealerAdmin1, "dlr-2", { phone: "+8801799999999" })
    ).rejects.toThrow(ForbiddenError);
  });

  it("9. Cross-Dealership Boundary: Dealership Admin cannot change dealership status (403 Forbidden)", async () => {
    const dealerAdmin1 = createMockAuth("DEALERSHIP_ADMIN", "dlr-1");
    await expect(
      DealershipService.changeDealershipStatus(dealerAdmin1, "dlr-1", {
        status: "SUSPENDED",
        reason: "Unauthorized attempt",
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("10. Cross-Organization Boundary: Dealership in Org B is not accessible by User in Org A (404 Not Found)", async () => {
    const motherAdminOrgA = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-shared-id"], "org-alpha");

    // Dealership exists in MongoDB but under org-beta
    vi.spyOn(Dealership, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null), // findOne({ businessId: "org-alpha", dealershipId: "dlr-shared-id" }) returns null
    } as any);

    await expect(
      DealershipService.getDealershipById(motherAdminOrgA, "dlr-shared-id")
    ).rejects.toThrow(NotFoundError);
  });

  it("11. Status Transition: Rejects transition to same status (ConflictError)", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Dealership, "findOne").mockResolvedValueOnce({
      status: "ACTIVE",
    } as any);

    await expect(
      DealershipService.changeDealershipStatus(motherAdmin, "dlr-1", {
        status: "ACTIVE",
        reason: "Valid reason for audit check",
      })
    ).rejects.toThrow(ConflictError);
  });

  it("12. Status Transition: Rejects invalid reason length (< 5 chars)", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    await expect(
      DealershipService.changeDealershipStatus(motherAdmin, "dlr-1", {
        status: "INACTIVE",
        reason: "abc", // too short
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("13. Concurrency Safety: Multiple concurrent dealership creations generate distinct collision-safe IDs", async () => {
    const motherAdmin = createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"]);
    vi.spyOn(Organization, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({ organizationId: "org-mother-test", status: "ACTIVE" }),
    } as any);
    vi.spyOn(Dealership, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    } as any);

    const generatedIds: string[] = [];
    vi.spyOn(Dealership, "create").mockImplementation(async (doc: any) => {
      generatedIds.push(doc.dealershipId);
      return {
        ...doc,
        _id: `id-${doc.dealershipId}`,
        toObject: () => ({ ...doc, _id: `id-${doc.dealershipId}` }),
      } as any;
    });
    vi.spyOn(Membership, "findOneAndUpdate").mockResolvedValue({} as any);

    // Fire 5 simultaneous creation requests
    const createPromises = Array.from({ length: 5 }, (_, i) =>
      DealershipService.createDealership(motherAdmin, {
        name: `Concurrent Hub ${i}`,
        code: `DLR-CONC-${i}`,
        contactPerson: "Tester",
        phone: "+8801700000000",
        email: `tester${i}@hub.com`,
        address: "Address",
        city: "City",
        district: "District",
        region: "Region",
      })
    );

    const results = await Promise.all(createPromises);
    expect(results).toHaveLength(5);

    // Verify all generated dealership IDs are unique
    const uniqueIds = new Set(generatedIds);
    expect(uniqueIds.size).toBe(5);
  });
});

describe("Phase 3: Dealership API Route Handlers Integration", () => {
  const createMockAuth = (
    role: UserRole,
    dealershipId?: string,
    allowedDealershipIds?: string[],
    businessId: string = "org-mother-test"
  ): AuthContext => ({
    user: {
      id: `usr-${role.toLowerCase()}`,
      name: `User ${role}`,
      email: `${role.toLowerCase()}@field-sales.test`,
      status: "ACTIVE",
    },
    role,
    membership: {
      id: `mem-${role.toLowerCase()}`,
      role,
      businessId,
      dealershipId,
      allowedDealershipIds,
      permissions: [],
    },
    sessionId: `sess-${role.toLowerCase()}`,
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("1. GET /api/dealerships rejects unauthenticated request with 401", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/api/dealerships");
    const res = await getDealerships(req);

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("2. GET /api/dealerships strictly rejects invalid status query parameter with 400 Bad Request", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"])
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships?status=INVALID_STATUS");
    const res = await getDealerships(req);

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("3. GET /api/dealerships rejects out-of-bounds pagination with 400 Bad Request", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"])
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships?limit=1000");
    const res = await getDealerships(req);

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("4. POST /api/dealerships blocks cross-site request (CSRF check)", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("MOTHER_COMPANY_ADMIN")
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships", {
      method: "POST",
      headers: {
        origin: "http://malicious-site.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    });

    const res = await createDealershipRoute(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toMatch(/Cross-site request blocked/i);
  });

  it("5. POST /api/dealerships rejects malformed JSON with 400 Bad Request", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"])
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: "INVALID_JSON_RAW_STRING",
    });

    const res = await createDealershipRoute(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("MALFORMED_JSON");
  });

  it("6. POST /api/dealerships rejects mass-assignment attempts with 400 Bad Request", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"])
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Valid Name",
        code: "DLR-VALID-01",
        contactPerson: "Shafiq",
        phone: "+8801700000000",
        email: "valid@hub.com",
        address: "Address",
        city: "City",
        district: "District",
        region: "Region",
        businessId: "attacker-tenant", // Mass-assignment attack!
      }),
    });

    const res = await createDealershipRoute(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("7. POST /api/dealerships rejects DEALERSHIP_ADMIN with 403 Forbidden", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("DEALERSHIP_ADMIN", "dlr-1")
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Illegal Hub",
        code: "DLR-ILLEGAL-01",
        contactPerson: "Dealer",
        phone: "+8801700000000",
        email: "illegal@hub.com",
        address: "Address",
        city: "City",
        district: "District",
        region: "Region",
      }),
    });

    const res = await createDealershipRoute(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("8. PUT /api/dealerships/[id] rejects empty update payload with 400 Bad Request", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("DEALERSHIP_ADMIN", "dlr-1")
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships/dlr-1", {
      method: "PUT",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    });

    const res = await updateDealershipRoute(req, {
      params: Promise.resolve({ id: "dlr-1" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("9. GET /api/dealerships/[id] rejects cross-dealership access with 403 Forbidden", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("DEALERSHIP_ADMIN", "dlr-1")
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships/dlr-2");
    const res = await getDealershipByIdRoute(req, {
      params: Promise.resolve({ id: "dlr-2" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("10. PATCH /api/dealerships/[id]/status rejects missing or short audit reason with 400 Bad Request", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("MOTHER_COMPANY_ADMIN", undefined, ["dlr-1"])
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships/dlr-1/status", {
      method: "PATCH",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        status: "INACTIVE",
        reason: "bad", // < 5 chars
      }),
    });

    const res = await changeStatusRoute(req, {
      params: Promise.resolve({ id: "dlr-1" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("11. PATCH /api/dealerships/[id]/status rejects DEALERSHIP_ADMIN with 403 Forbidden", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(
      createMockAuth("DEALERSHIP_ADMIN", "dlr-1")
    );

    const req = new NextRequest("http://localhost:3000/api/dealerships/dlr-1/status", {
      method: "PATCH",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        status: "SUSPENDED",
        reason: "Valid reason from dealer admin",
      }),
    });

    const res = await changeStatusRoute(req, {
      params: Promise.resolve({ id: "dlr-1" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});
