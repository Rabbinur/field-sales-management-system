/**
 * Production Dealership Recovery Integration Test Runner
 *
 * Runs the live integration test suite against MongoDB Atlas using:
 * - Actual production Mongoose models (Dealership, DealershipRecovery, Organization)
 * - Actual production DealershipService.reconcileDealershipCleanup() method
 * - Real live database assertions, atomic concurrency, idempotency, and isolation
 */

import { execSync } from "child_process";

console.log("\n================================================================================");
console.log("  EXECUTING PRODUCTION RECOVERY INTEGRATION TEST AGAINST LIVE MONGODB ATLAS");
console.log("================================================================================\n");

try {
  execSync("npx vitest run --config vitest.integration.config.ts", {
    stdio: "inherit",
    env: { ...process.env },
  });
  console.log("\n================================================================================");
  console.log("  ALL PRODUCTION DEALERSHIP RECOVERY INTEGRATION TESTS PASSED SUCCESSFULLY!");
  console.log("================================================================================\n");
} catch (error) {
  console.error("\n❌ Production Dealership Recovery Integration Test Failed.\n");
  process.exit(1);
}
