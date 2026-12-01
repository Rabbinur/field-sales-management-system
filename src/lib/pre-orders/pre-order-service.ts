import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireRole } from "@/lib/auth/authorization";
import { ForbiddenError } from "@/lib/auth/errors";
import { PreOrder } from "@/models/pre-order";
import { ERPIntegrationError } from "@/types/erp/errors";
import { getAuthorizedBusinessId } from "@/lib/orders/mappers";
import {
  PreOrderDTO,
  PreOrderHistoryEventDTO,
  PreOrderListResponseDTO,
  PreOrderStatus,
  PreOrderSummaryDTO,
} from "@/types/pre-orders/pre-order";
import {
  ConfirmPreOrderInput,
  CreatePreOrderInput,
  PreOrderQueryInput,
  ReasonActionInput,
  UpdatePreOrderInput,
} from "@/types/pre-orders/schemas";
import { assertValidPreOrderTransition, TERMINAL_PRE_ORDER_STATUSES } from "./lifecycle";
import { generatePreOrderNumber, toPreOrderDTO } from "./mappers";
import { PreOrderValidationService } from "./validation-service";
import { PreOrderQueryService } from "./query-service";

export class PreOrderService {
  public static async createPreOrder(
    auth: AuthContext,
    input: CreatePreOrderInput
  ): Promise<{ preOrder: PreOrderDTO; isDuplicateReplay: boolean; httpStatus: number }> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const businessId = getAuthorizedBusinessId(auth);
    const idempotencyKey =
      input.idempotencyKey || `pre-order:${businessId}:${input.dealershipId}:${crypto.randomUUID()}`;

    const existing = await PreOrder.findOne({ businessId, idempotencyKey });
    if (existing) {
      return { preOrder: toPreOrderDTO(existing), isDuplicateReplay: true, httpStatus: 200 };
    }

    const validated = await PreOrderValidationService.validateItems(
      auth,
      input.dealershipId,
      input.items
    );

    const now = new Date();
    const initialStatus: PreOrderStatus = input.submitImmediately ? "SUBMITTED" : "DRAFT";
    const history: PreOrderHistoryEventDTO[] = [
      {
        status: initialStatus,
        note: input.submitImmediately
          ? "Pre-order created and submitted for review."
          : "Pre-order saved as draft.",
        actorId: auth.user.id,
        actorName: auth.user.name,
        actorRole: auth.role,
        timestamp: now.toISOString(),
      },
    ];

    try {
      const doc = await PreOrder.create({
        preOrderNumber: generatePreOrderNumber(),
        businessId,
        dealershipId: validated.dealership.dealershipId,
        dealershipName: validated.dealership.name,
        dealershipCode: validated.dealership.code,
        createdBy: auth.user.id,
        createdByName: auth.user.name,
        idempotencyKey,
        source: input.source || "WEB_PORTAL",
        items: validated.items,
        totalQuantity: validated.totalQuantity,
        subtotal: validated.subtotal,
        totalDiscount: validated.totalDiscount,
        totalAmount: validated.totalAmount,
        currency: validated.currency,
        status: initialStatus,
        erpSyncStatus: "NOT_APPLICABLE",
        expectedAvailabilityDate: input.expectedAvailabilityDate
          ? new Date(input.expectedAvailabilityDate)
          : null,
        notes: input.notes,
        submittedAt: input.submitImmediately ? now : null,
        statusHistory: history,
      });

      return { preOrder: toPreOrderDTO(doc), isDuplicateReplay: false, httpStatus: 201 };
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        const concurrent = await PreOrder.findOne({ businessId, idempotencyKey });
        if (concurrent) {
          return { preOrder: toPreOrderDTO(concurrent), isDuplicateReplay: true, httpStatus: 200 };
        }
      }
      throw err;
    }
  }

  public static async updatePreOrder(
    auth: AuthContext,
    idOrNumber: string,
    input: UpdatePreOrderInput
  ): Promise<PreOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const doc = await PreOrderQueryService.findScopedDoc(auth, idOrNumber);
    if (TERMINAL_PRE_ORDER_STATUSES.has(doc.status)) {
      throw new ERPIntegrationError({
        message: `Pre-order '${doc.preOrderNumber}' is in terminal state '${doc.status}' and cannot be modified.`,
        category: "CONFLICT",
        statusCode: 409,
        isTransient: false,
      });
    }

    if (input.items) {
      if (doc.status !== "DRAFT") {
        throw new ERPIntegrationError({
          message: "Items can only be modified while the pre-order is in DRAFT status.",
          category: "CONFLICT",
          statusCode: 409,
          isTransient: false,
        });
      }
      const validated = await PreOrderValidationService.validateItems(
        auth,
        doc.dealershipId,
        input.items
      );
      doc.items = validated.items;
      doc.totalQuantity = validated.totalQuantity;
      doc.subtotal = validated.subtotal;
      doc.totalDiscount = validated.totalDiscount;
      doc.totalAmount = validated.totalAmount;
      doc.currency = validated.currency;
    }

    if (input.notes !== undefined) doc.notes = input.notes;

    if (input.internalNotes !== undefined || input.expectedAvailabilityDate !== undefined) {
      if (auth.role === "SALES_REPRESENTATIVE") {
        throw new ForbiddenError(
          "Sales Representatives cannot modify internal notes or expected availability dates."
        );
      }
      if (input.internalNotes !== undefined) doc.internalNotes = input.internalNotes;
      if (input.expectedAvailabilityDate !== undefined) {
        doc.expectedAvailabilityDate = input.expectedAvailabilityDate
          ? new Date(input.expectedAvailabilityDate)
          : null;
      }
    }

    if (input.status) {
      assertValidPreOrderTransition(doc.status, input.status, auth.role);
      const prev = doc.status;
      doc.status = input.status;
      doc.statusHistory.push({
        status: input.status,
        previousStatus: prev,
        note: input.statusNote || `Status updated to ${input.status}.`,
        actorId: auth.user.id,
        actorName: auth.user.name,
        actorRole: auth.role,
        timestamp: new Date().toISOString(),
      });
    }

    await doc.save();
    return toPreOrderDTO(doc);
  }

  public static async submitPreOrder(auth: AuthContext, idOrNumber: string): Promise<PreOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const doc = await PreOrderQueryService.findScopedDoc(auth, idOrNumber);
    assertValidPreOrderTransition(doc.status, "SUBMITTED", auth.role);

    const validated = await PreOrderValidationService.validateItems(
      auth,
      doc.dealershipId,
      doc.items.map((i) => ({ sku: i.sku, requestedQuantity: i.requestedQuantity }))
    );

    const now = new Date();
    const updated = await PreOrder.findOneAndUpdate(
      { _id: doc._id, status: "DRAFT" },
      {
        $set: {
          items: validated.items,
          totalQuantity: validated.totalQuantity,
          subtotal: validated.subtotal,
          totalDiscount: validated.totalDiscount,
          totalAmount: validated.totalAmount,
          status: "SUBMITTED",
          submittedAt: now,
        },
        $push: {
          statusHistory: {
            status: "SUBMITTED",
            previousStatus: "DRAFT",
            note: "Draft pre-order submitted for review.",
            actorId: auth.user.id,
            actorName: auth.user.name,
            actorRole: auth.role,
            timestamp: now.toISOString(),
          },
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      throw new ERPIntegrationError({
        message: "Pre-order was already submitted or modified concurrently.",
        category: "CONFLICT",
        statusCode: 409,
        isTransient: false,
      });
    }
    return toPreOrderDTO(updated);
  }

  public static async confirmPreOrder(
    auth: AuthContext,
    idOrNumber: string,
    input: ConfirmPreOrderInput
  ): Promise<PreOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const doc = await PreOrderQueryService.findScopedDoc(auth, idOrNumber);
    assertValidPreOrderTransition(doc.status, "CONFIRMED", auth.role);

    const prev = doc.status;
    const now = new Date();
    doc.status = "CONFIRMED";
    doc.confirmedAt = now;
    if (input.expectedAvailabilityDate) {
      doc.expectedAvailabilityDate = new Date(input.expectedAvailabilityDate);
    }
    doc.statusHistory.push({
      status: "CONFIRMED",
      previousStatus: prev,
      note: input.note || "Pre-order confirmed by administrator.",
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: now.toISOString(),
    });
    await doc.save();
    return toPreOrderDTO(doc);
  }

  public static async rejectPreOrder(
    auth: AuthContext,
    idOrNumber: string,
    input: ReasonActionInput
  ): Promise<PreOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);

    const doc = await PreOrderQueryService.findScopedDoc(auth, idOrNumber);
    assertValidPreOrderTransition(doc.status, "REJECTED", auth.role);

    const prev = doc.status;
    doc.status = "REJECTED";
    doc.rejectionReason = input.reason;
    doc.statusHistory.push({
      status: "REJECTED",
      previousStatus: prev,
      note: `Rejected: ${input.reason}`,
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: new Date().toISOString(),
    });
    await doc.save();
    return toPreOrderDTO(doc);
  }

  public static async cancelPreOrder(
    auth: AuthContext,
    idOrNumber: string,
    input: ReasonActionInput
  ): Promise<PreOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);

    const doc = await PreOrderQueryService.findScopedDoc(auth, idOrNumber);
    assertValidPreOrderTransition(doc.status, "CANCELLED", auth.role);

    const prev = doc.status;
    doc.status = "CANCELLED";
    doc.cancellationReason = input.reason;
    doc.statusHistory.push({
      status: "CANCELLED",
      previousStatus: prev,
      note: `Cancelled: ${input.reason}`,
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: new Date().toISOString(),
    });
    await doc.save();
    return toPreOrderDTO(doc);
  }

  public static listPreOrders = (auth: AuthContext, query: PreOrderQueryInput): Promise<PreOrderListResponseDTO> =>
    PreOrderQueryService.listPreOrders(auth, query);

  public static getPreOrderById = (auth: AuthContext, idOrNumber: string): Promise<PreOrderDTO> =>
    PreOrderQueryService.getPreOrderById(auth, idOrNumber);

  public static getPreOrderSummary = (auth: AuthContext): Promise<PreOrderSummaryDTO> =>
    PreOrderQueryService.getPreOrderSummary(auth);
}
