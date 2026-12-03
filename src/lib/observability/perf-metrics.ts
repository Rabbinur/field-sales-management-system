export interface MetricStats {
  count: number;
  errorCount: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  p95Ms: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
}

interface MetricBucket {
  count: number;
  errorCount: number;
  totalMs: number;
  minMs: number;
  maxMs: number;
  samples: number[];
}

const MAX_SAMPLES = 200;
const SLOW_OP_THRESHOLD_MS = Number(process.env.PERF_SLOW_MS || 500);

const buckets = new Map<string, MetricBucket>();
const cacheCounters = new Map<string, { hits: number; misses: number }>();

function getOrCreateBucket(name: string): MetricBucket {
  let bucket = buckets.get(name);
  if (!bucket) {
    bucket = {
      count: 0,
      errorCount: 0,
      totalMs: 0,
      minMs: Number.POSITIVE_INFINITY,
      maxMs: 0,
      samples: [],
    };
    buckets.set(name, bucket);
  }
  return bucket;
}

export function recordTiming(
  name: string,
  durationMs: number,
  options?: { isError?: boolean; businessId?: string }
): void {
  const safeDuration = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
  const bucket = getOrCreateBucket(name);
  bucket.count += 1;
  if (options?.isError) {
    bucket.errorCount += 1;
  }
  bucket.totalMs += safeDuration;
  if (safeDuration < bucket.minMs) bucket.minMs = safeDuration;
  if (safeDuration > bucket.maxMs) bucket.maxMs = safeDuration;

  if (bucket.samples.length >= MAX_SAMPLES) {
    bucket.samples.shift();
  }
  bucket.samples.push(safeDuration);

  if (
    safeDuration >= SLOW_OP_THRESHOLD_MS &&
    process.env.NODE_ENV !== "test"
  ) {
    console.warn(
      JSON.stringify({
        type: "perf.slow_operation",
        operation: name,
        durationMs: Math.round(safeDuration * 100) / 100,
        businessId: options?.businessId ?? undefined,
        isError: Boolean(options?.isError),
      })
    );
  }
}

export async function measureAsync<T>(
  name: string,
  fn: () => Promise<T>,
  options?: { businessId?: string }
): Promise<T> {
  const start = performance.now();
  let isError = false;
  try {
    return await fn();
  } catch (err) {
    isError = true;
    throw err;
  } finally {
    const durationMs = performance.now() - start;
    recordTiming(name, durationMs, {
      isError,
      businessId: options?.businessId,
    });
  }
}

export function recordCacheEvent(namespace: string, hit: boolean): void {
  let entry = cacheCounters.get(namespace);
  if (!entry) {
    entry = { hits: 0, misses: 0 };
    cacheCounters.set(namespace, entry);
  }
  if (hit) {
    entry.hits += 1;
  } else {
    entry.misses += 1;
  }
}

function computeP95(samples: number[]): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return Math.round(sorted[idx] * 100) / 100;
}

export function getPerfSnapshot(): {
  operations: Record<string, MetricStats>;
  caches: Record<string, CacheStats>;
} {
  const operations: Record<string, MetricStats> = {};
  for (const [name, bucket] of buckets.entries()) {
    operations[name] = {
      count: bucket.count,
      errorCount: bucket.errorCount,
      minMs: bucket.minMs === Number.POSITIVE_INFINITY ? 0 : Math.round(bucket.minMs * 100) / 100,
      maxMs: Math.round(bucket.maxMs * 100) / 100,
      avgMs: bucket.count > 0 ? Math.round((bucket.totalMs / bucket.count) * 100) / 100 : 0,
      p95Ms: computeP95(bucket.samples),
    };
  }

  const caches: Record<string, CacheStats> = {};
  for (const [namespace, counts] of cacheCounters.entries()) {
    const total = counts.hits + counts.misses;
    caches[namespace] = {
      hits: counts.hits,
      misses: counts.misses,
      hitRate: total > 0 ? Math.round((counts.hits / total) * 10000) / 10000 : 0,
    };
  }

  return { operations, caches };
}

export function resetPerfMetrics(): void {
  buckets.clear();
  cacheCounters.clear();
}
