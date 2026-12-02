import "fake-indexeddb/auto";
import { describe, expect, it, afterEach } from "vitest";
import {
  clearAllOfflineUserData,
  initOfflineDatabase,
  getOfflineDbName,
} from "@/lib/offline/database/rxdb-client";
import {
  outletMigrationStrategies,
  visitMigrationStrategies,
} from "@/lib/offline/database/migrations";
import { classifyStorageError } from "@/lib/offline/storage/storage-guard";

describe("RxDB Offline Database, Migrations & Security Isolation", () => {
  afterEach(async () => {
    await clearAllOfflineUserData();
  });

  it("prevents duplicate database initialization for the same user", async () => {
    const db1 = await initOfflineDatabase("sr-user-1");
    const db2 = await initOfflineDatabase("sr-user-1");
    expect(db1).toBe(db2);
    expect(db1.name).toBe(getOfflineDbName("sr-user-1"));
  });

  it("persists data across database close and reload recovery", async () => {
    const db1 = await initOfflineDatabase("sr-reload-user");
    await db1.outlets.insert({
      outletId: "out-1",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      outletCode: "OUT-001",
      name: "Dhaka Mart",
      ownerName: "Karim",
      phone: "01700000000",
      address: "Dhaka",
      channelType: "RETAIL",
      assignedSrId: "sr-reload-user",
      assignedBeatId: "beat-1",
      notes: "Initial",
      status: "ACTIVE",
      localDirty: false,
      isDeleted: false,
      updatedAt: "2026-12-01T10:00:00.000Z",
    });

    await db1.close();

    const dbReloaded = await initOfflineDatabase("sr-reload-user");
    const found = await dbReloaded.outlets.findOne("out-1").exec();
    expect(found).not.toBeNull();
    expect(found?.name).toBe("Dhaka Mart");
  });

  it("applies safe non-destructive schema migrations v0 -> v1", () => {
    const migratedOutlet = outletMigrationStrategies[1](
      { outletId: "o1", name: "Store" },
      undefined as never
    );
    expect(migratedOutlet.notes).toBe("");
    expect(migratedOutlet.localDirty).toBe(false);
    expect(migratedOutlet.isDeleted).toBe(false);

    const migratedVisit = visitMigrationStrategies[1](
      { visitId: "v1", status: "PLANNED" },
      undefined as never
    );
    expect(migratedVisit.localOnly).toBe(false);
    expect(migratedVisit.checkInLatitude).toBeNull();
  });

  it("classifies quota and IndexedDB storage errors accurately", () => {
    const quotaErr = classifyStorageError(new Error("QuotaExceededError: storage quota reached"));
    expect(quotaErr.code).toBe("QUOTA_EXCEEDED");

    const idbErr = classifyStorageError(new Error("IndexedDB is not available"));
    expect(idbErr.code).toBe("INDEXEDDB_UNAVAILABLE");

    const corruptErr = classifyStorageError(new Error("Schema version mismatch"));
    expect(corruptErr.code).toBe("STORAGE_CORRUPTED");
  });

  it("isolates databases per user and wipes data cleanly on logout", async () => {
    const dbA = await initOfflineDatabase("user-alpha");
    await dbA.sr_context.insert({
      userId: "user-alpha",
      businessId: "biz-1",
      dealershipId: "dlr-1",
      dealershipName: "Hub A",
      srName: "Alpha",
      email: "a@test.com",
      role: "SALES_REPRESENTATIVE",
      allowedDealershipIds: ["dlr-1"],
      updatedAt: new Date().toISOString(),
    });

    await clearAllOfflineUserData("user-alpha");

    const dbB = await initOfflineDatabase("user-beta");
    const leaked = await dbB.sr_context.findOne("user-alpha").exec();
    expect(leaked).toBeNull();
  });
});
