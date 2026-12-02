import { Outlet } from "@/models";
import { VisitCreationService } from "@/lib/field-operations/visit-creation";
import { VisitExecutionService } from "@/lib/field-operations/visit-execution";
import { OutletService } from "@/lib/field-operations/outlet-service";
import { OrderService } from "@/lib/orders/order-service";
import { OrderValidationService } from "@/lib/orders/validation-service";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import { resolveTenantScope } from "@/lib/auth/tenant";
import type { AuthContext } from "@/types/auth";
import type { ConflictType, PushOperationInput, PushOutcomeCode } from "@/types/offline";

export interface PushHandlerOutcome {
  operationId: string;
  outcome: PushOutcomeCode;
  conflictType?: ConflictType;
  message: string;
  serverAck?: Record<string, unknown>;
  serverSnapshot?: Record<string, unknown>;
}

export async function executeSyncOperation(
  auth: AuthContext,
  op: PushOperationInput,
  visitIdMap: Map<string, string>
): Promise<PushHandlerOutcome> {
  const scope = resolveTenantScope(auth);
  const allowedDealershipIds = auth.membership.allowedDealershipIds || [];
  const dealershipId = auth.membership.dealershipId || allowedDealershipIds[0] || "";
  const p = op.payload;

  if (op.operationType === "CREATE_VISIT") {
    const created = await VisitCreationService.createVisit(auth, {
      outletId: String(p.outletId || ""),
      dealershipId,
      srId: auth.user.id,
      beatId: typeof p.beatId === "string" && p.beatId ? p.beatId : undefined,
      routeId: typeof p.routeId === "string" && p.routeId ? p.routeId : undefined,
      plannedDate: String(p.plannedDate || new Date().toISOString().slice(0, 10)),
      notes: typeof p.notes === "string" ? p.notes : "",
    });
    visitIdMap.set(op.entityId, created.visitId);
    return {
      operationId: op.operationId,
      outcome: "ACCEPTED",
      message: "Visit created on server.",
      serverAck: { visitId: created.visitId, clientVisitId: op.entityId },
    };
  }

  if (op.operationType === "CHECK_IN") {
    const targetVisitId = visitIdMap.get(op.entityId) || String(p.visitId || op.entityId);
    const updated = await VisitExecutionService.checkIn(auth, targetVisitId, {
      latitude: typeof p.latitude === "number" ? p.latitude : undefined,
      longitude: typeof p.longitude === "number" ? p.longitude : undefined,
      accuracy: typeof p.accuracy === "number" ? p.accuracy : undefined,
    });
    return {
      operationId: op.operationId,
      outcome: "ACCEPTED",
      message: "Check-in synchronized.",
      serverAck: { visitId: updated.visitId, status: updated.status },
    };
  }

  if (op.operationType === "CHECK_OUT") {
    const targetVisitId = visitIdMap.get(op.entityId) || String(p.visitId || op.entityId);
    const updated = await VisitExecutionService.checkOut(auth, targetVisitId, {
      outcome: (p.outcome as "ORDER_COLLECTED" | "NO_ORDER" | "OUTLET_CLOSED" | "FOLLOW_UP_REQUIRED" | "INQUIRY" | "OTHER") || "OTHER",
      notes: typeof p.notes === "string" ? p.notes : undefined,
    });
    return {
      operationId: op.operationId,
      outcome: "ACCEPTED",
      message: "Check-out synchronized.",
      serverAck: { visitId: updated.visitId, status: updated.status },
    };
  }

  if (op.operationType === "UPDATE_OUTLET") {
    const existingOutlet = await Outlet.findOne({
      outletId: op.entityId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    }).lean();

    if (!existingOutlet) {
      return {
        operationId: op.operationId,
        outcome: "CONFLICT",
        conflictType: "ENTITY_DELETED_OR_INACTIVE",
        message: "Outlet no longer exists in your territory.",
      };
    }

    const expectedUpdatedAt = typeof p.expectedUpdatedAt === "string" ? p.expectedUpdatedAt : "";
    const serverUpdatedAt = existingOutlet.updatedAt ? new Date(existingOutlet.updatedAt).toISOString() : "";
    if (expectedUpdatedAt && serverUpdatedAt && serverUpdatedAt > expectedUpdatedAt) {
      return {
        operationId: op.operationId,
        outcome: "CONFLICT",
        conflictType: "STALE_SERVER_SNAPSHOT",
        message: "Outlet was modified on the server after your offline snapshot.",
        serverSnapshot: {
          outletId: existingOutlet.outletId,
          name: existingOutlet.name,
          phone: existingOutlet.phone,
          updatedAt: serverUpdatedAt,
        },
      };
    }

    const updated = await OutletService.updateOutlet(auth, op.entityId, {
      phone: typeof p.phone === "string" ? p.phone : undefined,
      ownerName: typeof p.ownerName === "string" ? p.ownerName : undefined,
      address: typeof p.address === "string" ? p.address : undefined,
    });
    return {
      operationId: op.operationId,
      outcome: "ACCEPTED",
      message: "Outlet updated.",
      serverAck: { outletId: updated.outletId, updatedAt: updated.updatedAt },
    };
  }

  if (op.operationType === "CAPTURE_REGULAR_ORDER") {
    const rawItems = Array.isArray(p.items) ? (p.items as Array<{ sku: string; quantity: number }>) : [];
    const { validation } = await OrderValidationService.validateOrder(auth, dealershipId, rawItems);
    if (!validation.valid || validation.stockShortages.length > 0) {
      return {
        operationId: op.operationId,
        outcome: "CONFLICT",
        conflictType: "PRODUCT_UNAVAILABLE",
        message: validation.errors[0] || "One or more products are unavailable or short on stock.",
        serverSnapshot: { items: validation.items, stockShortages: validation.stockShortages },
      };
    }

    const expectedSubtotal = typeof p.expectedSubtotal === "number" ? p.expectedSubtotal : null;
    if (!p.confirmPriceChange && expectedSubtotal !== null && Math.abs(validation.subtotal - expectedSubtotal) > 0.01) {
      return {
        operationId: op.operationId,
        outcome: "CONFLICT",
        conflictType: "ORDER_PRICE_CHANGED",
        message: `Authoritative price changed from ${expectedSubtotal.toFixed(2)} to ${validation.subtotal.toFixed(2)}. Confirmation required.`,
        serverSnapshot: {
          expectedSubtotal,
          authoritativeSubtotal: validation.subtotal,
          items: validation.items,
        },
      };
    }

    const result = await OrderService.createAndSubmitOrder(auth, {
      dealershipId,
      source: "SR_MOBILE",
      items: rawItems,
      confirmPriceUpdate: Boolean(p.confirmPriceChange),
      notes: typeof p.notes === "string" ? p.notes : undefined,
      idempotencyKey: op.idempotencyKey,
    });

    return {
      operationId: op.operationId,
      outcome: result.isIdempotentReplay ? "ALREADY_PROCESSED" : "ACCEPTED",
      message: "Regular order synchronized with authoritative server validation.",
      serverAck: { orderNumber: result.order.orderNumber, orderId: result.order.id },
    };
  }

  if (op.operationType === "CAPTURE_PRE_ORDER_DRAFT") {
    const rawItems = Array.isArray(p.items) ? (p.items as Array<{ sku: string; quantity: number }>) : [];
    const result = await PreOrderService.createPreOrder(auth, {
      dealershipId,
      items: rawItems.map((i) => ({ sku: i.sku, requestedQuantity: i.quantity })),
      notes: typeof p.notes === "string" ? p.notes : undefined,
      submitImmediately: Boolean(p.submitImmediately),
      idempotencyKey: op.idempotencyKey,
      source: "SR_MOBILE",
    });
    return {
      operationId: op.operationId,
      outcome: result.isDuplicateReplay ? "ALREADY_PROCESSED" : "ACCEPTED",
      message: "Pre-order draft synchronized.",
      serverAck: { preOrderNumber: result.preOrder.preOrderNumber },
    };
  }

  const customResult = await CustomOrderService.createCustomOrder(auth, {
    dealershipId,
    title: String(p.title || "Offline Custom Request"),
    description: String(p.description || "Captured offline by SR"),
    specifications: typeof p.specifications === "string" ? p.specifications : "",
    requestedQuantity: Number(p.requestedQuantity ?? 1),
    unit: String(p.unit || "PCS"),
    estimatedUnitPrice: typeof p.estimatedUnitPrice === "number" ? p.estimatedUnitPrice : undefined,
    submitImmediately: Boolean(p.submitImmediately),
    validateWithErp: false,
    idempotencyKey: op.idempotencyKey,
    source: "SR_MOBILE",
  });
  return {
    operationId: op.operationId,
    outcome: customResult.isDuplicateReplay ? "ALREADY_PROCESSED" : "ACCEPTED",
    message: "Custom order request synchronized.",
    serverAck: { customOrderNumber: customResult.customOrder.customOrderNumber },
  };
}
