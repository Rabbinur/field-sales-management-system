import "fake-indexeddb/auto";
import { describe, expect, it, afterEach, vi } from "vitest";
import { clearAllOfflineUserData, initOfflineDatabase } from "@/lib/offline/database/rxdb-client";
import {
  captureOfflineOrder,
  createOfflineVisit,
  performOfflineCheckIn,
  performOfflineCheckOut,
} from "@/lib/offline/operations/field-actions";
import {
  cancelPendingMutation,
  listDueMutations,
  recoverStaleProcessingMutations,
} from "@/lib/offline/queue/mutation-queue";
import { executeSyncCycle } from "@/lib/offline/sync/sync-engine";
import { resolveSyncConflict } from "@/lib/offline/conflicts/conflict-service";

describe("Offline Field Operations, Mutation Queue, Sync Engine & Conflicts", () => {
  afterEach(async () => {
    await clearAllOfflineUserData();
    vi.restoreAllMocks();
  });

  it("captures visits, check-in/out, and all 3 order types offline in dependency order", async () => {
    const db = await initOfflineDatabase("sr-ops-1");
    const outlet = {
      outletId: "out-10",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletCode: "OUT-10",
      name: "Green Mart",
      ownerName: "Hasan",
      phone: "01711111111",
      address: "Mirpur",
      channelType: "RETAIL",
      assignedSrId: "sr-ops-1",
      assignedBeatId: "beat-1",
      notes: "",
      status: "ACTIVE",
      localDirty: false,
      isDeleted: false,
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    await db.outlets.insert(outlet);

    const visit = await createOfflineVisit(db, {
      userId: "sr-ops-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outlet,
      plannedDate: "2026-12-02",
    });

    await performOfflineCheckIn(db, {
      userId: "sr-ops-1",
      visitId: visit.visitId,
      latitude: 23.81,
      longitude: 90.41,
      accuracy: 10,
    });

    // Prevent duplicate check-in
    await expect(
      performOfflineCheckIn(db, {
        userId: "sr-ops-1",
        visitId: visit.visitId,
        latitude: 23.81,
        longitude: 90.41,
        accuracy: 10,
      })
    ).rejects.toThrow(/already/i);

    await captureOfflineOrder(db, {
      userId: "sr-ops-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      orderKind: "REGULAR_ORDER",
      outletId: outlet.outletId,
      outletName: outlet.name,
      items: [{ sku: "SKU-1", name: "Item 1", quantity: 2, unitPriceSnapshot: 100 }],
    });
    await captureOfflineOrder(db, {
      userId: "sr-ops-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      orderKind: "PRE_ORDER",
      outletId: outlet.outletId,
      outletName: outlet.name,
      items: [{ sku: "SKU-1", name: "Item 1", quantity: 3, unitPriceSnapshot: 100 }],
    });
    await captureOfflineOrder(db, {
      userId: "sr-ops-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      orderKind: "CUSTOM_ORDER",
      outletId: outlet.outletId,
      outletName: outlet.name,
      items: [],
      title: "Custom Banner",
      requestedQuantity: 5,
    });

    await performOfflineCheckOut(db, {
      userId: "sr-ops-1",
      visitId: visit.visitId,
      outcome: "ORDER_COLLECTED",
      notes: "Completed offline",
    });

    const due = await listDueMutations(db, "sr-ops-1", 20);
    expect(due.length).toBe(6);
    const visitOps = due.filter((m) => m.entityType === "VISIT").map((m) => m.operationType);
    expect(visitOps).toEqual(["CREATE_VISIT", "CHECK_IN", "CHECK_OUT"]);

    const drafts = await db.order_drafts.find().exec();
    expect(drafts.length).toBe(3);
  });

  it("recovers stale PROCESSING mutations and cancels only unaccepted operations", async () => {
    const db = await initOfflineDatabase("sr-recover-1");
    const order = await captureOfflineOrder(db, {
      userId: "sr-recover-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      orderKind: "PRE_ORDER",
      outletId: "out-1",
      outletName: "Store 1",
      items: [{ sku: "SKU-1", name: "Item 1", quantity: 1, unitPriceSnapshot: 50 }],
    });

    const mut = await db.mutation_queue.findOne({ selector: { entityId: order.clientOrderUuid } }).exec();
    expect(mut).not.toBeNull();
    await mut!.incrementalPatch({ status: "PROCESSING", processingToken: "crashed-worker" });

    const recovered = await recoverStaleProcessingMutations(db);
    expect(recovered).toBe(1);

    const cancelled = await cancelPendingMutation(db, mut!.operationId);
    expect(cancelled).toBe(true);
  });

  it("runs push/pull sync, handles price conflict, and resolves conflict manually", async () => {
    const db = await initOfflineDatabase("sr-sync-1");
    await captureOfflineOrder(db, {
      userId: "sr-sync-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      orderKind: "REGULAR_ORDER",
      outletId: "out-1",
      outletName: "Store 1",
      items: [{ sku: "SKU-1", name: "Item 1", quantity: 2, unitPriceSnapshot: 100 }],
    });

    const due = await listDueMutations(db, "sr-sync-1", 10);
    const opId = due[0].operationId;

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/sync/push")) {
        return new Response(
          JSON.stringify({
            success: true,
            results: [
              {
                operationId: opId,
                outcome: "CONFLICT",
                conflictType: "ORDER_PRICE_CHANGED",
                message: "Authoritative price changed from 200.00 to 220.00.",
                serverSnapshot: { authoritativeSubtotal: 220 },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          context: {
            userId: "sr-sync-1",
            businessId: "biz-1",
            dealershipId: "dlr-1",
            dealershipName: "Hub 1",
            srName: "SR One",
            email: "sr@test.com",
            role: "SALES_REPRESENTATIVE",
            allowedDealershipIds: ["dlr-1"],
            updatedAt: "2026-12-02T10:00:00.000Z",
          },
          beats: [],
          routes: [],
          outlets: [],
          visits: [],
          products: [],
          checkpointCursor: "2026-12-02T10:00:00.000Z",
          datasetVersion: "v1",
        }),
        { status: 200 }
      );
    });

    vi.stubGlobal("fetch", mockFetch);

    const summary = await executeSyncCycle(db, "sr-sync-1", "biz-1", mockFetch as unknown as typeof fetch);
    expect(summary.state).toBe("CONFLICTS_PENDING");
    expect(summary.conflictCount).toBe(1);

    const conflicts = await db.conflicts.find().exec();
    expect(conflicts.length).toBe(1);

    const resolved = await resolveSyncConflict(db, conflicts[0].conflictId, "CONFIRM_PRICE_CHANGE", "sr-sync-1");
    expect(resolved?.status).toBe("RESOLVED");

    const updatedMut = await db.mutation_queue.findOne(opId).exec();
    expect(updatedMut?.status).toBe("QUEUED");
    expect(JSON.parse(updatedMut!.payloadJson).confirmPriceChange).toBe(true);
  });
});
