import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

import { FieldOperationsService } from "@/lib/field-operations/service";
import { Outlet, Visit, User } from "@/models";
import { AuthContext } from "@/types/auth";
import { ForbiddenError } from "@/lib/auth/errors";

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

const dealershipAdminAuth: AuthContext = {
  user: { id: "usr-dlr-admin-01", name: "Dealership Admin", email: "admin@dlr1.test", status: "ACTIVE" },
  membership: {
    id: "mem-dlr-admin-01",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["visits:manage", "outlets:manage"],
    role: "DEALERSHIP_ADMIN",
  },
  role: "DEALERSHIP_ADMIN",
  sessionId: "sess-tok-dlr-admin",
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

const assignedSrAuth: AuthContext = {
  user: { id: "usr-sr-01", name: "Tanvir Assigned SR", email: "sr01@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-01",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["visits:log", "outlets:view"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-tok-sr01",
};

const otherSrAuth: AuthContext = {
  user: { id: "usr-sr-02", name: "Rafiq Other SR", email: "sr02@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-02",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["visits:log", "outlets:view"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-tok-sr02",
};

describe("Phase 4 Final Acceptance: Restrict Check-in & Check-out to Assigned SR", () => {
  const baseVisit = {
    _id: "obj-vst-99",
    visitId: "vst-999",
    outletId: "out-dhk-01",
    dealershipId: "dlr-1",
    businessId: "mother-company-corp",
    srId: "usr-sr-01", // Assigned to usr-sr-01
    status: "PLANNED",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects check-in for SOFTWARE_SUPER_ADMIN", async () => {
    vi.spyOn(Visit, "findOne").mockResolvedValue(baseVisit as any);
    await expect(
      FieldOperationsService.checkIn(superAdminAuth, "vst-999", { latitude: 23.8, longitude: 90.4 })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects check-in for MOTHER_COMPANY_ADMIN", async () => {
    vi.spyOn(Visit, "findOne").mockResolvedValue(baseVisit as any);
    await expect(
      FieldOperationsService.checkIn(motherAdminAuth, "vst-999", { latitude: 23.8, longitude: 90.4 })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects check-in for DEALERSHIP_ADMIN", async () => {
    vi.spyOn(Visit, "findOne").mockResolvedValue(baseVisit as any);
    await expect(
      FieldOperationsService.checkIn(dealershipAdminAuth, "vst-999", { latitude: 23.8, longitude: 90.4 })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects check-in for an unassigned SALES_REPRESENTATIVE", async () => {
    vi.spyOn(Visit, "findOne").mockResolvedValue(baseVisit as any);
    await expect(
      FieldOperationsService.checkIn(otherSrAuth, "vst-999", { latitude: 23.8, longitude: 90.4 })
    ).rejects.toThrow(ForbiddenError);
  });

  it("allows check-in for the assigned SALES_REPRESENTATIVE", async () => {
    vi.spyOn(Visit, "findOne")
      .mockResolvedValueOnce(baseVisit as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue({ ...baseVisit, status: "IN_PROGRESS" }) } as any);

    vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValue({
      ...baseVisit,
      status: "IN_PROGRESS",
      checkIn: { timestamp: new Date(), latitude: 23.8, longitude: 90.4, verified: true },
    } as any);

    vi.spyOn(Outlet, "findOne").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Dhanmondi Store" }) }),
    } as any);
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Tanvir Assigned SR" }) }),
    } as any);

    const res = await FieldOperationsService.checkIn(assignedSrAuth, "vst-999", { latitude: 23.8, longitude: 90.4 });
    expect(res.status).toBe("IN_PROGRESS");
  });

  it("rejects check-out for SOFTWARE_SUPER_ADMIN", async () => {
    const inProgressVisit = { ...baseVisit, status: "IN_PROGRESS", checkIn: { timestamp: new Date() } };
    vi.spyOn(Visit, "findOne").mockResolvedValue(inProgressVisit as any);
    await expect(
      FieldOperationsService.checkOut(superAdminAuth, "vst-999", { notes: "Admin checkout attempt" })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects check-out for MOTHER_COMPANY_ADMIN", async () => {
    const inProgressVisit = { ...baseVisit, status: "IN_PROGRESS", checkIn: { timestamp: new Date() } };
    vi.spyOn(Visit, "findOne").mockResolvedValue(inProgressVisit as any);
    await expect(
      FieldOperationsService.checkOut(motherAdminAuth, "vst-999", { notes: "Admin checkout attempt" })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects check-out for DEALERSHIP_ADMIN", async () => {
    const inProgressVisit = { ...baseVisit, status: "IN_PROGRESS", checkIn: { timestamp: new Date() } };
    vi.spyOn(Visit, "findOne").mockResolvedValue(inProgressVisit as any);
    await expect(
      FieldOperationsService.checkOut(dealershipAdminAuth, "vst-999", { notes: "Admin checkout attempt" })
    ).rejects.toThrow(ForbiddenError);
  });

  it("rejects check-out for an unassigned SALES_REPRESENTATIVE", async () => {
    const inProgressVisit = { ...baseVisit, status: "IN_PROGRESS", checkIn: { timestamp: new Date() } };
    vi.spyOn(Visit, "findOne").mockResolvedValue(inProgressVisit as any);
    await expect(
      FieldOperationsService.checkOut(otherSrAuth, "vst-999", { notes: "Other SR checkout attempt" })
    ).rejects.toThrow(ForbiddenError);
  });

  it("allows check-out for the assigned SALES_REPRESENTATIVE", async () => {
    const inProgressVisit = {
      ...baseVisit,
      status: "IN_PROGRESS",
      checkIn: { timestamp: new Date(Date.now() - 25 * 60000) },
    };

    vi.spyOn(Visit, "findOne")
      .mockResolvedValueOnce(inProgressVisit as any)
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue({ ...inProgressVisit, status: "COMPLETED", durationMinutes: 25 }),
      } as any);

    vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValue({
      ...inProgressVisit,
      status: "COMPLETED",
      durationMinutes: 25,
      checkOut: { timestamp: new Date() },
    } as any);

    vi.spyOn(Outlet, "findOne").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Dhanmondi Store" }) }),
    } as any);
    vi.spyOn(User, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Tanvir Assigned SR" }) }),
    } as any);

    const res = await FieldOperationsService.checkOut(assignedSrAuth, "vst-999", { notes: "Completed visit" });
    expect(res.status).toBe("COMPLETED");
  });
});
