import crypto from "crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole } from "@/lib/auth/authorization";
import { Order, OrderDocument } from "@/models/order";
import { Dealership } from "@/models/dealership";
import { IdempotencyService } from "@/lib/erp/idempotency-service";
import { ERPIntegrationError } from "@/types/erp/errors";
import {
  OrderDTO,
  OrderListResponseDTO,
  OrderSummaryDTO,
  OrderValidationResultDTO,
} from "@/types/orders/order";
import { CreateOrderInput, OrderQueryInput, ValidateOrderCartInput } from "@/types/orders/schemas";
import {
  buildOrderScopeFilter,
  generateOrderNumber,
  getAuthorizedBusinessId,
  toOrderDTO,
} from "./mappers";
import { OrderValidationService } from "./validation-service";
import { dispatchOrderToERP } from "./erp-dispatch";
import { AuditService } from "@/lib/audit/audit-service";
import { notifyOrderEvent } from "@/lib/notifications/notification-events";

export interface CreateOrderResult {
  order: OrderDTO;
  isIdempotentReplay: boolean;
  httpStatus: number;
}

export class OrderService {
  public static async validateOrderPreview(
    auth: AuthContext,
    input: ValidateOrderCartInput
  ): Promise<OrderValidationResultDTO> {
    const { validation } = await OrderValidationService.validateOrder(
      auth,
      input.dealershipId,
      input.items
    );
    return validation;
  }

  public static async createAndSubmitOrder(
    auth: AuthContext,
    input: CreateOrderInput
  ): Promise<CreateOrderResult> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const businessId = getAuthorizedBusinessId(auth);
    const normalizedItems = OrderValidationService.normalizeItems(input.items);
    const idempotencyKey =
      input.idempotencyKey ||
      `field-sales:${businessId}:${input.dealershipId}:${crypto.randomUUID()}`;

    const canonicalPayload = {
      dealershipId: input.dealershipId,
      items: normalizedItems.map((i) => ({ sku: i.sku, quantity: i.quantity })),
      notes: input.notes || "",
    };

    const idemResult = await IdempotencyService.beginRequest<OrderDTO>({
      key: idempotencyKey,
      businessId,
      dealershipId: input.dealershipId,
      payload: canonicalPayload,
    });

    if (idemResult.isCached && idemResult.cachedResponse) {
      const existingOrder = await Order.findOne({ businessId, idempotencyKey });
      return {
        order: existingOrder ? toOrderDTO(existingOrder) : idemResult.cachedResponse,
        isIdempotentReplay: true,
        httpStatus: 200,
      };
    }

    let orderDoc: OrderDocument | null = null;
    let dispatched = false;

    try {
      const { validation, dealership, erpCustomerId } =
        await OrderValidationService.validateOrder(auth, input.dealershipId, normalizedItems);

      if (validation.stockShortages.length > 0 || validation.errors.length > 0) {
        throw new ERPIntegrationError({
          message: validation.errors[0] || "Order stock or product validation failed.",
          category: "VALIDATION_ERROR",
          statusCode: 400,
          isTransient: false,
          details: validation,
        });
      }

      const totalChanged =
        input.expectedTotalAmount !== undefined &&
        Math.abs(input.expectedTotalAmount - validation.grandTotal) > 0.01;

      if ((validation.priceChanges.length > 0 || totalChanged) && !input.confirmPriceUpdate) {
        throw new ERPIntegrationError({
          message:
            "Authoritative ERP prices have changed since your cart was prepared. Please review updated prices.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: false,
          details: { code: "PRICE_CHANGED", validation },
        });
      }

      const existingOrder = await Order.findOne({ businessId, idempotencyKey });
      if (existingOrder) {
        if (
          existingOrder.erpSyncStatus === "ACCEPTED" ||
          existingOrder.erpSyncStatus === "HELD_FOR_CREDIT"
        ) {
          const existingDto = toOrderDTO(existingOrder);
          await IdempotencyService.completeRequest(
            idempotencyKey,
            existingDto as unknown as Record<string, unknown>
          );
          return {
            order: existingDto,
            isIdempotentReplay: true,
            httpStatus: 200,
          };
        }

        existingOrder.erpCustomerId = erpCustomerId;
        await existingOrder.save();
        orderDoc = existingOrder;
      } else {
        const now = new Date();
        orderDoc = await Order.create({
          orderNumber: generateOrderNumber(),
          businessId,
          dealershipId: dealership.dealershipId,
          dealershipName: dealership.name,
          dealershipCode: dealership.code,
          erpCustomerId,
          salesRepId: auth.user.id,
          salesRepName: auth.user.name,
          idempotencyKey,
          source: input.source || "WEB_PORTAL",
          items: validation.items,
          totalQuantity: validation.totalQuantity,
          subtotal: validation.subtotal,
          totalDiscount: validation.totalDiscount,
          grandTotal: validation.grandTotal,
          currency: validation.currency,
          status: "PENDING_ERP",
          erpSyncStatus: "PENDING",
          notes: input.notes,
          isMock: true,
          submittedAt: now,
          timeline: [
            {
              status: "SUBMITTED",
              erpSyncStatus: "PENDING",
              message: "Order validated and queued for Mother Company ERP submission.",
              timestamp: now.toISOString(),
              actorId: auth.user.id,
            },
          ],
        });
      }

      const updatedOrder = await dispatchOrderToERP(orderDoc, auth.user.id);
      dispatched = true;
      void AuditService.recordSafely({
        businessId,
        dealershipId: updatedOrder.dealershipId,
        actorUserId: auth.user.id,
        actorName: auth.user.name,
        actorRole: auth.role,
        eventCategory: "ORDERS",
        action: "ORDER_CREATED",
        resourceType: "ORDER",
        resourceId: updatedOrder.orderNumber,
        description: `Regular order ${updatedOrder.orderNumber} created (${updatedOrder.status}).`,
        afterSnapshot: {
          orderNumber: updatedOrder.orderNumber,
          status: updatedOrder.status,
          grandTotal: updatedOrder.grandTotal,
        },
      });
      void notifyOrderEvent({
        businessId,
        dealershipId: updatedOrder.dealershipId,
        orderNumber: updatedOrder.orderNumber,
        salesRepId: updatedOrder.salesRepId,
        eventType: updatedOrder.status === "ERP_ACCEPTED" ? "ORDER_ERP_ACCEPTED" : "ORDER_SUBMITTED",
        title: `Order ${updatedOrder.orderNumber}`,
        message: `Order ${updatedOrder.orderNumber} status: ${updatedOrder.status}.`,
      });
      return {
        order: toOrderDTO(updatedOrder),
        isIdempotentReplay: Boolean(existingOrder),
        httpStatus: existingOrder ? 200 : 201,
      };
    } catch (err: unknown) {
      if (!dispatched) {
        await IdempotencyService.failRequest(
          idempotencyKey,
          err instanceof Error ? err.message : String(err)
        );
      }
      throw err;
    }
  }

  public static async listOrders(
    auth: AuthContext,
    query: OrderQueryInput
  ): Promise<OrderListResponseDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const baseScope = buildOrderScopeFilter(auth, query.dealershipId);
    const andClauses: Record<string, unknown>[] = [baseScope];

    if (query.status && query.status !== "ALL") {
      andClauses.push({ status: query.status });
    }
    if (query.search && query.search.trim().length > 0) {
      const safe = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safe, "i");
      andClauses.push({
        $or: [{ orderNumber: regex }, { erpOrderId: regex }, { dealershipName: regex }],
      });
    }
    if (query.fromDate || query.toDate) {
      const dateRange: Record<string, Date> = {};
      if (query.fromDate) dateRange.$gte = new Date(query.fromDate);
      if (query.toDate) dateRange.$lte = new Date(query.toDate);
      andClauses.push({ submittedAt: dateRange });
    }

    const filter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter)
        .select("-erpResponseMetadata")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      success: true,
      data: (docs as OrderDocument[]).map(toOrderDTO),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  public static async getOrderById(auth: AuthContext, idOrNumber: string): Promise<OrderDTO | null> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildOrderScopeFilter(auth);
    const orClauses: Record<string, unknown>[] = [{ orderNumber: idOrNumber.trim() }];
    if (mongoose.Types.ObjectId.isValid(idOrNumber)) {
      orClauses.push({ _id: idOrNumber });
    }

    const doc = (await Order.findOne({ $and: [scope, { $or: orClauses }] }).lean()) as
      | OrderDocument
      | null;
    return doc ? toOrderDTO(doc) : null;
  }

  public static async retryOrderSubmission(auth: AuthContext, idOrNumber: string): Promise<OrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildOrderScopeFilter(auth);
    const orClauses: Record<string, unknown>[] = [{ orderNumber: idOrNumber.trim() }];
    if (mongoose.Types.ObjectId.isValid(idOrNumber)) {
      orClauses.push({ _id: idOrNumber });
    }

    const orderDoc = await Order.findOne({ $and: [scope, { $or: orClauses }] });
    if (!orderDoc) {
      throw new ERPIntegrationError({
        message: `Order '${idOrNumber}' not found in your authorized scope.`,
        category: "VALIDATION_ERROR",
        statusCode: 404,
        isTransient: false,
      });
    }

    if (
      orderDoc.status === "ERP_ACCEPTED" ||
      orderDoc.status === "ERP_REJECTED" ||
      orderDoc.status === "HELD_FOR_CREDIT"
    ) {
      throw new ERPIntegrationError({
        message: `Order '${orderDoc.orderNumber}' is already finalized (${orderDoc.status}) and cannot be retried.`,
        category: "CONFLICT",
        statusCode: 409,
        isTransient: false,
      });
    }

    const canonicalPayload = {
      dealershipId: orderDoc.dealershipId,
      items: orderDoc.items.map((i) => ({ sku: i.sku, quantity: i.quantity })),
      notes: orderDoc.notes || "",
    };

    const idemResult = await IdempotencyService.beginRequest<OrderDTO>({
      key: orderDoc.idempotencyKey,
      businessId: orderDoc.businessId,
      dealershipId: orderDoc.dealershipId,
      payload: canonicalPayload,
    });

    if (idemResult.isCached && idemResult.cachedResponse) {
      const refreshed = await Order.findById(orderDoc._id);
      return refreshed ? toOrderDTO(refreshed) : idemResult.cachedResponse;
    }

    try {
      const dealership = (await Dealership.findOne({
        dealershipId: orderDoc.dealershipId,
        businessId: orderDoc.businessId,
      }).lean()) as { erpDealershipCode?: string; code?: string; dealershipId: string } | null;

      if (dealership) {
        const resolvedErpCustomerId =
          dealership.erpDealershipCode || dealership.code || dealership.dealershipId;
        if (resolvedErpCustomerId && orderDoc.erpCustomerId !== resolvedErpCustomerId) {
          orderDoc.erpCustomerId = resolvedErpCustomerId;
          await orderDoc.save();
        }
      }

      const updated = await dispatchOrderToERP(orderDoc, auth.user.id);
      return toOrderDTO(updated);
    } catch (err: unknown) {
      await IdempotencyService.failRequest(
        orderDoc.idempotencyKey,
        err instanceof Error ? err.message : String(err)
      );
      throw err;
    }
  }

  public static async getOrderSummary(auth: AuthContext): Promise<OrderSummaryDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const scope = buildOrderScopeFilter(auth);
    const agg = await Order.aggregate<{ _id: string; count: number; totalValue: number }>([
      { $match: scope },
      { $group: { _id: "$status", count: { $sum: 1 }, totalValue: { $sum: "$grandTotal" } } },
    ]);

    const summary: OrderSummaryDTO = {
      totalOrders: 0,
      acceptedCount: 0,
      pendingCount: 0,
      rejectedOrHeldCount: 0,
      failedCount: 0,
      totalValue: 0,
      currency: "BDT",
    };

    for (const row of agg) {
      summary.totalOrders += row.count;
      summary.totalValue += row.totalValue;
      if (row._id === "ERP_ACCEPTED") summary.acceptedCount += row.count;
      else if (row._id === "PENDING_ERP" || row._id === "SUBMITTED") summary.pendingCount += row.count;
      else if (row._id === "ERP_REJECTED" || row._id === "HELD_FOR_CREDIT")
        summary.rejectedOrHeldCount += row.count;
      else if (row._id === "FAILED") summary.failedCount += row.count;
    }

    return summary;
  }
}
