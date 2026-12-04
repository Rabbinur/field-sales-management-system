import "fake-indexeddb/auto";
import fs from "fs";
import path from "path";
import { describe, expect, it, afterEach, vi } from "vitest";
import { clearAllOfflineUserData, initOfflineDatabase } from "@/lib/offline/database/rxdb-client";
import {
  captureOfflineCashCollection,
  captureOfflineOrder,
  resubmitRejectedCashCollection,
} from "@/lib/offline/operations/field-actions";
import { runPushSync } from "@/lib/offline/sync/sync-push";
import {
  saveOfflineSession,
  validateOfflineSession,
  clearOfflineSession,
} from "@/lib/offline/auth/offline-session";

function createMemoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe("Phase 1-4: Offline Cash Collection, Sync & Offline Session Security", () => {
  afterEach(async () => {
    await clearAllOfflineUserData();
    vi.restoreAllMocks();
  });

  it("validates amount, cached outlet, and prevents accidental duplicate collection clicks", async () => {
    const db = await initOfflineDatabase("sr-col-1");
    await db.outlets.insert({
      outletId: "out-col-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletCode: "OUT-C1",
      name: "Padma Traders",
      ownerName: "Jamal",
      phone: "01712345678",
      address: "Dhaka",
      channelType: "RETAIL",
      assignedSrId: "sr-col-1",
      assignedBeatId: "beat-1",
      notes: "",
      status: "ACTIVE",
      localDirty: false,
      isDeleted: false,
      updatedAt: "2026-12-01T00:00:00.000Z",
    });

    await expect(
      captureOfflineCashCollection(db, {
        userId: "sr-col-1",
        collectorName: "SR One",
        businessId: "biz-1",
        dealershipId: "dlr-1",
        outletId: "out-col-1",
        amount: 0,
      })
    ).rejects.toThrow(/positive/i);

    await expect(
      captureOfflineCashCollection(db, {
        userId: "sr-col-1",
        collectorName: "SR One",
        businessId: "biz-1",
        dealershipId: "dlr-1",
        outletId: "missing-outlet",
        amount: 500,
      })
    ).rejects.toThrow(/not available/i);

    const saved = await captureOfflineCashCollection(db, {
      userId: "sr-col-1",
      collectorName: "SR One",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletId: "out-col-1",
      amount: 1250,
      transactionReference: "VCH-101",
      notes: "Cash received",
    });

    expect(saved.syncStatus).toBe("pending_sync");
    expect(saved.erpVerificationStatus).toBe("PENDING_SYNC");
    expect(saved.localReceiptNumber).toMatch(/^LOC-COL-/);

    // Duplicate click within 10s with same outlet and amount is blocked
    await expect(
      captureOfflineCashCollection(db, {
        userId: "sr-col-1",
        collectorName: "SR One",
        businessId: "biz-1",
        dealershipId: "dlr-1",
        outletId: "out-col-1",
        amount: 1250,
      })
    ).rejects.toThrow(/Duplicate collection prevented/i);
  });

  it("persists offline collections across RxDB close and reload", async () => {
    const db1 = await initOfflineDatabase("sr-col-reload");
    await db1.outlets.insert({
      outletId: "out-col-2",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletCode: "OUT-C2",
      name: "Meghna Store",
      ownerName: "Rahim",
      phone: "01811112222",
      address: "Sylhet",
      channelType: "RETAIL",
      assignedSrId: "sr-col-reload",
      assignedBeatId: "beat-1",
      notes: "",
      status: "ACTIVE",
      localDirty: false,
      isDeleted: false,
      updatedAt: "2026-12-01T00:00:00.000Z",
    });

    const saved = await captureOfflineCashCollection(db1, {
      userId: "sr-col-reload",
      collectorName: "SR Reload",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletId: "out-col-2",
      amount: 2500,
    });

    await db1.close();

    const db2 = await initOfflineDatabase("sr-col-reload");
    const reloaded = await db2.cash_collections.findOne(saved.clientCollectionUuid).exec();
    expect(reloaded).not.toBeNull();
    expect(reloaded?.amount).toBe(2500);
    expect(reloaded?.syncStatus).toBe("pending_sync");
  });

  it("coexists with offline orders, handles transient retry, idempotency, and rejection resubmission", async () => {
    const db = await initOfflineDatabase("sr-col-sync");
    await db.outlets.insert({
      outletId: "out-col-3",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletCode: "OUT-C3",
      name: "Jamuna Mart",
      ownerName: "Karim",
      phone: "01911112222",
      address: "Chattogram",
      channelType: "RETAIL",
      assignedSrId: "sr-col-sync",
      assignedBeatId: "beat-1",
      notes: "",
      status: "ACTIVE",
      localDirty: false,
      isDeleted: false,
      updatedAt: "2026-12-01T00:00:00.000Z",
    });

    const orderDraft = await captureOfflineOrder(db, {
      userId: "sr-col-sync",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      orderKind: "REGULAR_ORDER",
      outletId: "out-col-3",
      outletName: "Jamuna Mart",
      items: [{ sku: "SKU-1", name: "Tea 500g", quantity: 2, unitPriceSnapshot: 240 }],
    });

    const col1 = await captureOfflineCashCollection(db, {
      userId: "sr-col-sync",
      collectorName: "SR Sync",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletId: "out-col-3",
      amount: 480,
    });

    // First sync: simulate 503 transient failure -> must remain pending_sync / retryable
    const failFetcher = vi.fn(async () => new Response("Service Unavailable", { status: 503 }));
    const res1 = await runPushSync(db, "sr-col-sync", failFetcher as unknown as typeof fetch);
    expect(res1.failed).toBe(2);

    const colAfterFail = await db.cash_collections.findOne(col1.clientCollectionUuid).exec();
    expect(colAfterFail?.syncStatus).toBe("pending_sync");

    // Force nextRetryAt to past so immediate retry runs in test
    const muts = await db.mutation_queue.find({ selector: { userId: "sr-col-sync" } }).exec();
    for (const m of muts) {
      await m.incrementalPatch({ nextRetryAt: new Date(Date.now() - 1000).toISOString() });
    }

    // Second sync: order ACCEPTED, collection ACCEPTED with officialReceiptNumber
    const okFetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || "{}")) as {
        operations: Array<{ operationId: string; entityType: string }>;
      };
      return new Response(
        JSON.stringify({
          success: true,
          results: body.operations.map((op) =>
            op.entityType === "CASH_COLLECTION"
              ? {
                  operationId: op.operationId,
                  outcome: "ACCEPTED",
                  message: "Collection recorded",
                  serverAck: {
                    collectionId: "COL-SRV-001",
                    officialReceiptNumber: "OFF-REC-001",
                    erpVerificationStatus: "PENDING_VERIFICATION",
                  },
                }
              : {
                  operationId: op.operationId,
                  outcome: "ACCEPTED",
                  message: "Order synced",
                  serverAck: { orderNumber: "ORD-SRV-001" },
                }
          ),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res2 = await runPushSync(db, "sr-col-sync", okFetcher as unknown as typeof fetch);
    expect(res2.succeeded).toBe(2);

    const syncedOrder = await db.order_drafts.findOne(orderDraft.clientOrderUuid).exec();
    const syncedCol = await db.cash_collections.findOne(col1.clientCollectionUuid).exec();
    expect(syncedOrder?.syncStatus).toBe("SYNCED");
    expect(syncedCol?.syncStatus).toBe("synced");
    expect(syncedCol?.officialReceiptNumber).toBe("OFF-REC-001");
    expect(syncedCol?.erpVerificationStatus).toBe("PENDING_VERIFICATION");

    // Rejection & resubmission test
    const col2 = await captureOfflineCashCollection(db, {
      userId: "sr-col-sync",
      collectorName: "SR Sync",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletId: "out-col-3",
      amount: 999,
    });

    const rejectFetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || "{}")) as {
        operations: Array<{ operationId: string }>;
      };
      return new Response(
        JSON.stringify({
          success: true,
          results: body.operations.map((op) => ({
            operationId: op.operationId,
            outcome: "VALIDATION_FAILED",
            message: "ERP rejected: invalid customer reference",
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    await runPushSync(db, "sr-col-sync", rejectFetcher as unknown as typeof fetch);
    const rejectedCol = await db.cash_collections.findOne(col2.clientCollectionUuid).exec();
    expect(rejectedCol?.syncStatus).toBe("sync_failed");
    expect(rejectedCol?.localStatus).toBe("REJECTED");
    expect(rejectedCol?.lastError).toContain("ERP rejected");

    const resubmitted = await resubmitRejectedCashCollection(db, {
      clientCollectionUuid: col2.clientCollectionUuid,
      userId: "sr-col-sync",
      amount: 950,
      notes: "Corrected amount",
    });
    expect(resubmitted.syncStatus).toBe("pending_sync");
    expect(resubmitted.amount).toBe(950);
    expect(resubmitted.idempotencyKey).not.toBe(col2.idempotencyKey);
  });

  it("enforces offline session expiry, tampering detection, and user/org isolation", () => {
    const storage = createMemoryStorage();
    const now = Date.UTC(2026, 11, 4, 10, 0, 0);

    const saved = saveOfflineSession(
      {
        id: "sr-user-1",
        businessId: "biz-1",
        dealershipId: "dlr-1",
        role: "SALES_REPRESENTATIVE",
        name: "SR Alpha",
        email: "sr@test.com",
      },
      storage,
      now,
      60_000 // 1 min TTL
    );
    expect(saved).not.toBeNull();

    // Valid within TTL for matching user & org
    expect(
      validateOfflineSession("sr-user-1", "biz-1", { storage, nowMs: now + 30_000 }).valid
    ).toBe(true);

    // Different user blocked
    const userMismatch = validateOfflineSession("sr-user-2", "biz-1", { storage, nowMs: now + 30_000 });
    expect(userMismatch.valid).toBe(false);
    if (!userMismatch.valid) expect(userMismatch.reason).toBe("USER_MISMATCH");

    // Different org blocked
    const orgMismatch = validateOfflineSession("sr-user-1", "biz-2", { storage, nowMs: now + 30_000 });
    expect(orgMismatch.valid).toBe(false);
    if (!orgMismatch.valid) expect(orgMismatch.reason).toBe("ORG_MISMATCH");

    // Expired after TTL
    const expired = validateOfflineSession("sr-user-1", "biz-1", { storage, nowMs: now + 120_000 });
    expect(expired.valid).toBe(false);
    if (!expired.valid) expect(expired.reason).toBe("EXPIRED");

    // Tampered storage blocked
    const raw = JSON.parse(storage.getItem("fsm_offline_session_v1") || "{}") as Record<string, unknown>;
    raw.userId = "sr-user-999";
    storage.setItem("fsm_offline_session_v1", JSON.stringify(raw));
    const tampered = validateOfflineSession("sr-user-999", "biz-1", { storage, nowMs: now + 10_000 });
    expect(tampered.valid).toBe(false);
    if (!tampered.valid) expect(tampered.reason).toBe("TAMPERED");

    clearOfflineSession(storage);
    expect(validateOfflineSession("sr-user-1", "biz-1", { storage }).valid).toBe(false);
  });

  it("verifies service worker precache routes, RSC caching, and API exclusion rules", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const sw = fs.readFileSync(swPath, "utf8");
    expect(sw).toContain('CACHE_VERSION = "fsm-shell-v2"');
    expect(sw).toContain('"/sr/home"');
    expect(sw).toContain('"/sr/orders"');
    expect(sw).toContain('"/sr/collections"');
    expect(sw).toContain('"/sr/outlets"');
    expect(sw).toContain('url.pathname.startsWith("/api/") || url.pathname.startsWith("/login")');
    expect(sw).toContain("PRECACHE_SR_ROUTES");
  });
});
