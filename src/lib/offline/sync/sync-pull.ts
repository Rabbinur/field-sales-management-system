import type { OfflineDatabase } from "../database/rxdb-client";
import type {
  OfflineBeatDoc,
  OfflineContextDoc,
  OfflineOutletDoc,
  OfflineProductDoc,
  OfflineRouteDoc,
  OfflineSyncMetaDoc,
  OfflineTargetDoc,
  OfflineVisitDoc,
  OfflineNotificationDoc,
  OfflineCashCollectionDoc,
} from "@/types/offline";

export interface PullSyncPayload {
  context?: OfflineContextDoc;
  beats?: OfflineBeatDoc[];
  routes?: OfflineRouteDoc[];
  outlets?: OfflineOutletDoc[];
  visits?: OfflineVisitDoc[];
  products?: OfflineProductDoc[];
  targets?: OfflineTargetDoc[];
  notifications?: OfflineNotificationDoc[];
  cashCollections?: OfflineCashCollectionDoc[];
  checkpointCursor?: string;
  nextCursor?: string;
  datasetVersion?: string;
  hasMore?: boolean;
}

export async function getSyncMeta(
  db: OfflineDatabase,
  userId: string
): Promise<OfflineSyncMetaDoc | null> {
  const doc = await db.sync_meta.findOne(`meta:${userId}`).exec();
  return doc ? (doc.toJSON() as OfflineSyncMetaDoc) : null;
}

async function saveSyncMeta(
  db: OfflineDatabase,
  meta: OfflineSyncMetaDoc
): Promise<void> {
  await db.sync_meta.upsert(meta);
}

export async function applyPullPayloadToRxDB(
  db: OfflineDatabase,
  userId: string,
  businessId: string,
  payload: PullSyncPayload
): Promise<number> {
  let count = 0;

  if (payload.context) {
    await db.sr_context.upsert(payload.context);
    count++;
  }
  if (payload.beats?.length) {
    await db.beats.bulkUpsert(payload.beats);
    count += payload.beats.length;
  }
  if (payload.routes?.length) {
    await db.routes.bulkUpsert(payload.routes);
    count += payload.routes.length;
  }
  if (payload.outlets?.length) {
    // Preserve locally dirty outlet edits until synced
    const dirtyDocs = await db.outlets.find({ selector: { localDirty: true } }).exec();
    const dirtyIds = new Set(dirtyDocs.map((d) => d.outletId));
    const safeOutlets = payload.outlets.filter((o) => !dirtyIds.has(o.outletId));
    if (safeOutlets.length > 0) {
      await db.outlets.bulkUpsert(safeOutlets);
      count += safeOutlets.length;
    }
  }
  if (payload.visits?.length) {
    const dirtyVisits = await db.visits.find({ selector: { localDirty: true } }).exec();
    const dirtyIds = new Set(dirtyVisits.map((d) => d.visitId));
    const safeVisits = payload.visits.filter((v) => !dirtyIds.has(v.visitId));
    if (safeVisits.length > 0) {
      await db.visits.bulkUpsert(safeVisits);
      count += safeVisits.length;
    }
  }
  if (payload.products?.length) {
    await db.products.bulkUpsert(payload.products);
    count += payload.products.length;
  }
  if (payload.targets?.length) {
    await db.targets.bulkUpsert(payload.targets);
    count += payload.targets.length;
  }
  if (payload.notifications?.length) {
    await db.notifications.bulkUpsert(payload.notifications);
    count += payload.notifications.length;
  }
  if (payload.cashCollections?.length) {
    // Preserve locally pending/syncing/failed collections so unsynced claims are never overwritten
    const pendingCols = await db.cash_collections
      .find({ selector: { syncStatus: { $in: ["pending_sync", "syncing", "sync_failed", "conflict"] } } })
      .exec();
    const protectedIds = new Set(pendingCols.map((c) => c.clientCollectionUuid));
    const safeCols = payload.cashCollections.filter((c) => !protectedIds.has(c.clientCollectionUuid));
    if (safeCols.length > 0) {
      await db.cash_collections.bulkUpsert(safeCols);
      count += safeCols.length;
    }
  }

  const nowIso = new Date().toISOString();
  const cursor = payload.nextCursor || payload.checkpointCursor || nowIso;
  const existing = await getSyncMeta(db, userId);

  await saveSyncMeta(db, {
    metaKey: `meta:${userId}`,
    userId,
    businessId,
    cursor,
    datasetVersion: payload.datasetVersion || existing?.datasetVersion || "v1",
    lastSyncAt: nowIso,
    lastAttemptAt: nowIso,
    lastError: "",
    recordCount: count,
  });

  return count;
}

export async function runPullSync(
  db: OfflineDatabase,
  userId: string,
  businessId: string,
  fetcher: typeof fetch = fetch
): Promise<{ mode: "BOOTSTRAP" | "INCREMENTAL"; recordsUpdated: number }> {
  const meta = await getSyncMeta(db, userId);
  if (!meta?.cursor) {
    const res = await fetcher("/api/sync/bootstrap", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Bootstrap sync failed (${res.status})`);
    }
    const data = (await res.json()) as PullSyncPayload & { success: boolean; error?: string };
    if (!data.success) throw new Error(data.error || "Bootstrap sync rejected");
    const recordsUpdated = await applyPullPayloadToRxDB(db, userId, businessId, data);
    return { mode: "BOOTSTRAP", recordsUpdated };
  }

  let cursor = meta.cursor;
  let totalUpdated = 0;
  let pages = 0;
  let hasMore = true;

  while (hasMore && pages < 5) {
    pages++;
    const params = new URLSearchParams({ cursor, limit: "100" });
    const res = await fetcher(`/api/sync/pull?${params.toString()}`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Incremental pull failed (${res.status})`);
    }
    const data = (await res.json()) as PullSyncPayload & { success: boolean; error?: string };
    if (!data.success) throw new Error(data.error || "Incremental pull rejected");
    totalUpdated += await applyPullPayloadToRxDB(db, userId, businessId, data);
    cursor = data.nextCursor || cursor;
    hasMore = Boolean(data.hasMore);
  }

  return { mode: "INCREMENTAL", recordsUpdated: totalUpdated };
}
