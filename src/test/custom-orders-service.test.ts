import { describe, it, expect, vi, beforeEach } from "vitest";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import { assertValidCustomOrderTransition } from "@/lib/custom-orders/lifecycle";
import { CustomOrder } from "@/models/custom-order";
import { Dealership } from "@/models/dealership";
import { ERPService } from "@/lib/erp/erp-service";
import { MockERPProvider } from "@/lib/erp/providers/mock-erp-provider";
import { AuthContext } from "@/types/auth";

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

const srAuth: AuthContext = {
  user: { id: "usr-sr-1", name: "Tanvir SR", email: "sr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-1",
    businessId: "biz-1",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:create"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-1",
};

const adminAuth: AuthContext = {
  user: { id: "usr-admin-1", name: "Mother Admin", email: "admin@corp.test", status: "ACTIVE" },
  membership: {
    id: "mem-admin-1",
    businessId: "biz-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:manage"],
    role: "MOTHER_COMPANY_ADMIN",
  },
  role: "MOTHER_COMPANY_ADMIN",
  sessionId: "sess-2",
};

const superAdminAuth: AuthContext = {
  user: { id: "usr-sa-1", name: "Super Admin", email: "sa@sys.test", status: "ACTIVE" },
  membership: {
    id: "mem-sa-1",
    businessId: "biz-1",
    permissions: [],
    role: "SOFTWARE_SUPER_ADMIN",
  },
  role: "SOFTWARE_SUPER_ADMIN",
  sessionId: "sess-sa",
};

describe("Phase 9: CustomOrder Lifecycle, Capabilities & RBAC Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces valid transitions and blocks SR approvals or terminal edits", () => {
    expect(() =>
      assertValidCustomOrderTransition("DRAFT", "SUBMITTED", "SALES_REPRESENTATIVE")
    ).not.toThrow();
    expect(() =>
      assertValidCustomOrderTransition("SUBMITTED", "APPROVED", "MOTHER_COMPANY_ADMIN")
    ).not.toThrow();
    expect(() =>
      assertValidCustomOrderTransition("SUBMITTED", "APPROVED", "SALES_REPRESENTATIVE")
    ).toThrow("not authorized");
    expect(() =>
      assertValidCustomOrderTransition("CANCELLED", "SUBMITTED", "MOTHER_COMPANY_ADMIN")
    ).toThrow("Invalid custom order status transition");
  });

  it("prevents duplicate creation via idempotencyKey", async () => {
    vi.spyOn(CustomOrder, "findOne")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        _id: "cus-1",
        customOrderNumber: "CUS-20261202-111",
        status: "SUBMITTED",
        statusHistory: [],
      } as any);
    vi.spyOn(Dealership, "findOne").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        dealershipId: "dlr-1",
        businessId: "biz-1",
        name: "Dhaka Hub",
        code: "DHK-01",
        status: "ACTIVE",
      }),
    } as any);
    vi.spyOn(CustomOrder, "create").mockResolvedValue({
      _id: "cus-1",
      customOrderNumber: "CUS-20261202-111",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      dealershipCode: "DHK-01",
      createdBy: "usr-sr-1",
      createdByName: "Tanvir SR",
      title: "Custom Pack",
      description: "Custom packaging",
      specifications: "50kg",
      requestedQuantity: 10,
      unit: "Sack",
      status: "SUBMITTED",
      validationCertainty: "LOCALLY_VALIDATED",
      erpSyncStatus: "NOT_SUBMITTED",
      degradedModeCaptured: false,
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const first = await CustomOrderService.createCustomOrder(srAuth, {
      dealershipId: "dlr-1",
      title: "Custom Pack",
      description: "Custom packaging",
      specifications: "50kg",
      requestedQuantity: 10,
      unit: "Sack",
      validateWithErp: false,
      submitImmediately: true,
      source: "WEB_PORTAL",
      idempotencyKey: "custom-order:biz-1:dlr-1:k1",
    });
    expect(first.httpStatus).toBe(201);

    const replay = await CustomOrderService.createCustomOrder(srAuth, {
      dealershipId: "dlr-1",
      title: "Custom Pack",
      description: "Custom packaging",
      specifications: "50kg",
      requestedQuantity: 10,
      unit: "Sack",
      validateWithErp: false,
      submitImmediately: true,
      source: "WEB_PORTAL",
      idempotencyKey: "custom-order:biz-1:dlr-1:k1",
    });
    expect(replay.isDuplicateReplay).toBe(true);
    expect(replay.httpStatus).toBe(200);
  });

  it("marks UNSUPPORTED_CAPABILITY on approve when ERP provider has no custom-order contract", async () => {
    const mockDoc: any = {
      _id: "cus-2",
      customOrderNumber: "CUS-20261202-222",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Dhaka Hub",
      dealershipCode: "DHK-01",
      createdBy: "usr-sr-1",
      createdByName: "Tanvir SR",
      requestedQuantity: 10,
      unit: "Sack",
      status: "UNDER_REVIEW",
      validationCertainty: "LOCALLY_VALIDATED",
      erpSyncStatus: "NOT_SUBMITTED",
      statusHistory: [],
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(CustomOrder, "findOne").mockResolvedValue(mockDoc);
    vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

    const approved = await CustomOrderService.approveCustomOrder(adminAuth, "cus-2", {
      confirmedUnitPrice: 2500,
      attemptErpSubmission: true,
    });
    expect(approved.status).toBe("APPROVED");
    expect(approved.confirmedTotal).toBe(25000);
    expect(approved.erpSyncStatus).toBe("UNSUPPORTED_CAPABILITY");
  });

  it("denies SOFTWARE_SUPER_ADMIN commercial custom-order access", async () => {
    await expect(
      CustomOrderService.listCustomOrders(superAdminAuth, {
        page: 1,
        limit: 20,
        status: "ALL",
        degradedOnly: false,
      })
    ).rejects.toThrow("not authorized");
  });
});
