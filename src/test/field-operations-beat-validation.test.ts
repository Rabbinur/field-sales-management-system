import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

import { FieldOperationsService } from "@/lib/field-operations/service";
import { Outlet, Beat, Membership, Visit, User } from "@/models";
import { AuthContext } from "@/types/auth";
import { ValidationError } from "@/lib/auth/errors";

const motherAdminAuth: AuthContext = {
  user: { id: "usr-mother-01", name: "Mother Admin", email: "mother@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-mother-01",
    businessId: "mother-company-corp",
    dealershipId: undefined,
    allowedDealershipIds: ["dlr-1"],
    permissions: ["dealerships:create", "outlets:manage"],
    role: "MOTHER_COMPANY_ADMIN",
  },
  role: "MOTHER_COMPANY_ADMIN",
  sessionId: "sess-tok-mother",
};

describe("Phase 4 Final Acceptance: Beat-Outlet Validation During Visit Creation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("successfully creates a visit when the outlet belongs to the specified beat", async () => {
    const outletDoc = {
      outletId: "out-dhk-01",
      name: "Dhanmondi General Store",
      outletCode: "OUT-01",
      address: "Dhanmondi, Dhaka",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      assignedSrId: "usr-sr-01",
    };

    vi.spyOn(Outlet, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue(outletDoc),
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(outletDoc),
      }),
    } as any);

    vi.spyOn(Membership, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        userId: "usr-sr-01",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        role: "SALES_REPRESENTATIVE",
        status: "ACTIVE",
      }),
    } as any);

    const beatDoc = {
      beatId: "beat-dhk-01",
      name: "Dhanmondi Route",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      assignedSrId: "usr-sr-01",
      outletIds: ["out-dhk-01", "out-dhk-02"],
      status: "ACTIVE",
    };

    vi.spyOn(Beat, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue(beatDoc),
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(beatDoc),
      }),
    } as any);

    const mockCreated = {
      _id: "obj-vst-01",
      visitId: "vst-test-01",
      outletId: "out-dhk-01",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      srId: "usr-sr-01",
      beatId: "beat-dhk-01",
      plannedDate: "2026-11-30",
      status: "PLANNED",
      notes: "Valid beat stop visit",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.spyOn(Visit, "create").mockResolvedValue(mockCreated as any);
    vi.spyOn(Visit, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue(mockCreated),
    } as any);
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Tanvir Assigned SR" }) }),
    } as any);

    const visit = await FieldOperationsService.createVisit(motherAdminAuth, {
      outletId: "out-dhk-01",
      dealershipId: "dlr-1",
      srId: "usr-sr-01",
      beatId: "beat-dhk-01",
      plannedDate: "2026-11-30",
      notes: "Valid beat stop visit",
    });

    expect(visit).toBeDefined();
    expect(visit.beatId).toBe("beat-dhk-01");
    expect(visit.outletId).toBe("out-dhk-01");
  });

  it("rejects visit creation if the outlet is NOT included in the specified beat's outletIds", async () => {
    vi.spyOn(Outlet, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        outletId: "out-gulshan-99",
        name: "Gulshan Store",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        assignedSrId: "usr-sr-01",
      }),
    } as any);

    vi.spyOn(Membership, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        userId: "usr-sr-01",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        role: "SALES_REPRESENTATIVE",
        status: "ACTIVE",
      }),
    } as any);

    vi.spyOn(Beat, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        beatId: "beat-dhk-01",
        name: "Dhanmondi Route",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        assignedSrId: "usr-sr-01",
        outletIds: ["out-dhk-01", "out-dhk-02"], // does NOT include out-gulshan-99
        status: "ACTIVE",
      }),
    } as any);

    await expect(
      FieldOperationsService.createVisit(motherAdminAuth, {
        outletId: "out-gulshan-99",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        beatId: "beat-dhk-01",
        plannedDate: "2026-11-30",
        notes: "Mismatched beat-outlet test",
      })
    ).rejects.toThrow(ValidationError);
  });
});
