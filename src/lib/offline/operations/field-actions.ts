import type { OfflineDatabase } from "../database/rxdb-client";
import type {
  OfflineOrderDraftDoc,
  OfflineOutletDoc,
  OfflineVisitDoc,
} from "@/types/offline";
import { enqueueMutation, generateUuid } from "../queue/mutation-queue";
import { registerBackgroundSyncTag } from "../sync/sync-engine";

export async function createOfflineVisit(
  db: OfflineDatabase,
  params: {
    userId: string;
    businessId: string;
    dealershipId: string;
    outlet: OfflineOutletDoc;
    plannedDate: string;
    beatId?: string;
    routeId?: string;
    notes?: string;
  }
): Promise<OfflineVisitDoc> {
  const now = new Date().toISOString();
  const visitId = `offline-visit-${generateUuid()}`;

  const doc: OfflineVisitDoc = {
    visitId,
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    outletId: params.outlet.outletId,
    outletName: params.outlet.name,
    outletCode: params.outlet.outletCode,
    srId: params.userId,
    beatId: params.beatId || params.outlet.assignedBeatId || "",
    routeId: params.routeId || "",
    plannedDate: params.plannedDate,
    status: "PLANNED",
    outcome: "",
    notes: params.notes || "Ad-hoc field visit",
    checkInTimestamp: "",
    checkInLatitude: null,
    checkInLongitude: null,
    checkInAccuracy: null,
    checkOutTimestamp: "",
    localOnly: true,
    localDirty: true,
    isDeleted: false,
    updatedAt: now,
  };

  await db.visits.insert(doc);
  await enqueueMutation(db, {
    entityType: "VISIT",
    entityId: visitId,
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    userId: params.userId,
    operationType: "CREATE_VISIT",
    payload: {
      outletId: params.outlet.outletId,
      beatId: doc.beatId || undefined,
      routeId: doc.routeId || undefined,
      plannedDate: params.plannedDate,
      notes: doc.notes,
    },
  });
  await registerBackgroundSyncTag();
  return doc;
}

export async function performOfflineCheckIn(
  db: OfflineDatabase,
  params: {
    userId: string;
    visitId: string;
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
  }
): Promise<OfflineVisitDoc> {
  const visitDoc = await db.visits.findOne(params.visitId).exec();
  if (!visitDoc) throw new Error("Visit not found in local offline store.");
  if (visitDoc.status !== "PLANNED") {
    throw new Error(`Cannot check in: visit status is already '${visitDoc.status}'.`);
  }

  const activeOther = await db.visits
    .findOne({
      selector: {
        srId: params.userId,
        status: "IN_PROGRESS",
      },
    })
    .exec();
  if (activeOther && activeOther.visitId !== params.visitId) {
    throw new Error(`You already have an active visit in progress (${activeOther.outletName}). Check out first.`);
  }

  const now = new Date().toISOString();
  await visitDoc.incrementalPatch({
    status: "IN_PROGRESS",
    checkInTimestamp: now,
    checkInLatitude: params.latitude,
    checkInLongitude: params.longitude,
    checkInAccuracy: params.accuracy,
    localDirty: true,
    updatedAt: now,
  });

  await enqueueMutation(db, {
    entityType: "VISIT",
    entityId: params.visitId,
    businessId: visitDoc.businessId,
    dealershipId: visitDoc.dealershipId,
    userId: params.userId,
    operationType: "CHECK_IN",
    payload: {
      visitId: params.visitId,
      latitude: params.latitude,
      longitude: params.longitude,
      accuracy: params.accuracy,
      clientTimestamp: now,
    },
  });
  await registerBackgroundSyncTag();
  return visitDoc.toJSON() as OfflineVisitDoc;
}

export async function performOfflineCheckOut(
  db: OfflineDatabase,
  params: {
    userId: string;
    visitId: string;
    outcome: string;
    notes: string;
  }
): Promise<OfflineVisitDoc> {
  const visitDoc = await db.visits.findOne(params.visitId).exec();
  if (!visitDoc) throw new Error("Visit not found in local offline store.");
  if (visitDoc.status !== "IN_PROGRESS") {
    throw new Error(`Cannot check out: visit status is '${visitDoc.status}'.`);
  }

  const now = new Date().toISOString();
  await visitDoc.incrementalPatch({
    status: "COMPLETED",
    outcome: params.outcome,
    notes: params.notes,
    checkOutTimestamp: now,
    localDirty: true,
    updatedAt: now,
  });

  await enqueueMutation(db, {
    entityType: "VISIT",
    entityId: params.visitId,
    businessId: visitDoc.businessId,
    dealershipId: visitDoc.dealershipId,
    userId: params.userId,
    operationType: "CHECK_OUT",
    payload: {
      visitId: params.visitId,
      outcome: params.outcome,
      notes: params.notes,
      clientTimestamp: now,
    },
  });
  await registerBackgroundSyncTag();
  return visitDoc.toJSON() as OfflineVisitDoc;
}

export async function updateOfflineOutletNotes(
  db: OfflineDatabase,
  params: {
    userId: string;
    outletId: string;
    phone?: string;
    notes?: string;
  }
): Promise<OfflineOutletDoc> {
  const outletDoc = await db.outlets.findOne(params.outletId).exec();
  if (!outletDoc) throw new Error("Outlet not found in local offline store.");

  const expectedUpdatedAt = outletDoc.updatedAt;
  const now = new Date().toISOString();
  await outletDoc.incrementalPatch({
    phone: params.phone ?? outletDoc.phone,
    notes: params.notes ?? outletDoc.notes,
    localDirty: true,
    updatedAt: now,
  });

  await enqueueMutation(db, {
    entityType: "OUTLET",
    entityId: params.outletId,
    businessId: outletDoc.businessId,
    dealershipId: outletDoc.dealershipId,
    userId: params.userId,
    operationType: "UPDATE_OUTLET",
    payload: {
      phone: params.phone ?? outletDoc.phone,
      notes: params.notes ?? outletDoc.notes,
      expectedUpdatedAt,
    },
  });
  await registerBackgroundSyncTag();
  return outletDoc.toJSON() as OfflineOutletDoc;
}

export async function captureOfflineOrder(
  db: OfflineDatabase,
  params: {
    userId: string;
    businessId: string;
    dealershipId: string;
    orderKind: "REGULAR_ORDER" | "PRE_ORDER" | "CUSTOM_ORDER";
    outletId: string;
    outletName: string;
    items: Array<{ sku: string; name: string; quantity: number; unitPriceSnapshot: number }>;
    customSpecSummary?: string;
    title?: string;
    description?: string;
    requestedQuantity?: number;
    unit?: string;
    estimatedUnitPrice?: number;
    notes?: string;
    submitImmediately?: boolean;
  }
): Promise<OfflineOrderDraftDoc> {
  const now = new Date().toISOString();
  const clientOrderUuid = generateUuid();
  const prefix =
    params.orderKind === "REGULAR_ORDER"
      ? "field-sales"
      : params.orderKind === "PRE_ORDER"
      ? "pre-order"
      : "custom-order";
  const idempotencyKey = `${prefix}:${params.businessId}:${params.dealershipId}:${clientOrderUuid}`;

  const estimatedSubtotal =
    params.orderKind === "CUSTOM_ORDER"
      ? Number(((params.estimatedUnitPrice ?? 0) * (params.requestedQuantity ?? 1)).toFixed(2))
      : Number(
          params.items.reduce((sum, i) => sum + i.quantity * i.unitPriceSnapshot, 0).toFixed(2)
        );

  const erpValidationStatus =
    params.orderKind === "REGULAR_ORDER"
      ? "PENDING_OFFLINE"
      : params.orderKind === "PRE_ORDER"
      ? "NOT_APPLICABLE"
      : "DEGRADED_PENDING";

  const draft: OfflineOrderDraftDoc = {
    clientOrderUuid,
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    userId: params.userId,
    orderKind: params.orderKind,
    idempotencyKey,
    outletId: params.outletId,
    outletName: params.outletName,
    items: params.items,
    customSpecSummary: params.customSpecSummary || params.title || "",
    estimatedSubtotal,
    notes: params.notes || "",
    erpValidationStatus,
    syncStatus: "QUEUED",
    serverOrderNumber: "",
    lastError: "",
    createdAt: now,
    updatedAt: now,
  };

  await db.order_drafts.insert(draft);

  const operationType =
    params.orderKind === "REGULAR_ORDER"
      ? "CAPTURE_REGULAR_ORDER"
      : params.orderKind === "PRE_ORDER"
      ? "CAPTURE_PRE_ORDER_DRAFT"
      : "CAPTURE_CUSTOM_ORDER";

  const payload: Record<string, unknown> =
    params.orderKind === "CUSTOM_ORDER"
      ? {
          title: params.title || "Offline Custom Request",
          description: params.description || params.notes || "Captured offline by SR",
          specifications: params.customSpecSummary || "",
          requestedQuantity: params.requestedQuantity ?? 1,
          unit: params.unit || "PCS",
          estimatedUnitPrice: params.estimatedUnitPrice,
          notes: params.notes || "",
          submitImmediately: Boolean(params.submitImmediately),
        }
      : {
          outletId: params.outletId,
          items: params.items.map((i) => ({ sku: i.sku, quantity: i.quantity })),
          expectedSubtotal: estimatedSubtotal,
          notes: params.notes || "",
          submitImmediately: Boolean(params.submitImmediately),
        };

  await enqueueMutation(db, {
    entityType: "ORDER",
    entityId: clientOrderUuid,
    businessId: params.businessId,
    dealershipId: params.dealershipId,
    userId: params.userId,
    operationType,
    idempotencyKey,
    payload,
  });
  await registerBackgroundSyncTag();
  return draft;
}
