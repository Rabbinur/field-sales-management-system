import { describe, it, expect, vi, beforeEach } from "vitest";
import { isTransientErpFailure, getErpOperationalStatus } from "@/lib/custom-orders/degraded-detector";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import { retryCustomOrderValidation } from "@/lib/custom-orders/retry-service";
import { CustomOrder } from "@/models/custom-order";
import { Dealership } from "@/models/dealership";
import { ERPService } from "@/lib/erp/erp-service";
import { OutboxService } from "@/lib/erp/outbox-service";
import { IdempotencyService } from "@/lib/erp/idempotency-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { MockERPProvider } from "@/lib/erp/providers/mock-erp-provider";
import { ERPIntegrationError } from "@/types/erp/errors";
import { AuthContext } from "@/types/auth";

vi.mock("@/lib/db", () => ({
  connectDB: vi.fn().mockResolvedValue(true),
}));

const srAuth: AuthContext = {
  user: { id: "usr-sr-1", name: "Tanvir SR", email: "sr@hub.test", status: "ACTIVE" },
  membership: {
    id: "mem-sr-1",
    businessId: "biz-deg",
    dealershipId: "dlr-1",
    allowedDealershipIds: ["dlr-1"],
    permissions: ["orders:create"],
    role: "SALES_REPRESENTATIVE",
  },
  role: "SALES_REPRESENTATIVE",
  sessionId: "sess-1",
};

describe("Phase 9: Degraded Mode Detection, Safe Local Capture & Recovery", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    circuitBreakerRegistry.getBreaker("biz-deg", "MOCK").reset();
  });

  describe("isTransientErpFailure classification", () => {
    it("classifies transient ERP and network failures as degraded-eligible", () => {
      expect(
        isTransientErpFailure(new ERPIntegrationError({ message: "Timeout", category: "TIMEOUT" }))
      ).toBe(true);
      expect(
        isTransientErpFailure(
          new ERPIntegrationError({ message: "Down", category: "PROVIDER_UNAVAILABLE" })
        )
      ).toBe(true);
      expect(
        isTransientErpFailure(new ERPIntegrationError({ message: "Open", category: "CIRCUIT_OPEN" }))
      ).toBe(true);
      expect(isTransientErpFailure(new Error("connect ECONNREFUSED 127.0.0.1:9000"))).toBe(true);
    });

    it("does NOT misclassify validation, auth, or conflict errors as transient", () => {
      expect(
        isTransientErpFailure(
          new ERPIntegrationError({ message: "Invalid SKU", category: "VALIDATION_ERROR" })
        )
      ).toBe(false);
      expect(
        isTransientErpFailure(
          new ERPIntegrationError({ message: "Unauthorized", category: "AUTHENTICATION_ERROR" })
        )
      ).toBe(false);
      expect(
        isTransientErpFailure(new ERPIntegrationError({ message: "Conflict", category: "CONFLICT" }))
      ).toBe(false);
    });
  });

  describe("getErpOperationalStatus", () => {
    it("returns AVAILABLE when MockERPProvider is healthy and hides credentials", async () => {
      vi.spyOn(ERPService, "getConfig").mockResolvedValue({
        businessId: "biz-deg",
        dealershipId: "dlr-1",
        providerType: "MOCK",
        baseUrl: "https://secret-internal",
        isMock: true,
        hasCredentials: true,
      } as any);
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

      const status = await getErpOperationalStatus("biz-deg", "dlr-1");
      expect(status.operationalState).toBe("AVAILABLE");
      expect(status.supportsCustomOrders).toBe(false);
      expect(JSON.stringify(status)).not.toContain("secret-internal");
    });

    it("returns UNAVAILABLE when provider times out", async () => {
      vi.spyOn(ERPService, "getConfig").mockResolvedValue({
        businessId: "biz-deg",
        dealershipId: "dlr-1",
        providerType: "MOCK",
        isMock: true,
      } as any);
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(
        new MockERPProvider({ latencyMs: 0, simulateTimeout: true })
      );

      const status = await getErpOperationalStatus("biz-deg", "dlr-1");
      expect(status.operationalState).toBe("UNAVAILABLE");
    });
  });

  describe("Safe Local Capture & Retry Recovery", () => {
    it("captures custom order locally in degraded mode when ERP is unavailable without fabricating acceptance", async () => {
      vi.spyOn(CustomOrder, "findOne").mockResolvedValue(null);
      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          dealershipId: "dlr-1",
          businessId: "biz-deg",
          name: "Dhaka Hub",
          code: "DHK-01",
          status: "ACTIVE",
        }),
      } as any);
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(
        new MockERPProvider({ latencyMs: 0, simulateUnavailable: true })
      );
      const enqueueSpy = vi.spyOn(OutboxService, "enqueueEvent").mockResolvedValue({} as any);
      vi.spyOn(CustomOrder, "create").mockImplementation(async (doc: any) => ({
        _id: "cus-deg-1",
        ...doc,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      const res = await CustomOrderService.createCustomOrder(srAuth, {
        dealershipId: "dlr-1",
        title: "Custom 50kg Rice Sack",
        description: "Bulk export grade packaging",
        specifications: "50kg laminated polypropylene bag",
        referenceSku: "SKU-RICE-25KG",
        requestedQuantity: 20,
        unit: "Sack",
        validateWithErp: true,
        submitImmediately: true,
        source: "SR_MOBILE",
      });

      expect(res.httpStatus).toBe(201);
      expect(res.customOrder.degradedModeCaptured).toBe(true);
      expect(res.customOrder.validationCertainty).toBe("ERP_VALIDATION_PENDING");
      expect(res.customOrder.erpSyncStatus).toBe("DEGRADED_PENDING");
      expect(res.customOrder.status).toBe("PENDING_ERP");
      expect(res.customOrder.confirmedUnitPrice).toBeNull();
      expect(enqueueSpy).toHaveBeenCalled();
    });

    it("does NOT capture permanent VALIDATION_ERROR as degraded mode", async () => {
      vi.spyOn(CustomOrder, "findOne").mockResolvedValue(null);
      vi.spyOn(Dealership, "findOne").mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          dealershipId: "dlr-1",
          businessId: "biz-deg",
          name: "Dhaka Hub",
          code: "DHK-01",
          status: "ACTIVE",
        }),
      } as any);
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

      await expect(
        CustomOrderService.createCustomOrder(srAuth, {
          dealershipId: "dlr-1",
          title: "Invalid Ref",
          description: "Invalid SKU test",
          specifications: "Spec A",
          referenceSku: "INVALID-SKU-999",
          requestedQuantity: 5,
          unit: "Box",
          validateWithErp: true,
          submitImmediately: true,
          source: "WEB_PORTAL",
        })
      ).rejects.toThrow("not recognized by ERP price master");
    });

    it("retries degraded validation and transitions to UNDER_REVIEW when ERP recovers", async () => {
      const mockDoc: any = {
        _id: "cus-deg-1",
        customOrderNumber: "CUS-20261202-AAA111",
        businessId: "biz-deg",
        dealershipId: "dlr-1",
        dealershipName: "Dhaka Hub",
        dealershipCode: "DHK-01",
        createdBy: "usr-sr-1",
        createdByName: "Tanvir SR",
        referenceSku: "SKU-OIL-5L",
        requestedQuantity: 10,
        unit: "Bottle",
        status: "PENDING_ERP",
        validationCertainty: "ERP_VALIDATION_PENDING",
        erpSyncStatus: "DEGRADED_PENDING",
        degradedModeCaptured: true,
        retryCount: 0,
        statusHistory: [],
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(CustomOrder, "findOne").mockResolvedValue(mockDoc);
      vi.spyOn(IdempotencyService, "beginRequest").mockResolvedValue({ isCached: false });
      vi.spyOn(ERPService, "getProvider").mockResolvedValue(new MockERPProvider({ latencyMs: 0 }));

      const updated = await retryCustomOrderValidation(srAuth, "cus-deg-1");
      expect(updated.validationCertainty).toBe("ERP_VALIDATED");
      expect(updated.status).toBe("UNDER_REVIEW");
      expect(updated.erpSyncStatus).toBe("UNSUPPORTED_CAPABILITY");
      expect(updated.estimatedUnitPrice).toBe(850);
    });
  });
});
