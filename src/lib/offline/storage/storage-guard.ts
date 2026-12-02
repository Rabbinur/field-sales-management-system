export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  usageRatio: number;
  isNearQuota: boolean;
}

export class OfflineStorageError extends Error {
  public readonly code: "QUOTA_EXCEEDED" | "INDEXEDDB_UNAVAILABLE" | "STORAGE_CORRUPTED" | "UNKNOWN";

  constructor(
    message: string,
    code: "QUOTA_EXCEEDED" | "INDEXEDDB_UNAVAILABLE" | "STORAGE_CORRUPTED" | "UNKNOWN"
  ) {
    super(message);
    this.name = "OfflineStorageError";
    this.code = code;
  }
}

export function classifyStorageError(err: unknown): OfflineStorageError {
  if (err instanceof OfflineStorageError) return err;
  const message = err instanceof Error ? err.message : String(err || "Unknown storage error");
  const lower = message.toLowerCase();

  if (lower.includes("quota") || lower.includes("ns_error_dom_quota_reached")) {
    return new OfflineStorageError(
      "Device offline storage quota is full. Sync pending items or free device storage.",
      "QUOTA_EXCEEDED"
    );
  }
  if (lower.includes("indexeddb") && (lower.includes("not available") || lower.includes("disabled"))) {
    return new OfflineStorageError(
      "IndexedDB is unavailable in this browser context.",
      "INDEXEDDB_UNAVAILABLE"
    );
  }
  if (lower.includes("corrupt") || lower.includes("version") || lower.includes("schema")) {
    return new OfflineStorageError(
      `Offline database schema or storage error: ${message}`,
      "STORAGE_CORRUPTED"
    );
  }

  return new OfflineStorageError(message, "UNKNOWN");
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return null;
  }
  try {
    const estimate = await navigator.storage.estimate();
    const usageBytes = estimate.usage ?? 0;
    const quotaBytes = estimate.quota ?? 0;
    const usageRatio = quotaBytes > 0 ? usageBytes / quotaBytes : 0;
    return {
      usageBytes,
      quotaBytes,
      usageRatio,
      isNearQuota: usageRatio >= 0.85,
    };
  } catch {
    return null;
  }
}
