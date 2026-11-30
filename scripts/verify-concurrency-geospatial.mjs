import crypto from "crypto";
import mongoose from "mongoose";

// 1. Resolve explicit test database URI
const cliArg = process.argv.find((arg) => arg.startsWith("--test-db-uri=") || arg.startsWith("--test-db-uri"));
let uri = null;
if (cliArg) {
  if (cliArg.includes("=")) {
    uri = cliArg.split("=")[1];
  } else {
    const nextIdx = process.argv.indexOf(cliArg) + 1;
    if (nextIdx < process.argv.length) uri = process.argv[nextIdx];
  }
}
if (!uri) {
  uri = process.env.TEST_MONGODB_URL;
}

if (!uri || !uri.trim()) {
  console.error("FATAL: Refusing execution.");
  console.error("A dedicated test database URI must be provided via TEST_MONGODB_URL or --test-db-uri.");
  console.error("Never run verification scripts against production databases.");
  process.exit(1);
}

// 2. Strictly validate database name
function extractDatabaseName(connectionString) {
  try {
    const parsed = new URL(connectionString);
    const db = parsed.pathname.replace(/^\//, "").split("?")[0];
    return db;
  } catch {
    const match = connectionString.match(/mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
    return match ? match[1] : "";
  }
}

const dbName = extractDatabaseName(uri.trim());
const isDbNameSafe =
  Boolean(dbName) &&
  /test/i.test(dbName) &&
  !["field-sales", "production", "prod", "main", "live"].includes(dbName.toLowerCase());

if (!isDbNameSafe) {
  console.error("FATAL: Refusing execution.");
  console.error(`Database name '${dbName || "UNKNOWN"}' is not authorized for verification.`);
  console.error("The target database name must contain 'test' (e.g., 'field-sales-test') and must not be a production database.");
  process.exit(1);
}

async function verifyLiveConcurrencyAndGeospatial() {
  console.log(`Connecting to verified test database: '${dbName}'...`);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;
  if (!db) throw new Error("Could not obtain database instance after connection.");

  const visitsCollection = db.collection("visits");
  const outletsCollection = db.collection("outlets");

  // Track exact created IDs for deterministic, safe cleanup
  const createdVisitIds = [];
  const createdOutletIds = [];

  try {
    console.log("\n=== 1. VERIFY DATABASE INDEXES ===");
    // Ensure index definitions exist
    await visitsCollection.createIndex(
      { srId: 1 },
      {
        unique: true,
        partialFilterExpression: { status: "IN_PROGRESS" },
        name: "unique_active_visit_per_sr",
      }
    );
    await outletsCollection.createIndex(
      { location: "2dsphere" },
      { sparse: true, name: "location_2dsphere" }
    );

    // Verify index definitions via listIndexes()
    const visitsIndexes = await visitsCollection.listIndexes().toArray();
    const hasSrIndex = visitsIndexes.some(
      (idx) =>
        idx.key?.srId === 1 &&
        idx.unique === true &&
        idx.partialFilterExpression?.status === "IN_PROGRESS"
    );
    if (!hasSrIndex) {
      throw new Error("Missing required index: unique_active_visit_per_sr (partial unique on srId where status == 'IN_PROGRESS')");
    }
    console.log("✓ Verified partial unique index: unique_active_visit_per_sr exists on visits");

    const outletsIndexes = await outletsCollection.listIndexes().toArray();
    const hasGeoIndex = outletsIndexes.some((idx) => idx.key?.location === "2dsphere");
    if (!hasGeoIndex) {
      throw new Error("Missing required index: location_2dsphere (2dsphere on location) on outlets");
    }
    console.log("✓ Verified 2dsphere index: location_2dsphere exists on outlets");

    console.log("\n=== 2. CONCURRENT CHECK-IN ON SAME SR (TWO VISITS) ===");
    const testSrId = `sr-test-${crypto.randomUUID()}`;
    const testVisit1 = `vst-test-${crypto.randomUUID()}`;
    const testVisit2 = `vst-test-${crypto.randomUUID()}`;

    // Track IDs before insert
    createdVisitIds.push(testVisit1, testVisit2);

    await visitsCollection.insertMany([
      {
        visitId: testVisit1,
        outletId: `out-test-${crypto.randomUUID().slice(0, 8)}`,
        dealershipId: "dlr-test-1",
        businessId: "test-corp",
        srId: testSrId,
        plannedDate: "2026-11-30",
        status: "PLANNED",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        visitId: testVisit2,
        outletId: `out-test-${crypto.randomUUID().slice(0, 8)}`,
        dealershipId: "dlr-test-1",
        businessId: "test-corp",
        srId: testSrId,
        plannedDate: "2026-11-30",
        status: "PLANNED",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    // Execute concurrent check-ins simultaneously
    const results = await Promise.allSettled([
      visitsCollection.findOneAndUpdate(
        { visitId: testVisit1, status: "PLANNED" },
        { $set: { status: "IN_PROGRESS", "checkIn.timestamp": new Date() } },
        { returnDocument: "after" }
      ),
      visitsCollection.findOneAndUpdate(
        { visitId: testVisit2, status: "PLANNED" },
        { $set: { status: "IN_PROGRESS", "checkIn.timestamp": new Date() } },
        { returnDocument: "after" }
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled" && r.value !== null);
    const rejected = results.filter((r) => r.status === "rejected");
    console.log(`Results: ${fulfilled.length} fulfilled, ${rejected.length} rejected by unique constraint.`);

    const inProgressDocs = await visitsCollection.find({ srId: testSrId, status: "IN_PROGRESS" }).toArray();
    console.log(`Count of IN_PROGRESS visits in database for test SR: ${inProgressDocs.length}`);
    if (inProgressDocs.length !== 1) {
      throw new Error(`FAILURE: Expected exactly 1 IN_PROGRESS visit, but found ${inProgressDocs.length}`);
    }
    console.log("✓ PASSED: Database concurrency constraint prevented multiple concurrent IN_PROGRESS visits!");

    console.log("\n=== 3. CONCURRENT CHECK-IN ON THE SAME VISIT ===");
    const testVisit3 = `vst-test-${crypto.randomUUID()}`;
    const testSameSrId = `sr-test-${crypto.randomUUID()}`;
    createdVisitIds.push(testVisit3);

    await visitsCollection.insertOne({
      visitId: testVisit3,
      outletId: `out-test-${crypto.randomUUID().slice(0, 8)}`,
      dealershipId: "dlr-test-1",
      businessId: "test-corp",
      srId: testSameSrId,
      plannedDate: "2026-11-30",
      status: "PLANNED",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const sameResults = await Promise.all([
      visitsCollection.findOneAndUpdate(
        { visitId: testVisit3, status: "PLANNED" },
        { $set: { status: "IN_PROGRESS", "checkIn.timestamp": new Date() } },
        { returnDocument: "after" }
      ),
      visitsCollection.findOneAndUpdate(
        { visitId: testVisit3, status: "PLANNED" },
        { $set: { status: "IN_PROGRESS", "checkIn.timestamp": new Date() } },
        { returnDocument: "after" }
      ),
    ]);

    const transitionsSucceeded = sameResults.filter((r) => r !== null).length;
    console.log(`Same-visit transitions succeeded: ${transitionsSucceeded} (expected exactly 1)`);
    if (transitionsSucceeded !== 1) {
      throw new Error(`FAILURE: Expected exactly 1 atomic transition for same visit, got ${transitionsSucceeded}`);
    }
    console.log("✓ PASSED: Atomic query prevented duplicate check-in on the same visit!");

    console.log("\n=== 4. GEOSPATIAL 2DSPHERE PROXIMITY QUERY ===");
    const testOutletGeo = `out-test-${crypto.randomUUID()}`;
    createdOutletIds.push(testOutletGeo);

    await outletsCollection.insertOne({
      outletId: testOutletGeo,
      outletCode: `OUT-GEO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
      name: "Dhanmondi Test Geo Outlet",
      dealershipId: "dlr-test-1",
      businessId: "test-corp",
      latitude: 23.7465,
      longitude: 90.3765,
      location: {
        type: "Point",
        coordinates: [90.3765, 23.7465], // [lng, lat]
      },
      status: "ACTIVE",
      createdAt: new Date(),
    });

    const nearbyOutlets = await outletsCollection
      .find({
        location: {
          $nearSphere: {
            $geometry: {
              type: "Point",
              coordinates: [90.3765, 23.7465],
            },
            $maxDistance: 2000,
          },
        },
      })
      .toArray();

    console.log(`Found ${nearbyOutlets.length} outlet(s) nearby using 2dsphere index.`);
    const foundTest = nearbyOutlets.find((o) => o.outletId === testOutletGeo);
    if (!foundTest) {
      throw new Error("FAILURE: 2dsphere proximity query did not return test outlet!");
    }
    console.log("✓ PASSED: Real 2dsphere index proximity search works accurately with GeoJSON Point coordinates!");
  } finally {
    console.log("\n=== 5. DURABLE CLEANUP ===");
    try {
      if (createdVisitIds.length > 0) {
        const delVisits = await visitsCollection.deleteMany({ visitId: { $in: createdVisitIds } });
        console.log(`✓ Cleaned up ${delVisits.deletedCount} test visit document(s).`);
      }
      if (createdOutletIds.length > 0) {
        const delOutlets = await outletsCollection.deleteMany({ outletId: { $in: createdOutletIds } });
        console.log(`✓ Cleaned up ${delOutlets.deletedCount} test outlet document(s).`);
      }
    } catch (cleanupErr) {
      console.error("Cleanup error in finally block:", cleanupErr);
    } finally {
      await mongoose.disconnect();
      console.log("✓ Disconnected from MongoDB test database.");
    }
  }

  console.log("\nAll live concurrency & geospatial validations passed 100%!");
}

verifyLiveConcurrencyAndGeospatial().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
