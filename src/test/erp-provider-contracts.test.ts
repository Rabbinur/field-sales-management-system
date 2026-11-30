import { describe, it, expect, beforeEach } from "vitest";
import { MockERPProvider } from "@/lib/erp/providers/mock-erp-provider";
import { ERPRequestContext } from "@/types/erp/contracts";
import { ERPIntegrationError } from "@/types/erp/errors";

describe("Phase 5: ERP Provider Contracts & Mock Implementation", () => {
  let provider: MockERPProvider;
  const ctx: ERPRequestContext = {
    businessId: "biz-test-01",
    dealershipId: "dlr-test-01",
    correlationId: "corr-123",
  };

  beforeEach(() => {
    provider = new MockERPProvider({ latencyMs: 0 });
  });

  describe("ProductProvider Contract", () => {
    it("lists products with cursor pagination and category filters", async () => {
      const page1 = await provider.listProducts(ctx, { limit: 5 });
      expect(page1.items).toHaveLength(5);
      expect(page1.hasMore).toBe(true);
      expect(page1.nextCursor).toBeDefined();

      const page2 = await provider.listProducts(ctx, { limit: 5, cursor: page1.nextCursor || undefined });
      expect(page2.items).toHaveLength(5);
      expect(page2.items[0].sku).not.toBe(page1.items[0].sku);

      // Category filter
      const beverages = await provider.listProducts(ctx, { category: "Beverages" });
      expect(beverages.items.length).toBeGreaterThan(0);
      beverages.items.forEach((p) => expect(p.category.toLowerCase()).toContain("beverages"));
    });

    it("retrieves product by id and returns null when not found", async () => {
      const product = await provider.getProductById(ctx, "SKU-OIL-5L");
      expect(product).not.toBeNull();
      expect(product?.name).toContain("Soyabean Oil");

      const notFound = await provider.getProductById(ctx, "NON-EXISTENT-SKU");
      expect(notFound).toBeNull();
    });
  });

  describe("CustomerProvider Contract", () => {
    it("searches customers by name, phone and customer code", async () => {
      const byName = await provider.searchCustomers(ctx, { search: "Rafiq" });
      expect(byName.length).toBeGreaterThan(0);

      const byCode = await provider.searchCustomers(ctx, { customerCode: "CUST-DHK-001" });
      expect(byCode).toHaveLength(1);
      expect(byCode[0].customerCode).toBe("CUST-DHK-001");
    });

    it("validates credit limits and account standing", async () => {
      // Active customer with available credit
      const valid = await provider.validateCustomer(ctx, "CUST-DHK-001");
      expect(valid.isValid).toBe(true);
      expect(valid.creditAvailable).toBeGreaterThan(0);

      // Inactive customer
      const inactive = await provider.validateCustomer(ctx, "CUST-INACTIVE-006");
      expect(inactive.isValid).toBe(false);
      expect(inactive.reason).toContain("INACTIVE");

      // On-hold customer
      const onHold = await provider.validateCustomer(ctx, "CUST-DHK-004");
      expect(onHold.isValid).toBe(false);
      expect(onHold.reason).toContain("credit hold");

      // Non-existent customer
      const notFound = await provider.validateCustomer(ctx, "CUST-GHOST");
      expect(notFound.isValid).toBe(false);
      expect(notFound.reason).toContain("does not exist");
    });
  });

  describe("PriceProvider Contract", () => {
    it("calculates tiered discounts and bulk volume pricing", async () => {
      const base = await provider.getPrice(ctx, { sku: "SKU-OIL-5L" });
      expect(base.unitPrice).toBe(850);
      expect(base.discountPercentage).toBe(0);
      expect(base.effectivePrice).toBe(850);

      // Gold tier (5%)
      const gold = await provider.getPrice(ctx, { sku: "SKU-OIL-5L", customerTier: "GOLD" });
      expect(gold.discountPercentage).toBe(5);
      expect(gold.effectivePrice).toBe(807.5);

      // Platinum tier (10%) + bulk volume >= 20 (+2%) = 12%
      const platinumBulk = await provider.getPrice(ctx, {
        sku: "SKU-OIL-5L",
        customerTier: "PLATINUM",
        quantity: 25,
      });
      expect(platinumBulk.discountPercentage).toBe(12);
      expect(platinumBulk.effectivePrice).toBe(748);
    });
  });

  describe("StockProvider Contract", () => {
    it("returns real-time stock levels and handles zero-inventory cases", async () => {
      const stock = await provider.getStock(ctx, { sku: "SKU-OIL-5L" });
      expect(stock.inStock).toBe(true);
      expect(stock.availableQuantity).toBe(450);
      expect(stock.reservedQuantity).toBe(24);

      const unknownStock = await provider.getStock(ctx, { sku: "UNKNOWN-SKU" });
      expect(unknownStock.inStock).toBe(false);
      expect(unknownStock.availableQuantity).toBe(0);
    });
  });

  describe("OrderProvider Contract & Simulation Triggers", () => {
    it("submits valid order with ACCEPTED status and mock flag", async () => {
      const result = await provider.submitOrder(ctx, {
        idempotencyKey: "field-sales:biz-test-01:dlr-test-01:ord-uuid-001",
        externalCustomerId: "CUST-DHK-001",
        dealershipId: "dlr-test-01",
        items: [{ sku: "SKU-OIL-5L", quantity: 5, unitPrice: 850 }],
        totalAmount: 4250,
        currency: "BDT",
      });

      expect(result.status).toBe("ACCEPTED");
      expect(result.isMock).toBe(true);
      expect(result.externalOrderId).toContain("ERP-ORD-MOCK-");
    });

    it("triggers simulated timeout error on CUST-SIM-TIMEOUT", async () => {
      await expect(
        provider.submitOrder(ctx, {
          idempotencyKey: "field-sales:biz-test-01:dlr-test-01:ord-sim-to",
          externalCustomerId: "CUST-SIM-TIMEOUT",
          dealershipId: "dlr-test-01",
          items: [{ sku: "SKU-OIL-5L", quantity: 1, unitPrice: 850 }],
          totalAmount: 850,
          currency: "BDT",
        })
      ).rejects.toThrowError(ERPIntegrationError);
    });

    it("triggers simulated unavailable error on CUST-SIM-UNAVAILABLE", async () => {
      await expect(
        provider.submitOrder(ctx, {
          idempotencyKey: "field-sales:biz-test-01:dlr-test-01:ord-sim-un",
          externalCustomerId: "CUST-SIM-UNAVAILABLE",
          dealershipId: "dlr-test-01",
          items: [{ sku: "SKU-OIL-5L", quantity: 1, unitPrice: 850 }],
          totalAmount: 850,
          currency: "BDT",
        })
      ).rejects.toThrowError(ERPIntegrationError);
    });

    it("handles simulated credit rejection and admin hold triggers", async () => {
      const reject = await provider.submitOrder(ctx, {
        idempotencyKey: "field-sales:biz-test-01:dlr-test-01:ord-sim-rej",
        externalCustomerId: "CUST-SIM-REJECT",
        dealershipId: "dlr-test-01",
        items: [{ sku: "SKU-OIL-5L", quantity: 1, unitPrice: 850 }],
        totalAmount: 850,
        currency: "BDT",
      });
      expect(reject.status).toBe("REJECTED");

      const hold = await provider.submitOrder(ctx, {
        idempotencyKey: "field-sales:biz-test-01:dlr-test-01:ord-sim-hold",
        externalCustomerId: "CUST-SIM-HOLD",
        dealershipId: "dlr-test-01",
        items: [{ sku: "SKU-OIL-5L", quantity: 1, unitPrice: 850 }],
        totalAmount: 850,
        currency: "BDT",
      });
      expect(hold.status).toBe("HELD_FOR_CREDIT");
    });
  });

  describe("Health Check Contract", () => {
    it("returns CONNECTED health status with measured latency and mock flag", async () => {
      const health = await provider.checkHealth(ctx);
      expect(health.status).toBe("CONNECTED");
      expect(health.isMock).toBe(true);
      expect(health.latencyMs).toBeGreaterThanOrEqual(1);
    });
  });
});
