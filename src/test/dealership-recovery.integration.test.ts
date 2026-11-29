import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";

// Load .env if not loaded yet
if (!process.env.MONGODB_URL && !process.env.MONGODB_URI) {
  try {
    const envFile = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envFile)) {
      const content = fs.readFileSync(envFile, "utf8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
          const [key, ...vals] = trimmed.split("=");
          if (key && !process.env[key.trim()]) {
            process.env[key.trim()] = vals.join("=").trim().replace(/^["']|["']$/g, "");
          }
        }
      }
    }
  } catch {
    // Ignore .env read error
  }
}

// Import ACTUAL production models and service
import { Dealership, DealershipRecovery, Organization } from "@/models";
import { DealershipService } from "@/lib/dealership/service";

const MONGODB_URI = process.env.MONGODB_URL || process.env.MONGODB_URI;

describe("Actual Production DealershipService Recovery Integration Test", () => {
  const testSuffix = crypto.randomUUID().slice(0, 6);
  const testBusinessId = `org-test-${testSuffix}`;
  const testDealershipId = `dlr-prod-int-${testSuffix}`;
  const testCode = `PROD-${testSuffix.toUpperCase()}`;

  let orphanDocId: string;
  let recoveryDocId: string;
  let legitDocId: string;
  const legitDealershipId = `dlr-prod-legit-${testSuffix}`;

  beforeAll(async () => {
    if (!MONGODB_URI) {
      throw new Error("MONGODB_URI is required to run real integration tests.");
    }
    // Connect to real MongoDB Atlas cluster
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    }

    // 1. Setup dedicated test tenant organization
    await Organization.findOneAndUpdate(
      { organizationId: testBusinessId },
      {
        $set: {
          organizationId: testBusinessId,
          name: `Integration Test Org ${testSuffix}`,
          code: `ORG-${testSuffix.toUpperCase()}`,
          status: "ACTIVE",
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true }
    );
  }, 20000);

  afterAll(async () => {
    try {
      // Deterministic cleanup: ensure all test records are completely removed
      await Dealership.deleteMany({ businessId: testBusinessId });
      await DealershipRecovery.deleteMany({ businessId: testBusinessId });
      await Organization.deleteOne({ organizationId: testBusinessId });
    } catch (cleanupErr) {
      console.error("Cleanup error in afterAll:", cleanupErr);
    } finally {
      // Disconnect cleanly
      await mongoose.disconnect();
    }
  }, 20000);

  it("1. Verifies real MongoDB persistence of orphaned dealership and recovery record", async () => {
    // 1. Create real orphaned dealership using production model
    const orphan = await Dealership.create({
      dealershipId: testDealershipId,
      name: `Real Orphan Hub ${testSuffix}`,
      code: testCode,
      businessId: testBusinessId,
      contactPerson: "Production Test Contact",
      phone: "+8801700000000",
      email: `orphan-${testSuffix}@test.com`,
      address: "Integration Plot 500",
      city: "Dhaka",
      district: "Dhaka",
      region: "Central",
      status: "ACTIVE",
    });
    expect(orphan._id).toBeDefined();
    orphanDocId = orphan._id.toString();

    // 2. Persist real recovery record using production DealershipRecovery model
    const recovery = await DealershipRecovery.create({
      dealershipId: testDealershipId,
      dealershipDocId: orphanDocId,
      businessId: testBusinessId,
      failureReason: "Simulated membership synchronization failure during production integration test",
      cleanupStatus: "PENDING_CLEANUP",
      attemptCount: 1,
      lastAttemptedAt: new Date(),
      errorDetails: "Simulated membership write error",
    });
    expect(recovery._id).toBeDefined();
    recoveryDocId = recovery._id.toString();

    // 3. Query real MongoDB Atlas to verify durable persistence
    const queriedRecovery = await DealershipRecovery.findById(recoveryDocId).lean();
    expect(queriedRecovery).toBeDefined();
    expect(queriedRecovery?.dealershipId).toBe(testDealershipId);
    expect(queriedRecovery?.cleanupStatus).toBe("PENDING_CLEANUP");
    expect(queriedRecovery?.attemptCount).toBe(1);
    expect(queriedRecovery?.businessId).toBe(testBusinessId);
  });

  it("2. Invokes actual DealershipService.reconcileDealershipCleanup() and removes intended dealership", async () => {
    // Invoke the ACTUAL production DealershipService method against live MongoDB
    const result = await DealershipService.reconcileDealershipCleanup(
      testDealershipId,
      testBusinessId
    );

    expect(result.success).toBe(true);
    expect(result.resolved).toBe(true);
    expect(result.dealershipId).toBe(testDealershipId);

    // Verify dealership document is deleted from live MongoDB
    const dealershipExists = await Dealership.exists({ _id: orphanDocId });
    expect(dealershipExists).toBeNull();

    // Verify recovery record in live MongoDB is transitioned to RESOLVED
    const updatedRecovery = await DealershipRecovery.findById(recoveryDocId).lean();
    expect(updatedRecovery?.cleanupStatus).toBe("RESOLVED");
    expect(updatedRecovery?.resolvedAt).toBeDefined();
    expect(updatedRecovery?.attemptCount).toBeGreaterThanOrEqual(2);
  });

  it("3. Verifies repeated production method execution is idempotent", async () => {
    // Calling the production method again on the already RESOLVED record
    const repeatedResult = await DealershipService.reconcileDealershipCleanup(
      testDealershipId,
      testBusinessId
    );

    expect(repeatedResult.success).toBe(true);
    expect(repeatedResult.resolved).toBe(true);
    expect(repeatedResult.message).toContain("already previously resolved");

    // Recovery status remains RESOLVED
    const recheckedRecovery = await DealershipRecovery.findById(recoveryDocId).lean();
    expect(recheckedRecovery?.cleanupStatus).toBe("RESOLVED");
  });

  it("4. Verifies mismatched document ID or businessId cannot delete an unrelated dealership", async () => {
    // 1. Create a legitimate dealership that must NOT be deleted
    const legitDealership = await Dealership.create({
      dealershipId: legitDealershipId,
      name: `Legitimate Dealership ${testSuffix}`,
      code: `LEGIT-${testSuffix.toUpperCase()}`,
      businessId: testBusinessId,
      contactPerson: "Legit Owner",
      phone: "+8801700000001",
      email: `legit-${testSuffix}@test.com`,
      address: "Legit Road 10",
      city: "Chittagong",
      district: "Chittagong",
      region: "East",
      status: "ACTIVE",
    });
    expect(legitDealership._id).toBeDefined();
    legitDocId = legitDealership._id.toString();

    // 2. Create a recovery record pointing to an UNRELATED/NON-EXISTENT document ID
    const fakeObjectId = new mongoose.Types.ObjectId().toString();
    const unrelatedRecovery = await DealershipRecovery.create({
      dealershipId: legitDealershipId,
      dealershipDocId: fakeObjectId, // Non-matching docId!
      businessId: testBusinessId,
      failureReason: "Malicious or corrupt reconciliation test record",
      cleanupStatus: "PENDING_CLEANUP",
      attemptCount: 1,
      lastAttemptedAt: new Date(),
    });

    // 3. Attempt reconciliation
    const result = await DealershipService.reconcileDealershipCleanup(
      legitDealershipId,
      testBusinessId
    );

    // Because the dealership with legitDealershipId still exists (unmatched docId did not delete it),
    // reconciliation must detect it still exists and transition status to FAILED
    expect(result.resolved).toBe(false);

    // Verify legitimate dealership document was NEVER touched or deleted
    const legitStillExists = await Dealership.exists({ _id: legitDocId });
    expect(legitStillExists).not.toBeNull();

    // Verify recovery status is marked FAILED
    const failedRecovery = await DealershipRecovery.findById(unrelatedRecovery._id).lean();
    expect(failedRecovery?.cleanupStatus).toBe("FAILED");
  });
});
