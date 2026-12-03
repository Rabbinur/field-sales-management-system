import { recordCacheEvent } from "@/lib/observability/perf-metrics";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  businessId: string;
  namespace: string;
}

const DEFAULT_MAX_ENTRIES = 1000;

/**
 * Bounded, tenant-isolated in-memory TTL cache.
 * Every cache key is strictly scoped by (namespace, businessId, key)
 * so cross-tenant data leakage is impossible.
 */
export class TenantCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;

  constructor(maxEntries = DEFAULT_MAX_ENTRIES) {
    this.maxEntries = maxEntries;
  }

  private buildKey(namespace: string, businessId: string, key: string): string {
    if (!businessId) {
      throw new Error("TenantCache requires a non-empty businessId");
    }
    return `${namespace}::${businessId}::${key}`;
  }

  get<T>(namespace: string, businessId: string, key: string): T | undefined {
    const fullKey = this.buildKey(namespace, businessId, key);
    const entry = this.store.get(fullKey);
    if (!entry) {
      recordCacheEvent(namespace, false);
      return undefined;
    }

    if (Date.now() >= entry.expiresAt) {
      this.store.delete(fullKey);
      recordCacheEvent(namespace, false);
      return undefined;
    }

    // Refresh LRU order
    this.store.delete(fullKey);
    this.store.set(fullKey, entry);
    recordCacheEvent(namespace, true);
    return entry.value as T;
  }

  set<T>(
    namespace: string,
    businessId: string,
    key: string,
    value: T,
    ttlMs: number
  ): void {
    const fullKey = this.buildKey(namespace, businessId, key);
    if (this.store.has(fullKey)) {
      this.store.delete(fullKey);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(fullKey, {
      value,
      expiresAt: Date.now() + Math.max(1, ttlMs),
      businessId,
      namespace,
    });
  }

  /**
   * Coalesces concurrent cache-miss loaders for the same tenant key (singleflight)
   * to prevent cache stampedes under burst concurrency.
   */
  async getOrSet<T>(
    namespace: string,
    businessId: string,
    key: string,
    ttlMs: number,
    loader: () => Promise<T>
  ): Promise<T> {
    const cached = this.get<T>(namespace, businessId, key);
    if (cached !== undefined) {
      return cached;
    }

    const fullKey = this.buildKey(namespace, businessId, key);
    const existingInflight = this.inflight.get(fullKey);
    if (existingInflight) {
      return existingInflight as Promise<T>;
    }

    const loadPromise = loader()
      .then((result) => {
        this.set(namespace, businessId, key, result, ttlMs);
        return result;
      })
      .finally(() => {
        this.inflight.delete(fullKey);
      });

    this.inflight.set(fullKey, loadPromise);
    return loadPromise;
  }

  invalidateKey(namespace: string, businessId: string, key: string): void {
    const fullKey = this.buildKey(namespace, businessId, key);
    this.store.delete(fullKey);
  }

  invalidateTenant(namespace: string, businessId?: string): void {
    for (const [fullKey, entry] of this.store.entries()) {
      if (
        entry.namespace === namespace &&
        (!businessId || entry.businessId === businessId)
      ) {
        this.store.delete(fullKey);
      }
    }
  }

  clearAll(): void {
    this.store.clear();
    this.inflight.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export const tenantCache = new TenantCache();
