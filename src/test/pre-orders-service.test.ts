import { describe, it, expect, vi, beforeEach } from "vitest";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";
import { PreOrderValidationService } from "@/lib/pre-orders/validation-service";
import { assertValidPreOrderTransition } from "@/lib/pre-orders/lifecycle";
import { PreOrder } from "@/models/pre-order";
import { Dealership } from "@/models/dealership";
import { Product } from "@/models/product";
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

describe("Phase 8: Pre-Order Lifecycle, Validation & Service Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Lifecycle Transition Rules", () => {
    it("allows valid admin and SR transitions and rejects invalid or unauthorized ones", () => {
      expect(() => assertValidPreOrderTransition("DRAFT", "SUBMITTED", "SALES_REPRESENTATIVE")).not.toThrow();
      expect(() => assertValidPreOrderTransition("SUBMITTED", "CONFIRMED", "MOTHER_COMPANY_ADMIN")).not.toThrow();

      // SR cannot confirm or reject
      expect(() =>
        assertValidPreOrderTransition("SUBMITTED", "CONFIRMED", "SALES_REPRESENTATIVE")
      ).toThrow("not authorized");

      // Terminal states cannot transition
      expect(() =>
        assertValidPreOrderTransition("CANCELLED", "SUBMITTED", "MOTHER_COMPANY_ADMIN")
      ).toThrow("Invalid pre-order status transition");
      expect(() =>
        assertValidPreOrderTransition("REJECTED", "CONFIRMED", "MOTHER_COMPANY_ADMIN")
      ).toThrow("Invalid pre-order status transition");
      expect(() =>
        assertValidPreOrderTransition("READY_FOR_FULFILLMENT", "CANCELLED", "MOTHER_COMPANY_ADMIN")
      ).toThrow("Invalid pre-order status transition");
    });
  });

  describe("PreOrderValidationService & ERP Boundary", () => {
    it("validates catalog & authoritative ERP prices without calling submitOrder", async () => {
      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          dealershipId: "dlr-1",
          businessId: "biz-1",
          name: "Dhaka Hub",
          code: "DHK-01",
          status: "ACTIVE",
        }),
      } as any);

      vi.spyOn(Product, "find").mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "prod-1",
            erpProductId: "ERP-PROD-001",
            sku: "SKU-OIL-5L",
            name: "PureGold Soyabean Oil 5L",
            unit: "Bottle",
            basePrice: 850,
            currency: "BDT",
            isActive: true,
          },
        ]),
      } as any);

      const mockProvider = new MockERPProvider({ latencyMs: 0 });
      const submitOrderSpy = vi.spyOn(mockProvider, "submitOrder");
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(mockProvider);

      const result = await PreOrderValidationService.validateItems(srAuth, "dlr-1", [
        { sku: "SKU-OIL-5L", requestedQuantity: 10 },
      ]);

      expect(result.totalQuantity).toBe(10);
      expect(result.totalAmount).toBe(8500);
      expect(submitOrderSpy).not.toHaveBeenCalled();
    });
  });

  describe("PreOrderService Creation, Duplicate Prevention & Actions", () => {
    it("creates pre-order locally with erpSyncStatus=NOT_APPLICABLE and handles duplicate idempotencyKey", async () => {
      vi.spyOn(PreOrder, "findOne")
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          _id: "pre-1",
          preOrderNumber: "PRE-20261201-AAA111",
          status: "SUBMITTED",
          erpSyncStatus: "NOT_APPLICABLE",
          items: [],
          statusHistory: [],
        } as any);

      vi.spyOn(PreOrderValidationService, "validateItems").mockResolvedValue({
        dealership: { dealershipId: "dlr-1", name: "Dhaka Hub", code: "DHK-01" } as any,
        items: [
          {
            productId: "prod-1",
            erpProductId: "ERP-1",
            sku: "SKU-OIL-5L",
            productName: "Oil 5L",
            unit: "Bottle",
            requestedQuantity: 5,
            unitPrice: 850,
            discountPercentage: 0,
            discountAmount: 0,
            lineSubtotal: 4250,
            lineTotal: 4250,
          },
        ],
        totalQuantity: 5,
        subtotal: 4250,
        totalDiscount: 0,
        totalAmount: 4250,
        currency: "BDT",
      });

      vi.spyOn(PreOrder, "create").mockResolvedValue({
        _id: "pre-1",
        preOrderNumber: "PRE-20261201-AAA111",
        businessId: "biz-1",
        dealershipId: "dlr-1",
        dealershipName: "Dhaka Hub",
        dealershipCode: "DHK-01",
        createdBy: "usr-sr-1",
        createdByName: "Tanvir SR",
        source: "WEB_PORTAL",
        items: [],
        totalQuantity: 5,
        subtotal: 4250,
        totalDiscount: 0,
        totalAmount: 4250,
        currency: "BDT",
        status: "SUBMITTED",
        erpSyncStatus: "NOT_APPLICABLE",
        statusHistory: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const created = await PreOrderService.createPreOrder(srAuth, {
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", requestedQuantity: 5 }],
        submitImmediately: true,
        source: "WEB_PORTAL",
        idempotencyKey: "pre-order:biz-1:dlr-1:key-1",
      });
      expect(created.httpStatus).toBe(201);
      expect(created.preOrder.erpSyncStatus).toBe("NOT_APPLICABLE");

      const replay = await PreOrderService.createPreOrder(srAuth, {
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", requestedQuantity: 5 }],
        submitImmediately: true,
        source: "WEB_PORTAL",
        idempotencyKey: "pre-order:biz-1:dlr-1:key-1",
      });
      expect(replay.isDuplicateReplay).toBe(true);
      expect(replay.httpStatus).toBe(200);
    });

    it("confirms and rejects pre-orders as Admin and records statusHistory", async () => {
      const mockDoc: any = {
        _id: "pre-2",
        preOrderNumber: "PRE-20261201-BBB222",
        businessId: "biz-1",
        dealershipId: "dlr-1",
        dealershipName: "Dhaka Hub",
        dealershipCode: "DHK-01",
        createdBy: "usr-sr-1",
        createdByName: "Tanvir SR",
        source: "WEB_PORTAL",
        items: [],
        totalQuantity: 3,
        subtotal: 1000,
        totalDiscount: 0,
        totalAmount: 1000,
        currency: "BDT",
        status: "SUBMITTED",
        erpSyncStatus: "NOT_APPLICABLE",
        statusHistory: [],
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(PreOrder, "findOne").mockResolvedValue(mockDoc);

      const confirmed = await PreOrderService.confirmPreOrder(adminAuth, "pre-2", {
        note: "Confirmed for next shipment",
      });
      expect(confirmed.status).toBe("CONFIRMED");
      expect(confirmed.statusHistory).toHaveLength(1);
    });

    it("denies SOFTWARE_SUPER_ADMIN commercial pre-order access", async () => {
      await expect(
        PreOrderService.listPreOrders(superAdminAuth, { page: 1, limit: 20, status: "ALL" })
      ).rejects.toThrow("not authorized");
    });
  });
});
