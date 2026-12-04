import type { OfflineDatabase } from "../database/rxdb-client";
import type {
  OfflineOrderDraftDoc,
  OfflineOutletDoc,
  OfflineVisitDoc,
  OfflineCashCollectionDoc,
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

function buildLocalCollectionReceiptNumber(uuid: string, nowIso: string): string {
  const datePart = nowIso.slice(0, 10).replace(/-/g, "");
  const shortId = uuid.replace(/-/g, "").slice(0, 6).toUpperCase();
  return `LOC-COL-${datePart}-${shortId}`;
}

function resolveDeviceId(): string {
  if (typeof window === "undefined") return "server-test";
  try {
    const key = "fsm_device_id_v1";
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const created = `dev-${generateUuid().slice(0, 12)}`;
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return "web-pwa";
  }
}

export async function captureOfflineCashCollection(
  db: OfflineDatabase,
  params: {
    userId: string;
    collectorName: string;
    businessId: string;
    dealershipId: string;
    outletId: string;
    erpCustomerId?: string;
    orderId?: string;
    amount: number;
    paymentMethod?: "cash";
    collectedAt?: string;
    transactionReference?: string;
    notes?: string;
    allowDuplicateWithinWindow?: boolean;
  }
): Promise<OfflineCashCollectionDoc> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error("Collection amount must be a positive number.");
  }

  const paymentMethod = params.paymentMethod || "cash";
  if (paymentMethod !== "cash") {
    throw new Error(`Unsupported payment method '${paymentMethod}'. Physical cash is required.`);
  }

  const outletDoc = await db.outlets.findOne(params.outletId).exec();
  if (!outletDoc || outletDoc.isDeleted) {
    throw new Error("Selected customer/outlet is not available in cached territory data.");
  }

  // Prevent accidental duplicate submission from rapid double-clicks within 10 seconds
  if (!params.allowDuplicateWithinWindow) {
    const tenSecondsAgoIso = new Date(Date.now() - 10_000).toISOString();
    const recentDup = await db.cash_collections
      .findOne({
        selector: {
          userId: params.userId,
          outletId: params.outletId,
          amount: params.amount,
          syncStatus: { $in: ["pending_sync", "syncing"] },
          createdAt: { $gte: tenSecondsAgoIso },
        },
      })
      .exec();
    if (recentDup) {
      throw new Error(
        `Duplicate collection prevented: ${params.amount.toFixed(2)} for ${outletDoc.name} was just saved (${recentDup.localReceiptNumber}).`
      );
    }
  }

  const now = new Date().toISOString();
  const collectedAt = params.collectedAt || now;
  const clientCollectionUuid = generateUuid();
  const idempotencyKey = `col:${params.businessId}:${params.dealershipId || outletDoc.dealershipId}:${clientCollectionUuid}`;
  const localReceiptNumber = buildLocalCollectionReceiptNumber(clientCollectionUuid, now);

  const doc: OfflineCashCollectionDoc = {
    clientCollectionUuid,
    businessId: params.businessId,
    dealershipId: params.dealershipId || outletDoc.dealershipId,
    userId: params.userId,
    collectorName: params.collectorName,
    outletId: outletDoc.outletId,
    outletName: outletDoc.name,
    erpCustomerId: params.erpCustomerId?.trim() || "",
    orderId: params.orderId?.trim() || "",
    amount: Math.round(params.amount * 100) / 100,
    paymentMethod: "cash",
    collectedAt,
    deviceId: resolveDeviceId(),
    localReceiptNumber,
    transactionReference: params.transactionReference?.trim() || "",
    notes: params.notes?.trim() || "",
    idempotencyKey,
    localStatus: "CAPTURED_OFFLINE",
    syncStatus: "pending_sync",
    serverCollectionId: "",
    officialReceiptNumber: "",
    erpVerificationStatus: "PENDING_SYNC",
    lastError: "",
    attemptCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  await db.cash_collections.insert(doc);
  await enqueueMutation(db, {
    entityType: "CASH_COLLECTION",
    entityId: clientCollectionUuid,
    businessId: doc.businessId,
    dealershipId: doc.dealershipId,
    userId: doc.userId,
    operationType: "CAPTURE_CASH_COLLECTION",
    idempotencyKey,
    payload: {
      clientCollectionUuid,
      outletId: doc.outletId,
      outletName: doc.outletName,
      erpCustomerId: doc.erpCustomerId || undefined,
      orderId: doc.orderId || undefined,
      amount: doc.amount,
      paymentMethod: doc.paymentMethod,
      collectedAt: doc.collectedAt,
      deviceId: doc.deviceId,
      localReceiptNumber: doc.localReceiptNumber,
      transactionReference: doc.transactionReference || undefined,
      notes: doc.notes || undefined,
    },
  });

  await registerBackgroundSyncTag();
  return doc;
}

export async function resubmitRejectedCashCollection(
  db: OfflineDatabase,
  params: {
    clientCollectionUuid: string;
    userId: string;
    amount: number;
    transactionReference?: string;
    notes?: string;
    erpCustomerId?: string;
    orderId?: string;
  }
): Promise<OfflineCashCollectionDoc> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error("Collection amount must be positive.");
  }
  const existing = await db.cash_collections.findOne(params.clientCollectionUuid).exec();
  if (!existing || existing.userId !== params.userId) {
    throw new Error("Collection record not found for current SR.");
  }
  if (existing.syncStatus === "synced" && existing.localStatus !== "REJECTED") {
    throw new Error("Already synchronized collections cannot be modified.");
  }

  const now = new Date().toISOString();
  const newIdempotencyKey = `col:${existing.businessId}:${existing.dealershipId}:${generateUuid()}`;

  await existing.incrementalPatch({
    amount: Math.round(params.amount * 100) / 100,
    transactionReference: params.transactionReference?.trim() ?? existing.transactionReference,
    notes: params.notes?.trim() ?? existing.notes,
    erpCustomerId: params.erpCustomerId?.trim() ?? existing.erpCustomerId,
    orderId: params.orderId?.trim() ?? existing.orderId,
    idempotencyKey: newIdempotencyKey,
    localStatus: "CAPTURED_OFFLINE",
    syncStatus: "pending_sync",
    erpVerificationStatus: "PENDING_SYNC",
    lastError: "",
    updatedAt: now,
  });

  await enqueueMutation(db, {
    entityType: "CASH_COLLECTION",
    entityId: existing.clientCollectionUuid,
    businessId: existing.businessId,
    dealershipId: existing.dealershipId,
    userId: existing.userId,
    operationType: "CAPTURE_CASH_COLLECTION",
    idempotencyKey: newIdempotencyKey,
    payloadVersion: 2,
    payload: {
      clientCollectionUuid: existing.clientCollectionUuid,
      outletId: existing.outletId,
      outletName: existing.outletName,
      erpCustomerId: params.erpCustomerId?.trim() || existing.erpCustomerId || undefined,
      orderId: params.orderId?.trim() || existing.orderId || undefined,
      amount: Math.round(params.amount * 100) / 100,
      paymentMethod: "cash",
      collectedAt: existing.collectedAt,
      deviceId: existing.deviceId,
      localReceiptNumber: existing.localReceiptNumber,
      transactionReference: params.transactionReference?.trim() ?? existing.transactionReference,
      notes: params.notes?.trim() ?? existing.notes,
    },
  });

  await registerBackgroundSyncTag();
  const updated = await db.cash_collections.findOne(params.clientCollectionUuid).exec();
  return updated!.toJSON() as OfflineCashCollectionDoc;
}
