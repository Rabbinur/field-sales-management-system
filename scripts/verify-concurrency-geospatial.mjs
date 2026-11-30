import mongoose from "mongoose";

const uri = process.env.MONGODB_URL || "mongodb://localhost:27017/field-sales";

async function verifyLiveConcurrencyAndGeospatial() {
  console.log("Connecting to MongoDB Atlas for Concurrency & Geospatial Verification...");
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const visitsCollection = db.collection("visits");
  const outletsCollection = db.collection("outlets");

  console.log("\n=== 1. VERIFY DATABASE INDEXES ===");
  // Ensure partial unique index exists on visits
  try {
    await visitsCollection.createIndex(
      { srId: 1 },
      {
        unique: true,
        partialFilterExpression: { status: "IN_PROGRESS" },
        name: "unique_active_visit_per_sr",
      }
    );
    console.log("✓ Verified partial unique index: unique_active_visit_per_sr on visits");
  } catch (err) {
    console.log("Index already exists or created:", err.message);
  }

  // Ensure 2dsphere index exists on outlets
  try {
    await outletsCollection.createIndex({ location: "2dsphere" }, { sparse: true, name: "location_2dsphere" });
    console.log("✓ Verified 2dsphere index: location_2dsphere on outlets");
  } catch (err) {
    console.log("Index already exists or created:", err.message);
  }

  console.log("\n=== 2. CONCURRENT CHECK-IN ON SAME SR (TWO VISITS) ===");
  const testSrId = "test-sr-conc-999";
  const testVisit1 = "vst-conc-01";
  const testVisit2 = "vst-conc-02";

  // Clean up any stale test records
  await visitsCollection.deleteMany({ visitId: { $in: [testVisit1, testVisit2] } });

  // Insert two PLANNED visits for this SR
  await visitsCollection.insertMany([
    {
      visitId: testVisit1,
      outletId: "out-dhk-01",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
      srId: testSrId,
      plannedDate: "2026-11-30",
      status: "PLANNED",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      visitId: testVisit2,
      outletId: "out-dhk-02",
      dealershipId: "dlr-1",
      businessId: "mother-company-corp",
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
  const testVisit3 = "vst-conc-same-03";
  await visitsCollection.deleteMany({ visitId: testVisit3 });
  await visitsCollection.insertOne({
    visitId: testVisit3,
    outletId: "out-dhk-01",
    dealershipId: "dlr-1",
    businessId: "mother-company-corp",
    srId: "test-sr-same-888",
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
  const testOutletGeo = "out-geo-test-01";
  await outletsCollection.deleteMany({ outletId: testOutletGeo });
  await outletsCollection.insertOne({
    outletId: testOutletGeo,
    outletCode: "OUT-GEO-TEST",
    name: "Dhanmondi Test Geo Outlet",
    dealershipId: "dlr-1",
    businessId: "mother-company-corp",
    latitude: 23.7465,
    longitude: 90.3765,
    location: {
      type: "Point",
      coordinates: [90.3765, 23.7465], // [lng, lat]
    },
    status: "ACTIVE",
    createdAt: new Date(),
  });

  // Query outlets near Dhanmondi coordinates (within 2km = 2000 meters)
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

  // Clean up
  await visitsCollection.deleteMany({ visitId: { $in: [testVisit1, testVisit2, testVisit3] } });
  await outletsCollection.deleteMany({ outletId: testOutletGeo });
  console.log("✓ Cleaned up all verification test documents.");

  await mongoose.disconnect();
  console.log("\nAll live concurrency & geospatial validations passed 100%!");
}

verifyLiveConcurrencyAndGeospatial().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
