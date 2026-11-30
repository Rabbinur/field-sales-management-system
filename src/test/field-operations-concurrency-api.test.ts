import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
  disconnectFromDatabase: vi.fn().mockResolvedValue(undefined),
}));

import { FieldOperationsService } from "@/lib/field-operations/service";
import { Visit, Outlet, Route, Beat } from "@/models";
import { AuthContext } from "@/types/auth";
import { ConflictError } from "@/lib/auth/errors";
import * as authContextModule from "@/lib/auth/context";

// Import API routes to test PATCH, PUT, and DELETE contracts
import {
  PATCH as patchOutletRoute,
  DELETE as deleteOutletRoute,
} from "@/app/api/outlets/[id]/route";
import {
  PATCH as patchBeatRoute,
  DELETE as deleteBeatRoute,
} from "@/app/api/beats/[id]/route";
import {
  PATCH as patchRouteRoute,
  DELETE as deleteRouteRoute,
} from "@/app/api/routes/[id]/route";

const motherAdminAuth: AuthContext = {
  user: { id: "usr-mother-01", name: "Mother Admin", email: "mother@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-mother-01",
    businessId: "mother-company-corp",
    allowedDealershipIds: ["dlr-1", "dlr-2"],
    permissions: ["outlets:manage", "visits:manage"],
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

describe("Phase 4 Remediation: Concurrency & State Transition Safety", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("handles atomic check-in: rejects concurrent attempt when status is not PLANNED", async () => {
    vi.spyOn(Visit, "findOne")
      .mockResolvedValueOnce({
        visitId: "vst-001",
        status: "PLANNED",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        srId: "usr-sr-01",
      } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any);

    // Simulate atomic update returning null due to race condition (another thread updated first)
    vi.spyOn(Visit, "findOneAndUpdate").mockResolvedValueOnce(null);

    // Recheck returns already IN_PROGRESS
    vi.spyOn(Visit, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue({ status: "IN_PROGRESS" }),
    } as any);

    await expect(
      FieldOperationsService.checkIn(srAuth, "vst-001", { latitude: 23.8, longitude: 90.4 })
    ).rejects.toThrow(ConflictError);
  });

  it("handles duplicate key error from unique_active_visit_per_sr constraint as 409 Conflict", async () => {
    vi.spyOn(Visit, "findOne")
      .mockResolvedValueOnce({
        visitId: "vst-002",
        status: "PLANNED",
        dealershipId: "dlr-1",
        businessId: "mother-company-corp",
        srId: "usr-sr-01",
      } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any);

    const duplicateKeyError: any = new Error("E11000 duplicate key error collection: unique_active_visit_per_sr");
    duplicateKeyError.code = 11000;
    vi.spyOn(Visit, "findOneAndUpdate").mockRejectedValueOnce(duplicateKeyError);

    await expect(
      FieldOperationsService.checkIn(srAuth, "vst-002", { latitude: 23.8, longitude: 90.4 })
    ).rejects.toThrow(ConflictError);
  });

  it("ensures duplicate concurrent check-out completes idempotently without corrupting state", async () => {
    const completedVisit = {
      _id: "vst-obj-1",
      visitId: "vst-003",
      status: "COMPLETED",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      srId: "usr-sr-01",
      durationMinutes: 30,
      createdAt: new Date(),
    };

    vi.spyOn(Visit, "findOne")
      .mockResolvedValueOnce(completedVisit as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(completedVisit) } as any);

    vi.spyOn(Outlet, "findOne").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ name: "Outlet" }) }),
    } as any);

    const result = await FieldOperationsService.checkOut(srAuth, "vst-003", {
      outcome: "ORDER_COLLECTED",
      notes: "Replenished successfully",
    });

    expect(result).toBeDefined();
    expect(result.status).toBe("COMPLETED");
  });
});

describe("Phase 4 Remediation: API Contract (PATCH, PUT, DELETE) & Referential Integrity", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("supports PATCH for partial outlet update", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
    vi.spyOn(Outlet, "findOne").mockResolvedValue({
      outletId: "out-1",
      outletCode: "OUT-01",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      name: "Old Name",
      save: vi.fn().mockResolvedValue(true),
    } as any);

    const req = new NextRequest("http://localhost:3000/api/outlets/out-1", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({ name: "Updated Outlet Name" }),
    });

    const res = await patchOutletRoute(req, { params: Promise.resolve({ id: "out-1" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  it("supports DELETE for safe outlet deactivation and checks referential integrity", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
    const mockOutlet = {
      outletId: "out-1",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      status: "ACTIVE",
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Outlet, "findOne").mockResolvedValue(mockOutlet as any);

    // No active routes or pending visits reference this outlet
    vi.spyOn(Route, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);
    vi.spyOn(Visit, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);

    const req = new NextRequest("http://localhost:3000/api/outlets/out-1", {
      method: "DELETE",
      headers: { Origin: "http://localhost:3000" },
    });

    const res = await deleteOutletRoute(req, { params: Promise.resolve({ id: "out-1" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(mockOutlet.status).toBe("INACTIVE");
  });

  it("rejects DELETE when active routes or pending visits reference the outlet", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
    vi.spyOn(Outlet, "findOne").mockResolvedValue({
      outletId: "out-1",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      status: "ACTIVE",
    } as any);

    // Active planned visit exists
    vi.spyOn(Route, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);
    vi.spyOn(Visit, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({ visitId: "vst-active", status: "PLANNED" }),
    } as any);

    const req = new NextRequest("http://localhost:3000/api/outlets/out-1", {
      method: "DELETE",
      headers: { Origin: "http://localhost:3000" },
    });

    const res = await deleteOutletRoute(req, { params: Promise.resolve({ id: "out-1" }) });
    expect(res.status).toBe(409);
  });

  it("supports PATCH and DELETE for beats", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
    const mockBeat = {
      beatId: "beat-1",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      status: "ACTIVE",
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Beat, "findOne").mockResolvedValue(mockBeat as any);
    vi.spyOn(Route, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);
    vi.spyOn(Visit, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);

    const patchReq = new NextRequest("http://localhost:3000/api/beats/beat-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ name: "Updated Beat Name" }),
    });
    const patchRes = await patchBeatRoute(patchReq, { params: Promise.resolve({ id: "beat-1" }) });
    expect(patchRes.status).toBe(200);

    const deleteReq = new NextRequest("http://localhost:3000/api/beats/beat-1", {
      method: "DELETE",
      headers: { Origin: "http://localhost:3000" },
    });
    const deleteRes = await deleteBeatRoute(deleteReq, { params: Promise.resolve({ id: "beat-1" }) });
    expect(deleteRes.status).toBe(200);
    expect(mockBeat.status).toBe("INACTIVE");
  });

  it("supports PATCH and DELETE for routes", async () => {
    vi.spyOn(authContextModule, "getAuthContext").mockResolvedValue(motherAdminAuth);
    const mockRoute = {
      routeId: "rt-1",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      status: "ACTIVE",
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Route, "findOne").mockResolvedValue(mockRoute as any);
    vi.spyOn(Visit, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);

    const patchReq = new NextRequest("http://localhost:3000/api/routes/rt-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ name: "Updated Route Name" }),
    });
    const patchRes = await patchRouteRoute(patchReq, { params: Promise.resolve({ id: "rt-1" }) });
    expect(patchRes.status).toBe(200);

    const deleteReq = new NextRequest("http://localhost:3000/api/routes/rt-1", {
      method: "DELETE",
      headers: { Origin: "http://localhost:3000" },
    });
    const deleteRes = await deleteRouteRoute(deleteReq, { params: Promise.resolve({ id: "rt-1" }) });
    expect(deleteRes.status).toBe(200);
    expect(mockRoute.status).toBe("INACTIVE");
  });
});
