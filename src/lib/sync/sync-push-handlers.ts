import { CashCollection, Dealership, Outlet } from "@/models";
import { VisitCreationService } from "@/lib/field-operations/visit-creation";
import { VisitExecutionService } from "@/lib/field-operations/visit-execution";
import { OutletService } from "@/lib/field-operations/outlet-service";
import { OrderService } from "@/lib/orders/order-service";
import { OrderValidationService } from "@/lib/orders/validation-service";
import { PreOrderService } from "@/lib/pre-orders/pre-order-service";
import { CustomOrderService } from "@/lib/custom-orders/custom-order-service";
import { MotherERPWorkflows } from "@/lib/erp/mother-erp-workflows";
import { ERPIntegrationError } from "@/types/erp/errors";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { requireDealershipAccess } from "@/lib/auth/authorization";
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
  const p = op.payload;
  const requestedDealershipId =
    typeof p.dealershipId === "string" && p.dealershipId.trim() ? p.dealershipId.trim() : "";
  if (requestedDealershipId) {
    requireDealershipAccess(auth, requestedDealershipId);
  }
  const dealershipId = requestedDealershipId || auth.membership.dealershipId || allowedDealershipIds[0] || "";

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
      serverAck: {
        orderNumber: result.order.orderNumber,
        orderId: result.order.id,
        erpOrderId: result.order.erpOrderId || "",
      },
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

  if (op.operationType === "CAPTURE_CASH_COLLECTION") {
    const amount = Number(p.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        operationId: op.operationId,
        outcome: "VALIDATION_FAILED",
        message: "Collection amount must be a positive number.",
      };
    }

    const paymentMethod = String(p.paymentMethod || "cash");
    if (paymentMethod !== "cash") {
      return {
        operationId: op.operationId,
        outcome: "VALIDATION_FAILED",
        message: `Unsupported payment method '${paymentMethod}'. Physical cash is required.`,
      };
    }

    const outletId = String(p.outletId || "");
    const outlet = await Outlet.findOne({
      outletId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    }).lean();

    if (!outlet || outlet.status !== "ACTIVE") {
      return {
        operationId: op.operationId,
        outcome: "CONFLICT",
        conflictType: "ENTITY_DELETED_OR_INACTIVE",
        message: "Customer/outlet is inactive or not in your assigned territory.",
      };
    }

    const existingCol = await CashCollection.findOne({
      businessId: scope.businessId,
      idempotencyKey: op.idempotencyKey,
    }).lean();

    if (existingCol) {
      return {
        operationId: op.operationId,
        outcome: "ALREADY_PROCESSED",
        message: "Cash collection already processed by server.",
        serverAck: {
          collectionId: existingCol.collectionId,
          officialReceiptNumber: existingCol.officialReceiptNumber,
          erpVerificationStatus: existingCol.status,
          erpSyncStatus: existingCol.erpSyncStatus,
        },
      };
    }

    let erpCustomerId = typeof p.erpCustomerId === "string" ? p.erpCustomerId.trim() : "";
    const orderId = typeof p.orderId === "string" ? p.orderId.trim() : "";
    if (!erpCustomerId && !orderId) {
      const dealership = await Dealership.findOne({
        businessId: scope.businessId,
        dealershipId: outlet.dealershipId,
      })
        .select("erpDealershipCode")
        .lean();
      if (dealership?.erpDealershipCode) {
        erpCustomerId = String(dealership.erpDealershipCode).trim();
      }
    }
    const transactionReference =
      typeof p.transactionReference === "string" ? p.transactionReference.trim() : undefined;
    const notes = typeof p.notes === "string" ? p.notes.trim() : undefined;
    const localReceiptNumber = String(p.localReceiptNumber || `LOC-${op.entityId.slice(0, 8).toUpperCase()}`);
    const fsmsCollectionId = `COL-${Date.now().toString(36).toUpperCase()}-${op.entityId.slice(0, 6).toUpperCase()}`;

    let serverCollectionId = "";
    let officialReceiptNumber = fsmsCollectionId;
    let erpSyncStatus: "SUBMITTED_TO_ERP" | "PENDING_ERP_LINK" | "REJECTED" = "PENDING_ERP_LINK";

    if (erpCustomerId || orderId) {
      try {
        const erpResult = await MotherERPWorkflows.recordCollection(auth, {
          customerId: erpCustomerId || undefined,
          orderId: orderId || undefined,
          dealershipId: outlet.dealershipId,
          amount,
          paymentMethod: "cash",
          transactionReference,
          notes,
          idempotencyKey: op.idempotencyKey,
        });
        serverCollectionId = String(erpResult.collectionId || "");
        officialReceiptNumber = String(
          erpResult.collectionNumber || erpResult.collectionId || fsmsCollectionId
        );
        erpSyncStatus = "SUBMITTED_TO_ERP";
      } catch (err) {
        if (err instanceof ERPIntegrationError) {
          if (err.isTransient) {
            return {
              operationId: op.operationId,
              outcome: "RETRYABLE_ERROR",
              message: err.message,
            };
          }
          if (err.category !== "PROVIDER_UNAVAILABLE") {
            return {
              operationId: op.operationId,
              outcome: "VALIDATION_FAILED",
              message: err.message,
            };
          }
        } else {
          return {
            operationId: op.operationId,
            outcome: "RETRYABLE_ERROR",
            message: err instanceof Error ? err.message : "Transient ERP error during collection sync.",
          };
        }
      }
    }

    const created = await CashCollection.create({
      collectionId: fsmsCollectionId,
      clientCollectionUuid: String(p.clientCollectionUuid || op.entityId),
      idempotencyKey: op.idempotencyKey,
      businessId: scope.businessId,
      dealershipId: outlet.dealershipId,
      srId: auth.user.id,
      srName: auth.user.name,
      outletId: outlet.outletId,
      outletName: outlet.name,
      erpCustomerId: erpCustomerId || undefined,
      orderId: orderId || undefined,
      amount: Math.round(amount * 100) / 100,
      paymentMethod: "cash",
      collectedAt: typeof p.collectedAt === "string" ? new Date(p.collectedAt) : new Date(),
      deviceId: typeof p.deviceId === "string" ? p.deviceId : undefined,
      localReceiptNumber,
      officialReceiptNumber,
      serverCollectionId: serverCollectionId || undefined,
      transactionReference,
      notes,
      status: "PENDING_VERIFICATION",
      erpSyncStatus,
    });

    return {
      operationId: op.operationId,
      outcome: "ACCEPTED",
      message:
        erpSyncStatus === "SUBMITTED_TO_ERP"
          ? "Cash collection submitted to ERP and pending verification."
          : "Cash collection recorded in FSMS and pending verification.",
      serverAck: {
        collectionId: created.collectionId,
        officialReceiptNumber: created.officialReceiptNumber,
        erpVerificationStatus: created.status,
        erpSyncStatus: created.erpSyncStatus,
      },
    };
  }

  const customTitle = String(p.title || "Offline Custom Request").trim();
  const customDescription = String(p.description || "Captured offline by SR").trim();
  const customSpecifications =
    typeof p.specifications === "string" && p.specifications.trim()
      ? p.specifications.trim()
      : customDescription || customTitle;

  const customResult = await CustomOrderService.createCustomOrder(auth, {
    dealershipId,
    title: customTitle,
    description: customDescription,
    specifications: customSpecifications,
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
