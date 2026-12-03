import mongoose from "mongoose";

const uri =
  process.env.MONGODB_URL ||
  process.env.MONGODB_URI ||
  "mongodb://localhost:27017/field_sales_db";

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return Math.round(sorted[idx] * 100) / 100;
}

async function runConcurrencyRound(concurrency, totalOps, workerFn) {
  const latencies = [];
  let errors = 0;
  let nextIdx = 0;
  const startedAt = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= totalOps) break;
      const t0 = performance.now();
      try {
        await workerFn(idx);
      } catch {
        errors += 1;
      } finally {
        latencies.push(performance.now() - t0);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalMs = performance.now() - startedAt;
  const sorted = [...latencies].sort((a, b) => a - b);
  const mem = process.memoryUsage();

  return {
    concurrency,
    totalOps,
    errors,
    errorRatePct: Math.round((errors / totalOps) * 10000) / 100,
    totalMs: Math.round(totalMs * 100) / 100,
    throughputOpsPerSec: Math.round((totalOps / (totalMs / 1000)) * 100) / 100,
    p50Ms: percentile(sorted, 0.5),
    p95Ms: percentile(sorted, 0.95),
    p99Ms: percentile(sorted, 0.99),
    heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
    rssMb: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
  };
}

async function inspectExplain(db, collectionName, filter, sort) {
  const col = db.collection(collectionName);
  const cursor = sort ? col.find(filter).sort(sort).limit(20) : col.find(filter).limit(20);
  const plan = await cursor.explain("executionStats");
  const stats = plan.executionStats || {};
  const winning = plan.queryPlanner?.winningPlan || {};
  return {
    collection: collectionName,
    stage: winning.stage || winning.inputStage?.stage || "UNKNOWN",
    indexName:
      winning.inputStage?.indexName ||
      winning.inputStage?.inputStage?.indexName ||
      winning.indexName ||
      null,
    nReturned: stats.nReturned ?? 0,
    totalDocsExamined: stats.totalDocsExamined ?? 0,
    totalKeysExamined: stats.totalKeysExamined ?? 0,
    executionTimeMillis: stats.executionTimeMillis ?? 0,
  };
}

async function main() {
  await mongoose.connect(uri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    maxIdleTimeMS: 30000,
    serverSelectionTimeoutMS: 10000,
  });

  const db = mongoose.connection.db;
  const sampleBusiness = await db.collection("orders").findOne({}, { projection: { businessId: 1 } });
  const businessId = sampleBusiness?.businessId || "BIZ-DEMO-001";

  const explainResults = await Promise.all([
    inspectExplain(db, "orders", { businessId }, { createdAt: -1 }),
    inspectExplain(db, "products", { businessId, isActive: true }, { name: 1 }),
    inspectExplain(db, "notifications", { businessId, status: "UNREAD" }, { createdAt: -1 }),
    inspectExplain(db, "auditlogs", { businessId }, { occurredAt: -1 }),
  ]);

  const levels = [10, 25, 50, 100];
  const loadResults = [];
  for (const c of levels) {
    const res = await runConcurrencyRound(c, c * 4, async () => {
      await db
        .collection("products")
        .find({ businessId })
        .project({ metadata: 0 })
        .sort({ name: 1 })
        .limit(20)
        .toArray();
    });
    loadResults.push(res);
  }

  console.log(
    JSON.stringify(
      {
        host: mongoose.connection.host,
        businessId,
        explainResults,
        loadResults,
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Benchmark failed:", err);
  process.exit(1);
});
