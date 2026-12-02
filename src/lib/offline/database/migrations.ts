import type { MigrationStrategies } from "rxdb";

/**
 * Safe non-destructive schema migration strategies for RxDB collections.
 */
export const outletMigrationStrategies: MigrationStrategies = {
  1: (oldDoc: Record<string, unknown>) => ({
    ...oldDoc,
    notes: typeof oldDoc.notes === "string" ? oldDoc.notes : "",
    localDirty: Boolean(oldDoc.localDirty),
    isDeleted: Boolean(oldDoc.isDeleted),
  }),
};

export const visitMigrationStrategies: MigrationStrategies = {
  1: (oldDoc: Record<string, unknown>) => ({
    ...oldDoc,
    localOnly: Boolean(oldDoc.localOnly),
    localDirty: Boolean(oldDoc.localDirty),
    isDeleted: Boolean(oldDoc.isDeleted),
    checkInLatitude: oldDoc.checkInLatitude ?? null,
    checkInLongitude: oldDoc.checkInLongitude ?? null,
    checkInAccuracy: oldDoc.checkInAccuracy ?? null,
  }),
};
