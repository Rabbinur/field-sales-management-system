import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { AuthContext } from "@/types/auth";
import { requireDealershipAccess, requireRole } from "@/lib/auth/authorization";
import { ForbiddenError } from "@/lib/auth/errors";
import { Dealership, DealershipDocument } from "@/models/dealership";
import { CustomOrder } from "@/models/custom-order";
import { ERPService } from "@/lib/erp/erp-service";
import { OutboxService } from "@/lib/erp/outbox-service";
import { circuitBreakerRegistry } from "@/lib/erp/circuit-breaker";
import { ERPIntegrationError } from "@/types/erp/errors";
import { getAuthorizedBusinessId, roundCurrency } from "@/lib/orders/mappers";
import {
  CustomOrderDTO,
  CustomOrderListResponseDTO,
  CustomOrderStatus,
  CustomPricingStatus,
  CustomErpSyncStatus,
  DegradedSummaryDTO,
  ValidationCertainty,
} from "@/types/custom-orders/custom-order";
import {
  ApproveCustomOrderInput,
  CreateCustomOrderInput,
  CustomOrderQueryInput,
  CustomReasonInput,
  UpdateCustomOrderInput,
} from "@/types/custom-orders/schemas";
import { isTransientErpFailure } from "./degraded-detector";
import { assertValidCustomOrderTransition, TERMINAL_CUSTOM_ORDER_STATUSES } from "./lifecycle";
import { generateCustomOrderNumber, toCustomOrderDTO } from "./mappers";
import { CustomOrderQueryService } from "./query-service";
import {
  cancelCustomOrderAction,
  rejectCustomOrderAction,
  retryCustomOrderValidation,
  submitDraftCustomOrder,
} from "./retry-service";

export class CustomOrderService {
  public static async createCustomOrder(
    auth: AuthContext,
    input: CreateCustomOrderInput
  ): Promise<{ customOrder: CustomOrderDTO; isDuplicateReplay: boolean; httpStatus: number }> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    requireDealershipAccess(auth, input.dealershipId);

    const businessId = getAuthorizedBusinessId(auth);
    const idempotencyKey =
      input.idempotencyKey || `custom-order:${businessId}:${input.dealershipId}:${crypto.randomUUID()}`;

    const existing = await CustomOrder.findOne({ businessId, idempotencyKey });
    if (existing) {
      return { customOrder: toCustomOrderDTO(existing), isDuplicateReplay: true, httpStatus: 200 };
    }

    const dealership = (await Dealership.findOne({
      dealershipId: input.dealershipId,
      businessId,
    }).lean()) as DealershipDocument | null;
    if (!dealership || dealership.status !== "ACTIVE") {
      throw new ERPIntegrationError({
        message: "Selected dealership is missing or not ACTIVE.",
        category: "VALIDATION_ERROR",
        statusCode: 400,
        isTransient: false,
      });
    }

    let pricingStatus: CustomPricingStatus =
      input.estimatedUnitPrice !== undefined ? "ESTIMATED" : "UNPRICED";
    let estimatedUnitPrice: number | null = input.estimatedUnitPrice ?? null;
    let validationCertainty: ValidationCertainty = "LOCALLY_VALIDATED";
    let erpSyncStatus: CustomErpSyncStatus = "NOT_SUBMITTED";
    let degradedModeCaptured = false;
    let degradedReason: string | null = null;
    let status: CustomOrderStatus = input.submitImmediately ? "SUBMITTED" : "DRAFT";

    if (input.validateWithErp) {
      try {
        const provider = await ERPService.getProvider(businessId, input.dealershipId);
        const breaker = circuitBreakerRegistry.getBreaker(businessId, provider.providerType);
        const ctx = { businessId, dealershipId: input.dealershipId, correlationId: `cus-${crypto.randomUUID()}` };
        if (input.referenceSku) {
          const price = await breaker.execute(() =>
            provider.getPrice(ctx, { sku: input.referenceSku!, quantity: input.requestedQuantity })
          );
          estimatedUnitPrice = price.effectivePrice;
          pricingStatus = "ESTIMATED";
        } else {
          await breaker.execute(() => provider.checkHealth(ctx));
        }
        validationCertainty = "ERP_VALIDATED";
      } catch (err: unknown) {
        if (!isTransientErpFailure(err)) throw err;
        degradedModeCaptured = true;
        degradedReason = err instanceof Error ? err.message : "ERP provider unavailable";
        validationCertainty = "ERP_VALIDATION_PENDING";
        erpSyncStatus = "DEGRADED_PENDING";
        if (input.submitImmediately) status = "PENDING_ERP";
      }
    }

    const estimatedTotal =
      estimatedUnitPrice !== null ? roundCurrency(estimatedUnitPrice * input.requestedQuantity) : null;
    const now = new Date();

    const doc = await CustomOrder.create({
      customOrderNumber: generateCustomOrderNumber(),
      businessId,
      dealershipId: dealership.dealershipId,
      dealershipName: dealership.name,
      dealershipCode: dealership.code,
      createdBy: auth.user.id,
      createdByName: auth.user.name,
      idempotencyKey,
      source: input.source || "WEB_PORTAL",
      customerReference: input.customerReference,
      title: input.title,
      description: input.description,
      specifications: input.specifications,
      referenceSku: input.referenceSku?.toUpperCase(),
      requestedQuantity: input.requestedQuantity,
      unit: input.unit,
      customerNotes: input.customerNotes,
      pricingStatus,
      estimatedUnitPrice,
      estimatedTotal,
      currency: "BDT",
      status,
      validationCertainty,
      erpSyncStatus,
      degradedModeCaptured,
      degradedReason,
      submittedAt: input.submitImmediately ? now : null,
      statusHistory: [
        {
          status,
          validationCertainty,
          note: degradedModeCaptured
            ? `Captured locally in degraded mode (${degradedReason}). Awaiting ERP validation.`
            : input.submitImmediately
            ? "Custom order created and submitted."
            : "Custom order saved as draft.",
          actorId: auth.user.id,
          actorName: auth.user.name,
          actorRole: auth.role,
          timestamp: now.toISOString(),
        },
      ],
    });

    if (degradedModeCaptured && input.submitImmediately) {
      await OutboxService.enqueueEvent({
        idempotencyKey,
        businessId,
        dealershipId: dealership.dealershipId,
        eventType: "CUSTOM_ORDER_VALIDATION",
        payload: { customOrderId: doc._id.toString(), referenceSku: doc.referenceSku },
      });
    }

    return { customOrder: toCustomOrderDTO(doc), isDuplicateReplay: false, httpStatus: 201 };
  }

  public static async updateCustomOrder(
    auth: AuthContext,
    id: string,
    input: UpdateCustomOrderInput
  ): Promise<CustomOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN", "SALES_REPRESENTATIVE"]);
    const doc = await CustomOrderQueryService.findScopedDoc(auth, id);
    if (TERMINAL_CUSTOM_ORDER_STATUSES.has(doc.status)) {
      throw new ERPIntegrationError({
        message: `Custom order '${doc.customOrderNumber}' is in terminal state '${doc.status}'.`,
        category: "CONFLICT",
        statusCode: 409,
        isTransient: false,
      });
    }

    if (input.internalNotes !== undefined || input.confirmedUnitPrice !== undefined) {
      if (auth.role === "SALES_REPRESENTATIVE") {
        throw new ForbiddenError("Sales Representatives cannot set confirmed prices or internal notes.");
      }
      if (input.internalNotes !== undefined) doc.internalNotes = input.internalNotes;
      if (input.confirmedUnitPrice !== undefined) {
        doc.confirmedUnitPrice = input.confirmedUnitPrice;
        doc.confirmedTotal = roundCurrency(input.confirmedUnitPrice * doc.requestedQuantity);
        doc.pricingStatus = "CONFIRMED";
      }
    }

    if (input.title) doc.title = input.title;
    if (input.description) doc.description = input.description;
    if (input.specifications) doc.specifications = input.specifications;
    if (input.requestedQuantity) {
      doc.requestedQuantity = input.requestedQuantity;
      if (doc.confirmedUnitPrice !== null && doc.confirmedUnitPrice !== undefined) {
        doc.confirmedTotal = roundCurrency(doc.confirmedUnitPrice * input.requestedQuantity);
      }
    }
    if (input.unit) doc.unit = input.unit;
    if (input.customerNotes !== undefined) doc.customerNotes = input.customerNotes;

    if (input.status) {
      assertValidCustomOrderTransition(doc.status, input.status, auth.role);
      const prev = doc.status;
      doc.status = input.status;
      doc.statusHistory.push({
        status: input.status,
        previousStatus: prev,
        validationCertainty: doc.validationCertainty,
        note: input.statusNote || `Status updated to ${input.status}.`,
        actorId: auth.user.id,
        actorName: auth.user.name,
        actorRole: auth.role,
        timestamp: new Date().toISOString(),
      });
    }

    await doc.save();
    return toCustomOrderDTO(doc);
  }

  public static async approveCustomOrder(
    auth: AuthContext,
    id: string,
    input: ApproveCustomOrderInput
  ): Promise<CustomOrderDTO> {
    await connectDB();
    requireRole(auth, ["MOTHER_COMPANY_ADMIN", "DEALERSHIP_ADMIN"]);
    const doc = await CustomOrderQueryService.findScopedDoc(auth, id);
    assertValidCustomOrderTransition(doc.status, "APPROVED", auth.role);

    const prev = doc.status;
    const now = new Date();
    if (input.confirmedUnitPrice !== undefined) {
      doc.confirmedUnitPrice = input.confirmedUnitPrice;
      doc.confirmedTotal = roundCurrency(input.confirmedUnitPrice * doc.requestedQuantity);
      doc.pricingStatus = "CONFIRMED";
    }
    doc.status = "APPROVED";
    doc.approvedAt = now;

    if (input.attemptErpSubmission) {
      const provider = await ERPService.getProvider(doc.businessId, doc.dealershipId);
      const hasCustomCap =
        typeof (provider as unknown as Record<string, unknown>).submitCustomOrder === "function";
      if (!hasCustomCap) {
        doc.erpSyncStatus = "UNSUPPORTED_CAPABILITY";
      }
    }

    doc.statusHistory.push({
      status: "APPROVED",
      previousStatus: prev,
      validationCertainty: doc.validationCertainty,
      note: input.note || "Custom order approved by administrator.",
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      timestamp: now.toISOString(),
    });
    await doc.save();
    return toCustomOrderDTO(doc);
  }

  public static rejectCustomOrder = (
    auth: AuthContext,
    id: string,
    input: CustomReasonInput
  ): Promise<CustomOrderDTO> => rejectCustomOrderAction(auth, id, input.reason);

  public static cancelCustomOrder = (
    auth: AuthContext,
    id: string,
    input: CustomReasonInput
  ): Promise<CustomOrderDTO> => cancelCustomOrderAction(auth, id, input.reason);

  public static submitCustomOrder = (auth: AuthContext, id: string): Promise<CustomOrderDTO> =>
    submitDraftCustomOrder(auth, id);

  public static retryDegradedValidation = (auth: AuthContext, id: string): Promise<CustomOrderDTO> =>
    retryCustomOrderValidation(auth, id);

  public static listCustomOrders = (
    auth: AuthContext,
    query: CustomOrderQueryInput
  ): Promise<CustomOrderListResponseDTO> => CustomOrderQueryService.listCustomOrders(auth, query);

  public static getCustomOrderById = (auth: AuthContext, id: string): Promise<CustomOrderDTO> =>
    CustomOrderQueryService.getCustomOrderById(auth, id);

  public static getDegradedSummary = (auth: AuthContext): Promise<DegradedSummaryDTO> =>
    CustomOrderQueryService.getDegradedSummary(auth);
}
