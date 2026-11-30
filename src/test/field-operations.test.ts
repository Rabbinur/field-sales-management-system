import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock MongoDB connection to prevent network attempts during unit testing
vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

import {
  createOutletSchema,
  createBeatSchema,
  createRouteSchema,
  checkInSchema,
  checkOutSchema,
} from "@/types/field-operations";
import { FieldOperationsService } from "@/lib/field-operations/service";
import { Outlet, Beat, Visit, Dealership } from "@/models";
import { AuthContext } from "@/types/auth";
import { ForbiddenError, ConflictError, ValidationError } from "@/lib/auth/errors";

// Mock auth contexts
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

const dealershipAdminAuth: AuthContext = {
  user: { id: "usr-dealer-01", name: "Dealer Admin", email: "dealer@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-dealer-01",
    businessId: "mother-company-corp",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["outlets:manage", "visits:manage"],
    role: "DEALERSHIP_ADMIN",
  },
  role: "DEALERSHIP_ADMIN",
  sessionId: "sess-tok-dealer",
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

describe("Phase 4: Field Operations Domain & Validation Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================
  // 1. OUTLET SCHEMAS & LOGIC
  // ==========================================
  describe("1. Outlet Validation & Domain Logic", () => {
    it("accepts a valid outlet registration payload", () => {
      const validPayload = {
        name: "Al-Madina General Store",
        outletCode: "OUT-DHK-001",
        ownerName: "Mohammad Rafiq",
        phone: "+8801711223344",
        email: "almadina@store.test",
        address: "12 Mirpur Road, Dhaka",
        dealershipId: "dlr-1",
        latitude: 23.8103,
        longitude: 90.4125,
        status: "ACTIVE" as const,
      };

      const result = createOutletSchema.safeParse(validPayload);
      expect(result.success).toBe(true);
    });

    it("rejects outlet with invalid code characters or missing required fields", () => {
      const invalidPayload = {
        name: "A", // too short (< 2)
        outletCode: "INVALID CODE WITH SPACES!", // regex failure
        ownerName: "",
        phone: "123", // too short (< 6)
        address: "",
        dealershipId: "",
      };

      const result = createOutletSchema.safeParse(invalidPayload);
      expect(result.success).toBe(false);
      if (!result.success) {
        const errors = result.error.flatten().fieldErrors;
        expect(errors.name).toBeDefined();
        expect(errors.outletCode).toBeDefined();
        expect(errors.phone).toBeDefined();
        expect(errors.address).toBeDefined();
      }
    });

    it("prevents Sales Representative from creating outlets", async () => {
      await expect(
        FieldOperationsService.createOutlet(srAuth, {
          name: "Unauthorized Outlet",
          outletCode: "OUT-SR-001",
          ownerName: "Illegal Owner",
          phone: "+8801700000000",
          address: "Anywhere",
          dealershipId: "dlr-1",
          status: "ACTIVE",
        })
      ).rejects.toThrow(ForbiddenError);
    });

    it("rejects duplicate outlet code within the same dealership", async () => {
      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({ dealershipId: "dlr-1", status: "ACTIVE" }),
      } as any);

      vi.spyOn(Outlet, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({ outletCode: "OUT-DHK-DUP" }),
      } as any);

      await expect(
        FieldOperationsService.createOutlet(dealershipAdminAuth, {
          name: "Duplicate Store",
          outletCode: "OUT-DHK-DUP",
          ownerName: "Owner",
          phone: "+8801711111111",
          address: "Address",
          dealershipId: "dlr-1",
          status: "ACTIVE",
        })
      ).rejects.toThrow(ConflictError);
    });
  });

  // ==========================================
  // 2. BEAT SCHEMAS & LOGIC
  // ==========================================
  describe("2. Beat Validation & Cross-Dealership Rejection", () => {
    it("validates valid beat with planned days", () => {
      const validBeat = {
        name: "Mirpur Grocery Beat",
        beatCode: "BEAT-MIR-01",
        description: "Covers Mirpur section 1 & 2",
        dealershipId: "dlr-1",
        plannedVisitDays: ["MONDAY", "WEDNESDAY", "FRIDAY"] as const,
        outletIds: ["out-1", "out-2"],
        status: "ACTIVE" as const,
      };

      const result = createBeatSchema.safeParse(validBeat);
      expect(result.success).toBe(true);
    });

    it("rejects beat creation with empty planned visit days", () => {
      const emptyDaysBeat = {
        name: "Empty Beat",
        beatCode: "BEAT-001",
        dealershipId: "dlr-1",
        plannedVisitDays: [],
      };

      const result = createBeatSchema.safeParse(emptyDaysBeat);
      expect(result.success).toBe(false);
    });

    it("rejects beat creation if assigned outlets belong to a different dealership", async () => {
      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({ dealershipId: "dlr-1", status: "ACTIVE" }),
      } as any);

      vi.spyOn(Beat, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);

      // Return only 1 valid outlet out of 2 requested
      vi.spyOn(Outlet, "find").mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ outletId: "out-1" }]),
        }),
      } as any);

      await expect(
        FieldOperationsService.createBeat(dealershipAdminAuth, {
          name: "Cross Dealership Beat",
          beatCode: "BEAT-CROSS",
          dealershipId: "dlr-1",
          plannedVisitDays: ["MONDAY"],
          outletIds: ["out-1", "out-cross-dealership-99"],
          status: "ACTIVE",
        })
      ).rejects.toThrow(ValidationError);
    });
  });

  // ==========================================
  // 3. ROUTE SEQUENCING & LOGIC
  // ==========================================
  describe("3. Route Validation & Sequencing", () => {
    it("validates sequential stops in route creation", () => {
      const validRoute = {
        name: "Dhanmondi Express Loop",
        routeCode: "RT-DHK-01",
        dealershipId: "dlr-1",
        outlets: [
          { outletId: "out-1", sequenceOrder: 1, stopName: "Stop 1" },
          { outletId: "out-2", sequenceOrder: 2, stopName: "Stop 2" },
        ],
        status: "ACTIVE" as const,
      };

      const result = createRouteSchema.safeParse(validRoute);
      expect(result.success).toBe(true);
    });

    it("rejects route with invalid sequence order (< 1)", () => {
      const invalidRoute = {
        name: "Invalid Stop Route",
        routeCode: "RT-001",
        dealershipId: "dlr-1",
        outlets: [{ outletId: "out-1", sequenceOrder: 0 }],
      };

      const result = createRouteSchema.safeParse(invalidRoute);
      expect(result.success).toBe(false);
    });
  });

  // ==========================================
  // 4. VISIT LIFECYCLE & CHECK-IN / CHECK-OUT
  // ==========================================
  describe("4. Visit State Transitions & Field Lifecycle", () => {
    it("validates check-in payload with optional coordinates", () => {
      const validCheckIn = {
        latitude: 23.8103,
        longitude: 90.4125,
        accuracy: 12.5,
      };

      const result = checkInSchema.safeParse(validCheckIn);
      expect(result.success).toBe(true);
    });

    it("validates check-out payload with outcome and notes", () => {
      const validCheckOut = {
        outcome: "ORDER_COLLECTED" as const,
        notes: "Collected invoice #INV-402 for 15 cases of juice.",
      };

      const result = checkOutSchema.safeParse(validCheckOut);
      expect(result.success).toBe(true);
    });

    it("transitions PLANNED visit to IN_PROGRESS upon check-in with server timestamp", async () => {
      const mockVisit: any = {
        _id: "vst-obj-id",
        visitId: "vst-001",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        srId: "usr-sr-01",
        status: "PLANNED",
      };

      vi.spyOn(Visit, "findOne")
        .mockResolvedValueOnce(mockVisit as any) // visit lookup
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any) // active visit check
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue({ ...mockVisit, status: "IN_PROGRESS", checkIn: { timestamp: new Date() } }) } as any); // getById call

      vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValueOnce({
        ...mockVisit,
        status: "IN_PROGRESS",
        checkIn: { timestamp: new Date() },
      } as any);

      vi.spyOn(Outlet, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Outlet 1" }) }),
      } as any);

      const result = await FieldOperationsService.checkIn(srAuth, "vst-001", {
        latitude: 23.8,
        longitude: 90.4,
      });

      expect(result.status).toBe("IN_PROGRESS");
    });

    it("rejects check-in if the Sales Representative already has an active in-progress visit", async () => {
      const mockVisit = {
        _id: "vst-obj-id-2",
        visitId: "vst-002",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        status: "PLANNED",
      };

      vi.spyOn(Visit, "findOne")
        .mockResolvedValueOnce(mockVisit as any)
        .mockReturnValueOnce({
          lean: vi.fn().mockResolvedValue({ visitId: "vst-already-active" }),
        } as any);

      await expect(
        FieldOperationsService.checkIn(srAuth, "vst-002", { latitude: 23.8, longitude: 90.4 })
      ).rejects.toThrow(ConflictError);
    });

    it("rejects check-in if visit is not in PLANNED status", async () => {
      const mockVisit = {
        visitId: "vst-completed-already",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        status: "COMPLETED",
      };

      vi.spyOn(Visit, "findOne").mockResolvedValueOnce(mockVisit as any);

      await expect(
        FieldOperationsService.checkIn(srAuth, "vst-completed-already", {})
      ).rejects.toThrow(ValidationError);
    });

    it("calculates duration and completes visit upon check-out", async () => {
      const checkinDate = new Date(Date.now() - 45 * 60000); // 45 minutes ago
      const mockVisit = {
        _id: "vst-in-progress",
        visitId: "vst-003",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        srId: "usr-sr-01",
        status: "IN_PROGRESS",
        checkIn: { timestamp: checkinDate },
        durationMinutes: 0,
        notes: "",
      };

      vi.spyOn(Visit, "findOne")
        .mockResolvedValueOnce(mockVisit as any)
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue({ ...mockVisit, status: "COMPLETED", durationMinutes: 45 }) } as any);

      vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValueOnce({
        ...mockVisit,
        status: "COMPLETED",
        durationMinutes: 45,
      } as any);

      vi.spyOn(Outlet, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Outlet 1" }) }),
      } as any);

      const result = await FieldOperationsService.checkOut(srAuth, "vst-003", {
        outcome: "ORDER_COLLECTED",
        notes: "Replenished successfully",
      });

      expect(result.status).toBe("COMPLETED");
      expect(result.durationMinutes).toBeGreaterThanOrEqual(44);
    });

    it("rejects cancellation of an already completed visit", async () => {
      const mockVisit = {
        visitId: "vst-done",
        dealershipId: "dlr-1",
        srId: "usr-sr-01",
        status: "COMPLETED",
      };

      vi.spyOn(Visit, "findOne").mockResolvedValueOnce(mockVisit as any);

      await expect(
        FieldOperationsService.cancelVisit(srAuth, "vst-done", {
          cancellationReason: "Cannot cancel completed",
        })
      ).rejects.toThrow(ValidationError);
    });
  });

  // ==========================================
  // 5. TENANT ISOLATION & ACCESS CONTROL
  // ==========================================
  describe("5. Tenant Boundaries & Cross-Dealership Protection", () => {
    it("rejects Dealership Admin from creating an outlet in another dealership", async () => {
      await expect(
        FieldOperationsService.createOutlet(dealershipAdminAuth, {
          name: "Cross Hub Store",
          outletCode: "OUT-CROSS",
          ownerName: "Owner",
          phone: "+8801700000000",
          address: "Chittagong",
          dealershipId: "dlr-2", // Belongs to dlr-1, attempting dlr-2
          status: "ACTIVE",
        })
      ).rejects.toThrow(ForbiddenError);
    });

    it("rejects Mother Company Admin when querying an unauthorized dealership", async () => {
      await expect(
        FieldOperationsService.listOutlets(motherAdminAuth, {
          dealershipId: "dlr-unauthorized-999",
          page: 1,
          limit: 20,
        })
      ).rejects.toThrow(ForbiddenError);
    });

    it("denies Software Super Admin from accessing commercial field operations data", async () => {
      await expect(
        FieldOperationsService.listOutlets(superAdminAuth, {
          page: 1,
          limit: 20,
        })
      ).rejects.toThrow(ForbiddenError);
    });
  });
});
