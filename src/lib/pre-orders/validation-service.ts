import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole, requireDealershipAccess } from "@/lib/auth/authorization";
import { Dealership, DealershipDocument } from "@/models/dealership";
import { Product, ProductDocument } from "@/models/product";
import { ERPService } from "@/lib/erp/erp-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { ERPRequestContext } from "@/types/erp/contracts";
import { ERPIntegrationError } from "@/types/erp/errors";
import { getAuthorizedBusinessId, roundCurrency } from "@/lib/orders/mappers";
import { PreOrderItemDTO } from "@/types/pre-orders/pre-order";
import { PreOrderItemInput } from "@/types/pre-orders/schemas";

export interface ValidatedPreOrderData {
  dealership: DealershipDocument;
  items: PreOrderItemDTO[];
  totalQuantity: number;
  subtotal: number;
  totalDiscount: number;
  totalAmount: number;
  currency: string;
}

export class PreOrderValidationService {
  public static normalizeItems(items: PreOrderItemInput[]): PreOrderItemInput[] {
    const map = new Map<string, PreOrderItemInput>();
    for (const item of items) {
      const sku = item.sku.trim().toUpperCase();
      const existing = map.get(sku);
      if (existing) {
        existing.requestedQuantity += item.requestedQuantity;
      } else {
        map.set(sku, { sku, requestedQuantity: item.requestedQuantity });
      }
    }
    return Array.from(map.values());
  }

  /**
   * Validates dealership authorization, active catalog products, and authoritative ERP pricing.
   * Note: Pre-orders represent advance demand for unavailable/replenishment items,
   * so current stock insufficiency does NOT block pre-order creation.
   */
  public static async validateItems(
    auth: AuthContext,
    dealershipId: string,
    rawItems: PreOrderItemInput[]
  ): Promise<ValidatedPreOrderData> {
    await connectDB();

    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    requireDealershipAccess(auth, dealershipId);

    const businessId = getAuthorizedBusinessId(auth);

    const dealership = (await Dealership.findOne({
      dealershipId,
      businessId,
    }).lean()) as DealershipDocument | null;

    if (!dealership) {
      throw new ERPIntegrationError({
        message: `Dealership '${dealershipId}' was not found in your organization.`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }

    if (dealership.status !== "ACTIVE") {
      throw new ERPIntegrationError({
        message: `Dealership '${dealership.name}' is currently ${dealership.status} and cannot create pre-orders.`,
        category: "VALIDATION_ERROR",
        statusCode: 400,
        isTransient: false,
      });
    }

    const items = this.normalizeItems(rawItems);
    const skus = items.map((i) => i.sku);

    const productDocs = (await Product.find({
      businessId,
      sku: { $in: skus },
    }).lean()) as ProductDocument[];

    const productMap = new Map(productDocs.map((d) => [d.sku.toUpperCase(), d]));

    for (const item of items) {
      const prod = productMap.get(item.sku);
      if (!prod) {
        throw new ERPIntegrationError({
          message: `Product SKU '${item.sku}' does not exist in the organization catalog.`,
          category: "VALIDATION_ERROR",
          statusCode: 400,
          isTransient: false,
        });
      }
      if (!prod.isActive) {
        throw new ERPIntegrationError({
          message: `Product '${prod.name}' (${item.sku}) is inactive and cannot be pre-ordered.`,
          category: "VALIDATION_ERROR",
          statusCode: 400,
          isTransient: false,
        });
      }
    }

    const provider = await ERPService.getProvider(businessId, dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId,
      dealershipId,
      correlationId: `preval-${crypto.randomUUID()}`,
    };

    const prices = await breaker.execute(() =>
      provider.getBulkPrices(
        ctx,
        items.map((i) => ({ sku: i.sku, quantity: i.requestedQuantity }))
      )
    );
    const priceMap = new Map(prices.map((p) => [p.sku.toUpperCase(), p]));

    const validatedItems: PreOrderItemDTO[] = [];
    let totalQuantity = 0;
    let subtotal = 0;
    let totalDiscount = 0;
    let totalAmount = 0;
    let currency = "BDT";

    for (const item of items) {
      const prod = productMap.get(item.sku)!;
      const price = priceMap.get(item.sku);
      const unitPrice = price ? price.unitPrice : prod.basePrice;
      const effectivePrice = price ? price.effectivePrice : prod.basePrice;
      const discountPercentage = price ? price.discountPercentage || 0 : 0;
      currency = price?.currency || prod.currency || "BDT";

      const lineSubtotal = roundCurrency(unitPrice * item.requestedQuantity);
      const lineTotal = roundCurrency(effectivePrice * item.requestedQuantity);
      const discountAmount = roundCurrency(Math.max(0, lineSubtotal - lineTotal));

      validatedItems.push({
        productId: prod._id.toString(),
        erpProductId: prod.erpProductId,
        sku: prod.sku,
        productName: prod.name,
        unit: prod.unit,
        requestedQuantity: item.requestedQuantity,
        unitPrice,
        discountPercentage,
        discountAmount,
        lineSubtotal,
        lineTotal,
      });

      totalQuantity += item.requestedQuantity;
      subtotal = roundCurrency(subtotal + lineSubtotal);
      totalDiscount = roundCurrency(totalDiscount + discountAmount);
      totalAmount = roundCurrency(totalAmount + lineTotal);
    }

    return {
      dealership,
      items: validatedItems,
      totalQuantity,
      subtotal,
      totalDiscount,
      totalAmount,
      currency,
    };
  }
}
