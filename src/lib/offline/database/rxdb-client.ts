import { createRxDatabase, addRxPlugin, removeRxDatabase, type RxDatabase, type RxCollection, type RxStorage } from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { RxDBMigrationSchemaPlugin } from "rxdb/plugins/migration-schema";
import { RxDBQueryBuilderPlugin } from "rxdb/plugins/query-builder";
import { RxDBUpdatePlugin } from "rxdb/plugins/update";
import type {
  OfflineContextDoc,
  OfflineBeatDoc,
  OfflineRouteDoc,
  OfflineOutletDoc,
  OfflineVisitDoc,
  OfflineProductDoc,
  OfflineOrderDraftDoc,
  OfflineMutationDoc,
  OfflineSyncMetaDoc,
  OfflineConflictDoc,
  OfflineTargetDoc,
  OfflineNotificationDoc,
  OfflineCashCollectionDoc,
} from "@/types/offline";
import {
  srContextSchema,
  beatSchema,
  routeSchema,
  outletSchema,
  visitSchema,
  productSchema,
} from "../collections/schemas";
import {
  orderDraftSchema,
  mutationQueueSchema,
  syncMetaSchema,
  conflictSchema,
  targetSchema,
  notificationSchema,
  cashCollectionSchema,
} from "../collections/order-schemas";
import { outletMigrationStrategies, visitMigrationStrategies } from "./migrations";
import { classifyStorageError, OfflineStorageError } from "../storage/storage-guard";

export interface OfflineCollections {
  sr_context: RxCollection<OfflineContextDoc>;
  beats: RxCollection<OfflineBeatDoc>;
  routes: RxCollection<OfflineRouteDoc>;
  outlets: RxCollection<OfflineOutletDoc>;
  visits: RxCollection<OfflineVisitDoc>;
  products: RxCollection<OfflineProductDoc>;
  order_drafts: RxCollection<OfflineOrderDraftDoc>;
  mutation_queue: RxCollection<OfflineMutationDoc>;
  sync_meta: RxCollection<OfflineSyncMetaDoc>;
  conflicts: RxCollection<OfflineConflictDoc>;
  targets: RxCollection<OfflineTargetDoc>;
  notifications: RxCollection<OfflineNotificationDoc>;
  cash_collections: RxCollection<OfflineCashCollectionDoc>;
}

export type OfflineDatabase = RxDatabase<OfflineCollections>;

let pluginsRegistered = false;
function ensurePluginsRegistered() {
  if (pluginsRegistered) return;
  addRxPlugin(RxDBMigrationSchemaPlugin);
  addRxPlugin(RxDBQueryBuilderPlugin);
  addRxPlugin(RxDBUpdatePlugin);
  pluginsRegistered = true;
}

const ACTIVE_USER_STORAGE_KEY = "fsm_offline_active_user_v1";
const dbInstances = new Map<string, OfflineDatabase>();
const initPromises = new Map<string, Promise<OfflineDatabase>>();

export function getOfflineDbName(userId: string): string {
  const sanitized = userId.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 48);
  return `fsm_sr_offline_${sanitized}`;
}

export async function destroyOfflineDatabase(userId: string, storage?: RxStorage<unknown, unknown>): Promise<void> {
  const dbName = getOfflineDbName(userId);
  const existing = dbInstances.get(dbName);
  if (existing && !existing.closed) {
    await existing.close();
  }
  dbInstances.delete(dbName);
  initPromises.delete(dbName);

  try {
    await removeRxDatabase(dbName, storage ?? getRxStorageDexie());
  } catch {
    // Ignore if database did not exist yet
  }
}

async function createAndRegisterCollections(
  dbName: string,
  storage?: RxStorage<unknown, unknown>
): Promise<OfflineDatabase> {
  ensurePluginsRegistered();

  if (typeof window === "undefined" && typeof indexedDB === "undefined" && !storage) {
    throw new OfflineStorageError("Browser IndexedDB is unavailable in server context.", "INDEXEDDB_UNAVAILABLE");
  }

  const db = await createRxDatabase<OfflineCollections>({
    name: dbName,
    storage: storage ?? getRxStorageDexie(),
    multiInstance: false,
    ignoreDuplicate: false,
  });

  await db.addCollections({
    sr_context: { schema: srContextSchema },
    beats: { schema: beatSchema },
    routes: { schema: routeSchema },
    outlets: { schema: outletSchema, migrationStrategies: outletMigrationStrategies },
    visits: { schema: visitSchema, migrationStrategies: visitMigrationStrategies },
    products: { schema: productSchema },
    order_drafts: { schema: orderDraftSchema },
    mutation_queue: { schema: mutationQueueSchema },
    sync_meta: { schema: syncMetaSchema },
    conflicts: { schema: conflictSchema },
    targets: { schema: targetSchema },
    notifications: { schema: notificationSchema },
    cash_collections: { schema: cashCollectionSchema },
  });

  return db;
}

export async function initOfflineDatabase(
  userId: string,
  options?: { storage?: RxStorage<unknown, unknown> }
): Promise<OfflineDatabase> {
  if (!userId || !userId.trim()) {
    throw new OfflineStorageError("Authenticated userId is required to open offline database.", "UNKNOWN");
  }

  const dbName = getOfflineDbName(userId);
  const existing = dbInstances.get(dbName);
  if (existing && !existing.closed) {
    return existing;
  }
  if (existing && existing.closed) {
    dbInstances.delete(dbName);
    initPromises.delete(dbName);
  }

  // Enforce strict user/account switch isolation
  if (typeof window !== "undefined") {
    try {
      const previousUserId = window.sessionStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      if (previousUserId && previousUserId !== userId) {
        await destroyOfflineDatabase(previousUserId, options?.storage);
      }
      window.sessionStorage.setItem(ACTIVE_USER_STORAGE_KEY, userId);
    } catch {
      // sessionStorage may be restricted in some contexts
    }
  }

  const pending = initPromises.get(dbName);
  if (pending) return pending;

  const initTask = (async () => {
    try {
      const db = await createAndRegisterCollections(dbName, options?.storage);
      dbInstances.set(dbName, db);
      return db;
    } catch (err) {
      initPromises.delete(dbName);
      throw classifyStorageError(err);
    }
  })();

  initPromises.set(dbName, initTask);
  return initTask;
}

export function getActiveOfflineDatabase(userId: string): OfflineDatabase | null {
  const dbName = getOfflineDbName(userId);
  const db = dbInstances.get(dbName);
  return db && !db.closed ? db : null;
}

export async function clearAllOfflineUserData(userId?: string, storage?: RxStorage<unknown, unknown>): Promise<void> {
  if (userId) {
    await destroyOfflineDatabase(userId, storage);
  }
  for (const [name, db] of Array.from(dbInstances.entries())) {
    if (!db.closed) {
      await db.close();
    }
    dbInstances.delete(name);
    initPromises.delete(name);
    try {
      await removeRxDatabase(name, storage ?? getRxStorageDexie());
    } catch {
      // Ignore cleanup errors
    }
  }
  if (typeof window !== "undefined") {
    try {
      const prev = window.sessionStorage.getItem(ACTIVE_USER_STORAGE_KEY);
      if (prev) {
        await destroyOfflineDatabase(prev, storage);
      }
      window.sessionStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}
