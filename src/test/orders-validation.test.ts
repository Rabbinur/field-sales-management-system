import { describe, it, expect, vi, beforeEach } from "vitest";
import { createOrderSchema, orderQuerySchema } from "@/types/orders/schemas";
import { OrderValidationService } from "@/lib/orders/validation-service";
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

describe("Phase 7: Order Zod & Server Validation Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Zod Schemas", () => {
    it("rejects empty items array, zero quantity, and fractional quantity", () => {
      expect(createOrderSchema.safeParse({ dealershipId: "dlr-1", items: [] }).success).toBe(false);
      expect(
        createOrderSchema.safeParse({
          dealershipId: "dlr-1",
          items: [{ sku: "SKU-OIL-5L", quantity: 0 }],
        }).success
      ).toBe(false);
      expect(
        createOrderSchema.safeParse({
          dealershipId: "dlr-1",
          items: [{ sku: "SKU-OIL-5L", quantity: 1.5 }],
        }).success
      ).toBe(false);
    });

    it("accepts valid order payload and applies query defaults", () => {
      const parsedOrder = createOrderSchema.safeParse({
        dealershipId: "dlr-1",
        items: [{ sku: "SKU-OIL-5L", quantity: 3 }],
      });
      expect(parsedOrder.success).toBe(true);

      const parsedQuery = orderQuerySchema.safeParse({});
      expect(parsedQuery.success).toBe(true);
      if (parsedQuery.success) {
        expect(parsedQuery.data.page).toBe(1);
        expect(parsedQuery.data.status).toBe("ALL");
      }
    });
  });

  describe("OrderValidationService", () => {
    it("rejects SR access to an unassigned dealership", async () => {
      await expect(
        OrderValidationService.validateOrder(srAuth, "dlr-other", [
          { sku: "SKU-OIL-5L", quantity: 2 },
        ])
      ).rejects.toThrow("Sales Representative cannot access dealership 'dlr-other'.");
    });

    it("rejects inactive dealership", async () => {
      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          dealershipId: "dlr-1",
          businessId: "biz-1",
          name: "Suspended Hub",
          code: "DHK-01",
          status: "SUSPENDED",
        }),
      } as any);

      await expect(
        OrderValidationService.validateOrder(srAuth, "dlr-1", [
          { sku: "SKU-OIL-5L", quantity: 2 },
        ])
      ).rejects.toThrow("currently SUSPENDED");
    });

    it("rejects inactive or missing catalog products", async () => {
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
            sku: "SKU-OIL-5L",
            name: "Soyabean Oil 5L",
            isActive: false,
          },
        ]),
      } as any);

      await expect(
        OrderValidationService.validateOrder(srAuth, "dlr-1", [
          { sku: "SKU-OIL-5L", quantity: 2 },
        ])
      ).rejects.toThrow("is inactive");
    });

    it("calculates authoritative server totals, detects price mismatch, and flags stock shortage", async () => {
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
            _id: "65f011111111111111111111",
            erpProductId: "ERP-PROD-001",
            sku: "SKU-OIL-5L",
            name: "PureGold Fortified Soyabean Oil 5L",
            unit: "Bottle",
            currency: "BDT",
            isActive: true,
          },
        ]),
      } as any);

      const mockProvider = new MockERPProvider({ latencyMs: 0 });
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(mockProvider);

      // Client expected wrong price (100 instead of 850) and huge quantity (99999)
      const { validation } = await OrderValidationService.validateOrder(srAuth, "dlr-1", [
        { sku: "SKU-OIL-5L", quantity: 99999, expectedUnitPrice: 100 },
      ]);

      expect(validation.valid).toBe(false);
      expect(validation.priceChanges).toHaveLength(1);
      expect(validation.priceChanges[0].expectedUnitPrice).toBe(100);
      expect(validation.priceChanges[0].authoritativeUnitPrice).toBeLessThanOrEqual(850);
      expect(validation.stockShortages).toHaveLength(1);
      expect(validation.stockShortages[0].requestedQuantity).toBe(99999);
      expect(validation.grandTotal).toBeGreaterThan(0);
    });
  });
});
