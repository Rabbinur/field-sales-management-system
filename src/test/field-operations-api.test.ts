import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock MongoDB connection
vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

import * as authContextModule from "@/lib/auth/context";
import { AuthContext } from "@/types/auth";
import { Outlet, Beat, Visit, Dealership } from "@/models";

// Import API routes
import { GET as getOutlets, POST as createOutletRoute } from "@/app/api/outlets/route";
import { POST as createBeatRoute } from "@/app/api/beats/route";
import { POST as checkInRoute } from "@/app/api/visits/[id]/check-in/route";
import { POST as checkOutRoute } from "@/app/api/visits/[id]/check-out/route";
import { GET as getSrDashboardRoute } from "@/app/api/sr/dashboard/route";

const motherAdminAuth: AuthContext = {
  user: { id: "usr-mother-01", name: "Mother Admin", email: "mother@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-mother-01",
    businessId: "mother-company-corp",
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

describe("Phase 4: Field Operations API Integration Test Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================
  // OUTLETS API
  // ==========================================
  describe("Outlets API Endpoints", () => {
    it("GET /api/outlets returns 401 when unauthenticated", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/outlets");
      const res = await getOutlets(req);
      expect(res.status).toBe(401);
    });

    it("GET /api/outlets returns paginated outlet list for authorized admin", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);

      const mockOutlets = [
        {
          _id: "out-1-id",
          outletId: "out-1",
          outletCode: "OUT-01",
          name: "Test Store",
          ownerName: "Owner",
          phone: "+8801700000000",
          address: "Address",
          dealershipId: "dlr-1",
          businessId: "mother-company-corp",
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      vi.spyOn(Outlet, "find").mockReturnValue({
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue(mockOutlets),
            }),
          }),
        }),
      } as any);

      vi.spyOn(Outlet, "countDocuments").mockResolvedValue(1 as any);

      const req = new NextRequest("http://localhost:3000/api/outlets?dealershipId=dlr-1");
      const res = await getOutlets(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.outlets).toHaveLength(1);
      expect(body.outlets[0].outletCode).toBe("OUT-01");
    });

    it("POST /api/outlets creates new outlet and returns 201", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);

      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({ dealershipId: "dlr-1", status: "ACTIVE" }),
      } as any);

      vi.spyOn(Outlet, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);

      const mockCreated = {
        _id: "out-created-id",
        outletId: "out-new-uuid",
        outletCode: "OUT-NEW-01",
        name: "New Store",
        ownerName: "New Owner",
        phone: "+8801711223344",
        address: "New Address",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.spyOn(Outlet, "create").mockResolvedValue(mockCreated as any);

      const req = new NextRequest("http://localhost:3000/api/outlets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "New Store",
          outletCode: "OUT-NEW-01",
          ownerName: "New Owner",
          phone: "+8801711223344",
          address: "New Address",
          dealershipId: "dlr-1",
          status: "ACTIVE",
        }),
      });

      const res = await createOutletRoute(req);
      const body = await res.json();

      expect(res.status).toBe(201);
      expect(body.success).toBe(true);
      expect(body.outlet.name).toBe("New Store");
    });
  });

  // ==========================================
  // BEATS & ROUTES API
  // ==========================================
  describe("Beats & Routes API Endpoints", () => {
    it("POST /api/beats rejects cross-dealership outlet assignment", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);

      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({ dealershipId: "dlr-1", status: "ACTIVE" }),
      } as any);

      vi.spyOn(Beat, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      } as any);

      // Simulate one missing outlet in target dealership
      vi.spyOn(Outlet, "find").mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([]),
        }),
      } as any);

      const req = new NextRequest("http://localhost:3000/api/beats", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "Cross Hub Beat",
          beatCode: "BEAT-CROSS",
          dealershipId: "dlr-1",
          plannedVisitDays: ["MONDAY"],
          outletIds: ["out-foreign-dealership"],
        }),
      });

      const res = await createBeatRoute(req);
      expect(res.status).toBe(400);
    });
  });

  // ==========================================
  // VISITS API & SR WORKFLOWS
  // ==========================================
  describe("Visits API Endpoints", () => {
    it("POST /api/visits/[id]/check-in allows assigned SR to check in", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);

      const mockVisit = {
        _id: "vst-obj-id",
        visitId: "vst-001",
        outletId: "out-1",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        srId: "usr-sr-01",
        status: "PLANNED",
      };

      vi.spyOn(Visit, "findOne")
        .mockResolvedValueOnce(mockVisit as any)
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any)
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue({ ...mockVisit, status: "IN_PROGRESS" }) } as any);

      vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValue({
        ...mockVisit,
        status: "IN_PROGRESS",
        checkIn: { timestamp: new Date() },
      } as any);

      vi.spyOn(Outlet, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Outlet 1" }) }),
      } as any);

      const req = new NextRequest("http://localhost:3000/api/visits/vst-001/check-in", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ latitude: 23.8, longitude: 90.4 }),
      });

      const res = await checkInRoute(req, { params: Promise.resolve({ id: "vst-001" }) });
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.status).toBe("IN_PROGRESS");
    });

    it("POST /api/visits/[id]/check-out records duration and notes", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);

      const mockVisit = {
        _id: "vst-obj-id-3",
        visitId: "vst-003",
        outletId: "out-1",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        srId: "usr-sr-01",
        status: "IN_PROGRESS",
        checkIn: { timestamp: new Date(Date.now() - 30 * 60000) },
        durationMinutes: 0,
        notes: "",
      };

      vi.spyOn(Visit, "findOne")
        .mockResolvedValueOnce(mockVisit as any)
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue({ ...mockVisit, status: "COMPLETED", durationMinutes: 30 }) } as any);

      vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValue({
        ...mockVisit,
        status: "COMPLETED",
        durationMinutes: 30,
      } as any);

      vi.spyOn(Outlet, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Outlet 1" }) }),
      } as any);

      const req = new NextRequest("http://localhost:3000/api/visits/vst-003/check-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          outcome: "ORDER_COLLECTED",
          notes: "Collected order for 20 crates",
        }),
      });

      const res = await checkOutRoute(req, { params: Promise.resolve({ id: "vst-003" }) });
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.status).toBe("COMPLETED");
      expect(body.data.durationMinutes).toBeGreaterThanOrEqual(29);
    });
  });

  // ==========================================
  // SR DASHBOARD SUMMARY API
  // ==========================================
  describe("SR Dashboard Summary Endpoint", () => {
    it("GET /api/sr/dashboard returns metrics, active visit, and today's calls", async () => {
      vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(srAuth);

      vi.spyOn(Dealership, "findOne").mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Dhaka Central Hub" }) }),
      } as any);

      vi.spyOn(Visit, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue(null), // no active visit
      } as any);

      const mockTodayVisits = [
        {
          _id: "vst-today-id",
          visitId: "vst-today",
          outletId: "out-1",
          dealershipId: "dlr-1",
          businessId: "mother-company-corp",
          srId: "usr-sr-01",
          plannedDate: new Date().toISOString().slice(0, 10),
          status: "PLANNED",
          durationMinutes: 0,
        },
      ];

      vi.spyOn(Visit, "find").mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(mockTodayVisits),
        }),
      } as any);

      vi.spyOn(Beat, "find").mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      } as any);

      vi.spyOn(Outlet, "find").mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ outletId: "out-1", name: "Al-Madina Store" }]),
        }),
      } as any);

      const req = new NextRequest("http://localhost:3000/api/sr/dashboard");
      const res = await getSrDashboardRoute(req);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.summary.srId).toBe("usr-sr-01");
      expect(body.summary.metrics.todayPlannedCount).toBe(1);
      expect(body.summary.todayVisits).toHaveLength(1);
      expect(body.summary.todayVisits[0].outletName).toBe("Al-Madina Store");
    });
  });
});
