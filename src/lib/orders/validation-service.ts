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
import {
  OrderItemDTO,
  OrderValidationResultDTO,
  PriceChangeDetail,
  StockShortageDetail,
} from "@/types/orders/order";
import { OrderItemInput } from "@/types/orders/schemas";
import { getAuthorizedBusinessId, roundCurrency } from "./mappers";

export interface ValidatedOrderContext {
  validation: OrderValidationResultDTO;
  dealership: DealershipDocument;
  erpCustomerId: string;
}

export class OrderValidationService {
  /**
   * Normalizes and merges duplicate SKUs while preserving expectedUnitPrice if supplied.
   */
  public static normalizeItems(items: OrderItemInput[]): OrderItemInput[] {
    const map = new Map<string, OrderItemInput>();
    for (const item of items) {
      const sku = item.sku.trim().toUpperCase();
      const existing = map.get(sku);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        map.set(sku, {
          sku,
          quantity: item.quantity,
          expectedUnitPrice: item.expectedUnitPrice,
        });
      }
    }
    return Array.from(map.values());
  }

  /**
   * Validates dealership authorization, active catalog products, authoritative ERP prices,
   * and real-time ERP stock availability.
   */
  public static async validateOrder(
    auth: AuthContext,
    dealershipId: string,
    rawItems: OrderItemInput[]
  ): Promise<ValidatedOrderContext> {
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
        message: `Dealership '${dealership.name}' is currently ${dealership.status} and cannot place orders.`,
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

    const productMap = new Map<string, ProductDocument>();
    for (const doc of productDocs) {
      productMap.set(doc.sku.toUpperCase(), doc);
    }

    const errors: string[] = [];
    for (const item of items) {
      const prod = productMap.get(item.sku);
      if (!prod) {
        errors.push(`Product SKU '${item.sku}' does not exist in the organization catalog.`);
      } else if (prod.dealershipId && prod.dealershipId !== dealershipId) {
        errors.push(`Product '${prod.name}' (${item.sku}) does not belong to dealership '${dealershipId}'.`);
      } else if (!prod.isActive) {
        errors.push(`Product '${prod.name}' (${item.sku}) is inactive and cannot be ordered.`);
      }
    }

    if (errors.length > 0) {
      throw new ERPIntegrationError({
        message: errors[0],
        category: "VALIDATION_ERROR",
        statusCode: 400,
        isTransient: false,
        details: { errors },
      });
    }

    // Fetch authoritative prices and stock from ERP Provider under Circuit Breaker
    const provider = await ERPService.getProvider(businessId, dealershipId);
    const breaker = circuitBreakerRegistry.getBreaker(businessId, provider.providerType);
    const ctx: ERPRequestContext = {
      businessId,
      dealershipId,
      correlationId: `val-${crypto.randomUUID()}`,
    };

    const [prices, stocks] = await Promise.all([
      breaker.execute(() =>
        provider.getBulkPrices(
          ctx,
          items.map((i) => ({ sku: i.sku, quantity: i.quantity }))
        )
      ),
      breaker.execute(() =>
        provider.getBulkStock(
          ctx,
          items.map((i) => ({ sku: i.sku }))
        )
      ),
    ]);

    const priceMap = new Map(prices.map((p) => [p.sku.toUpperCase(), p]));
    const stockMap = new Map(stocks.map((s) => [s.sku.toUpperCase(), s]));

    const validatedItems: OrderItemDTO[] = [];
    const priceChanges: PriceChangeDetail[] = [];
    const stockShortages: StockShortageDetail[] = [];

    let totalQuantity = 0;
    let subtotal = 0;
    let totalDiscount = 0;
    let grandTotal = 0;
    let currency = "BDT";

    for (const item of items) {
      const prod = productMap.get(item.sku)!;
      const price = priceMap.get(item.sku);
      const stock = stockMap.get(item.sku);

      if (!price) {
        errors.push(`Authoritative ERP price unavailable for SKU '${item.sku}'.`);
        continue;
      }

      currency = price.currency || prod.currency || "BDT";
      const lineSubtotal = roundCurrency(price.unitPrice * item.quantity);
      const lineTotal = roundCurrency(price.effectivePrice * item.quantity);
      const discountAmount = roundCurrency(Math.max(0, lineSubtotal - lineTotal));

      if (
        item.expectedUnitPrice !== undefined &&
        Math.abs(item.expectedUnitPrice - price.effectivePrice) > 0.01
      ) {
        priceChanges.push({
          sku: prod.sku,
          productName: prod.name,
          expectedUnitPrice: item.expectedUnitPrice,
          authoritativeUnitPrice: price.effectivePrice,
        });
      }

      const availableQty = stock?.availableQuantity ?? 0;
      if (!stock || !stock.inStock || availableQty < item.quantity) {
        stockShortages.push({
          sku: prod.sku,
          productName: prod.name,
          requestedQuantity: item.quantity,
          availableQuantity: availableQty,
        });
        errors.push(
          `Insufficient stock for ${prod.name} (${prod.sku}): requested ${item.quantity}, available ${availableQty}.`
        );
      }

      validatedItems.push({
        productId: prod._id.toString(),
        erpProductId: prod.erpProductId,
        sku: prod.sku,
        name: prod.name,
        unit: prod.unit,
        quantity: item.quantity,
        unitPrice: price.unitPrice,
        discountPercentage: price.discountPercentage || 0,
        discountAmount,
        lineSubtotal,
        lineTotal,
      });

      totalQuantity += item.quantity;
      subtotal = roundCurrency(subtotal + lineSubtotal);
      totalDiscount = roundCurrency(totalDiscount + discountAmount);
      grandTotal = roundCurrency(grandTotal + lineTotal);
    }

    const valid = errors.length === 0 && priceChanges.length === 0 && stockShortages.length === 0;
    const erpCustomerId = dealership.erpDealershipCode || dealership.code || dealership.dealershipId;

    return {
      validation: {
        valid,
        dealershipId: dealership.dealershipId,
        dealershipName: dealership.name,
        items: validatedItems,
        totalQuantity,
        subtotal,
        totalDiscount,
        grandTotal,
        currency,
        priceChanges,
        stockShortages,
        errors,
      },
      dealership,
      erpCustomerId,
    };
  }
}
