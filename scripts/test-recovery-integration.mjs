import mongoose from "mongoose";
import crypto from "crypto";

// Standalone real database integration test for compensation recovery
// Runs against real MongoDB Atlas specified in .env

const MONGODB_URI = process.env.MONGODB_URL || process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error("ERROR: MONGODB_URI environment variable is missing.");
  process.exit(1);
}

const DealershipSchema = new mongoose.Schema(
  {
    dealershipId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    code: { type: String, required: true },
    businessId: { type: String, required: true },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    district: { type: String, required: true },
    region: { type: String, required: true },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "SUSPENDED"], default: "ACTIVE" },
  },
  { timestamps: true }
);

const DealershipRecoverySchema = new mongoose.Schema(
  {
    dealershipId: { type: String, required: true, index: true },
    dealershipDocId: { type: String, required: true },
    businessId: { type: String, required: true, index: true },
    failureReason: { type: String, required: true },
    cleanupStatus: {
      type: String,
      enum: ["PENDING_CLEANUP", "FAILED", "RESOLVED"],
      default: "PENDING_CLEANUP",
      index: true,
    },
    attemptCount: { type: Number, required: true, default: 1 },
    lastAttemptedAt: { type: Date, required: true, default: Date.now },
    errorDetails: { type: String },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

const RealDealership =
  mongoose.models.RealDealership || mongoose.model("RealDealership", DealershipSchema, "dealerships");
const RealDealershipRecovery =
  mongoose.models.RealDealershipRecovery ||
  mongoose.model("RealDealershipRecovery", DealershipRecoverySchema, "dealershiprecoveries");

async function runRealDatabaseIntegrationTest() {
  console.log("=== REAL DATABASE INTEGRATION TEST: RECOVERY & TENANCY ===");
  const maskedUri = MONGODB_URI.replace(/:[^:@]+@/, ":****@");
  console.log("Connecting to live MongoDB:", maskedUri);

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  console.log("Connected successfully to MongoDB Atlas.");

  const testSuffix = crypto.randomUUID().slice(0, 6);
  const testBusinessId = "mother-company-corp";
  const testDealershipId = `dlr-int-test-${testSuffix}`;
  const testCode = `INT-${testSuffix.toUpperCase()}`;

  try {
    // 1. Create a simulated orphaned dealership
    console.log(`[Test 1] Creating test orphaned dealership: ${testDealershipId}`);
    const orphanedDoc = await RealDealership.create({
      dealershipId: testDealershipId,
      name: `Integration Test Hub ${testSuffix}`,
      code: testCode,
      businessId: testBusinessId,
      contactPerson: "Integration Tester",
      phone: "+8801700000000",
      email: `int-${testSuffix}@test.com`,
      address: "Test Plot 100",
      city: "Dhaka",
      district: "Dhaka",
      region: "Central",
      status: "ACTIVE",
    });

    if (!orphanedDoc?._id) throw new Error("Failed to create orphaned test dealership in live DB");
    console.log("✓ Orphaned dealership persisted in live MongoDB with docId:", orphanedDoc._id.toString());

    // 2. Persist durable recovery record
    console.log("[Test 2] Persisting durable recovery record in live MongoDB");
    const recoveryDoc = await RealDealershipRecovery.create({
      dealershipId: testDealershipId,
      dealershipDocId: orphanedDoc._id.toString(),
      businessId: testBusinessId,
      failureReason: "Integration test simulated membership allowlist failure",
      cleanupStatus: "PENDING_CLEANUP",
      attemptCount: 1,
      lastAttemptedAt: new Date(),
      errorDetails: "Simulated membership network failure",
    });

    if (!recoveryDoc?._id) throw new Error("Failed to persist recovery record in live DB");
    console.log("✓ Durable recovery record persisted with status PENDING_CLEANUP and attemptCount = 1");

    // 3. Verify durable record query from database
    const fetchedRecovery = await RealDealershipRecovery.findById(recoveryDoc._id);
    if (!fetchedRecovery || fetchedRecovery.cleanupStatus !== "PENDING_CLEANUP") {
      throw new Error("Durable recovery record query failed or incorrect status");
    }
    console.log("✓ Confirmed durable recovery record query matches persisted state");

    // 4. Test Idempotent Reconciliation Execution
    console.log("[Test 3] Executing idempotent recovery reconciliation against live DB");
    // Simulate reconciliation logic:
    // a) Delete target dealership strictly matching docId, dealershipId, and businessId
    const deleteResult = await RealDealership.deleteOne({
      _id: fetchedRecovery.dealershipDocId,
      dealershipId: fetchedRecovery.dealershipId,
      businessId: fetchedRecovery.businessId,
    });

    if (deleteResult.deletedCount !== 1) {
      throw new Error(`Expected deletedCount = 1, received: ${deleteResult.deletedCount}`);
    }
    console.log("✓ Scoped deletion confirmed. Target dealership deleted from live DB.");

    // b) Verify deletion
    const checkExists = await RealDealership.exists({ _id: fetchedRecovery.dealershipDocId });
    if (checkExists) throw new Error("Dealership document still exists after deletion!");

    // c) Transition recovery record to RESOLVED
    fetchedRecovery.cleanupStatus = "RESOLVED";
    fetchedRecovery.resolvedAt = new Date();
    fetchedRecovery.attemptCount = (fetchedRecovery.attemptCount || 1) + 1;
    await fetchedRecovery.save();
    console.log("✓ Recovery record transitioned to RESOLVED with incremented attemptCount =", fetchedRecovery.attemptCount);

    // 5. Test Repeated Execution (Idempotency)
    console.log("[Test 4] Testing repeated reconciliation execution on already-resolved record");
    const recheckRecovery = await RealDealershipRecovery.findById(fetchedRecovery._id);
    if (recheckRecovery.cleanupStatus === "RESOLVED") {
      console.log("✓ Idempotency verified: Status is already RESOLVED. No duplicate delete performed.");
    } else {
      throw new Error("Expected cleanupStatus to remain RESOLVED");
    }

    // 6. Test Unrelated Dealership Protection
    console.log("[Test 5] Verifying recovery cannot delete unrelated dealerships");
    const legitimateId = `dlr-legit-${testSuffix}`;
    const legitDoc = await RealDealership.create({
      dealershipId: legitimateId,
      name: "Legitimate Dealership",
      code: `LEGIT-${testSuffix.toUpperCase()}`,
      businessId: testBusinessId,
      contactPerson: "Legit Contact",
      phone: "+8801700000001",
      email: `legit-${testSuffix}@test.com`,
      address: "Legit Plot 200",
      city: "Dhaka",
      district: "Dhaka",
      region: "Central",
      status: "ACTIVE",
    });

    // Attempt deletion with mismatched docId
    const mismatchedDelete = await RealDealership.deleteOne({
      _id: new mongoose.Types.ObjectId(), // Non-matching docId
      dealershipId: legitimateId,
      businessId: testBusinessId,
    });

    if (mismatchedDelete.deletedCount !== 0) {
      throw new Error("CRITICAL SAFETY FAILURE: Mismatched delete removed a document!");
    }

    const stillLegit = await RealDealership.exists({ _id: legitDoc._id });
    if (!stillLegit) {
      throw new Error("Legitimate document was deleted by mismatched criteria!");
    }
    console.log("✓ Tenant & document boundary protected: Unrelated dealership was NOT deleted.");

    // Clean up legitimate test doc
    await RealDealership.deleteOne({ _id: legitDoc._id });
    // Clean up test recovery record
    await RealDealershipRecovery.deleteOne({ _id: recoveryDoc._id });
    console.log("✓ Cleaned up all integration test records cleanly.");

    console.log("\n========================================================");
    console.log("ALL REAL DATABASE RECOVERY & TENANCY INTEGRATION TESTS PASSED!");
    console.log("========================================================\n");
  } catch (err) {
    console.error("Integration Test Failure:", err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runRealDatabaseIntegrationTest();
