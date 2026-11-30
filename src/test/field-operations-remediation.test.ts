import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

import { FieldOperationsService } from "@/lib/field-operations/service";
import { Outlet, Beat, Route, Membership } from "@/models";
import { AuthContext } from "@/types/auth";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/auth/errors";

const motherAdminAuth: AuthContext = {
  user: { id: "usr-mother-01", name: "Mother Admin", email: "mother@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-mother-01",
    businessId: "mother-company-corp",
    dealershipId: undefined,
    allowedDealershipIds: ["dlr-1", "dlr-2"],
    permissions: ["dealerships:create", "outlets:manage"],
    role: "MOTHER_COMPANY_ADMIN",
  },
  role: "MOTHER_COMPANY_ADMIN",
  sessionId: "sess-tok-mother",
};

const srAuth: AuthContext = {
  user: { id: "usr-sr-01", name: "Tanvir SR", email: "sr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-01",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["visits:log", "outlets:view"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-tok-sr",
};

const superAdminAuth: AuthContext = {
  user: { id: "usr-super-01", name: "Super Admin", email: "super@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-super-01",
    businessId: "mother-company-corp",
    permissions: ["software:manage"],
    role: "SOFTWARE_SUPER_ADMIN",
  },
  role: "SOFTWARE_SUPER_ADMIN",
  sessionId: "sess-tok-super",
};

describe("Phase 4 Remediation: SR Access & Filter Bypass Protection", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("combines search with SR assignment using $and, preventing search filter bypass", async () => {
    let capturedFilter: any = null;
    vi.spyOn(Outlet, "find").mockImplementation((filter: any) => {
      capturedFilter = filter;
      return {
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      } as any;
    });
    vi.spyOn(Outlet, "countDocuments").mockResolvedValue(0 as any);

    await FieldOperationsService.listOutlets(srAuth, {
      search: "Al-Madina",
      page: 1,
      limit: 20,
    });

    expect(capturedFilter).toBeDefined();
    expect(capturedFilter.$and).toBeDefined();
    expect(Array.isArray(capturedFilter.$and)).toBe(true);

    // Verify assignedSrId is enforced and search did not overwrite it
    const assignedSrClause = capturedFilter.$and.find((c: any) => c.assignedSrId === "usr-sr-01");
    expect(assignedSrClause).toBeDefined();

    // Verify search is inside $and
    const searchClause = capturedFilter.$and.find((c: any) => Array.isArray(c.$or));
    expect(searchClause).toBeDefined();
    expect(searchClause.$or.some((item: any) => item.name !== undefined)).toBe(true);
  });

  it("prevents SR from accessing unassigned outlets via direct getOutletById", async () => {
    vi.spyOn(Outlet, "findOne").mockImplementation((query: any) => {
      // Query should include assignedSrId: "usr-sr-01"
      if (query.assignedSrId === "usr-sr-01") {
        return { lean: vi.fn().mockResolvedValue(null) } as any;
      }
      return { lean: vi.fn().mockResolvedValue({ outletId: "out-unassigned", assignedSrId: "other-sr" }) } as any;
    });

    await expect(FieldOperationsService.getOutletById(srAuth, "out-unassigned")).rejects.toThrow(NotFoundError);
  });

  it("prevents SR from bypassing beat assignment via search in listBeats", async () => {
    let capturedFilter: any = null;
    vi.spyOn(Beat, "find").mockImplementation((filter: any) => {
      capturedFilter = filter;
      return {
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      } as any;
    });
    vi.spyOn(Beat, "countDocuments").mockResolvedValue(0 as any);

    await FieldOperationsService.listBeats(srAuth, { search: "Dhanmondi", page: 1, limit: 20 });

    expect(capturedFilter.$and).toBeDefined();
    const srClause = capturedFilter.$and.find((c: any) => c.assignedSrId === "usr-sr-01");
    expect(srClause).toBeDefined();
  });

  it("prevents SR from bypassing route assignment via search in listRoutes", async () => {
    let capturedFilter: any = null;
    vi.spyOn(Route, "find").mockImplementation((filter: any) => {
      capturedFilter = filter;
      return {
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      } as any;
    });
    vi.spyOn(Route, "countDocuments").mockResolvedValue(0 as any);

    await FieldOperationsService.listRoutes(srAuth, { search: "Loop", page: 1, limit: 20 });

    expect(capturedFilter.$and).toBeDefined();
    const srClause = capturedFilter.$and.find((c: any) => c.assignedSrId === "usr-sr-01");
    expect(srClause).toBeDefined();
  });
});

describe("Phase 4 Remediation: Visit Creation Authorization & Relationships", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects Software Super Admin from creating commercial visits even with valid payload", async () => {
    await expect(
      FieldOperationsService.createVisit(superAdminAuth, {
        outletId: "out-1",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        plannedDate: "2026-11-30",
        notes: "Super admin test notes",
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects visit creation for an outlet belonging to another dealership", async () => {
    vi.spyOn(Outlet, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);

    await expect(
      FieldOperationsService.createVisit(motherAdminAuth, {
        outletId: "out-foreign",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        plannedDate: "2026-11-30",
        notes: "Foreign dealership test",
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("rejects visit creation when target SR is not an active SR in the target dealership", async () => {
    vi.spyOn(Outlet, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({ outletId: "out-1", dealershipId: "dlr-1", businessId: "mother-company-corp" }),
    } as any);

    vi.spyOn(Membership, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);

    await expect(
      FieldOperationsService.createVisit(motherAdminAuth, {
        outletId: "out-1",
        dealershipId: "dlr-1",
        srId: "usr-invalid-sr",
        plannedDate: "2026-11-30",
        notes: "Invalid SR test",
      })
    ).rejects.toThrow(ValidationError);
  });

  it("rejects visit creation if supplied beat belongs to a different dealership", async () => {
    vi.spyOn(Outlet, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({ outletId: "out-1", dealershipId: "dlr-1", businessId: "mother-company-corp" }),
    } as any);
    vi.spyOn(Membership, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue({ userId: "usr-sr-01" }) } as any);
    vi.spyOn(Beat, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);

    await expect(
      FieldOperationsService.createVisit(motherAdminAuth, {
        outletId: "out-1",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        beatId: "beat-foreign",
        plannedDate: "2026-11-30",
        notes: "Foreign beat test",
      })
    ).rejects.toThrow(ValidationError);
  });

  it("rejects SR from creating a visit for an outlet not assigned to them", async () => {
    vi.spyOn(Outlet, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        outletId: "out-unassigned-01",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        assignedSrId: "other-sr",
      }),
    } as any);
    vi.spyOn(Membership, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue({ userId: "usr-sr-01" }) } as any);

    await expect(
      FieldOperationsService.createVisit(srAuth, {
        outletId: "out-unassigned-01",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        plannedDate: "2026-11-30",
        notes: "Unassigned outlet test",
      })
    ).rejects.toThrow(ForbiddenError);
  });
});
