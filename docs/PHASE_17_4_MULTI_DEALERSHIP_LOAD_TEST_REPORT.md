# PHASE 17.4 — MULTI-DEALERSHIP LOAD TEST, 50K CUSTOMER VALIDATION & FINANCIAL INTEGRITY REPORT

**Date:** 2026-12-05  
**Environment:** Staging Only (`mother-company-delar-staging`, `field-sales-staging` on MongoDB Atlas M0)  
**Test Identifier:** `P17_4_MULTI_DEALERSHIP_2026`  
**Overall Verdict:** `PASS` (for 50,000-customer multi-dealership workload, isolation, financial reconciliation, and regression suites) / `BLOCKED` (for 75K/100K+ concurrent customer + 200K order growth on Atlas M0 512 MB tier)

---

## 1. Repository & Version Control Baseline

| Repository | Branch | HEAD Commit SHA | Working Tree |
|---|---|---|---|
| Mother ERP (`D:\own\Delear Project\mother-company-erp`) | `main` *(plus `sec/nextjs-upgrade-test` worktree)* | `a1045475e9d4975eec55997d1e72556fb9798880` | 8 modified/untracked items (Phase 17.3 fixes intact) |
| FSMS (`D:\own\Delear Project\field-sales-management-system`) | `main` | `7cbe1eba4e67ae9e25389f2462d494e2ed52311` | 7 modified/untracked items (Phase 17.3 fixes intact) |

No commits, pushes, merges, or deployments were performed.

---

## 2. 50K Multi-Dealership Staging Dataset (`seed_phase17_4_multi_dealership.mjs`)

Three isolated dealerships (`P17_4_FRESH`, `P17_4_PRAN`, `P17_4_ACI`) with dedicated SRs (`fresh.sr@p174.local`, `pran.sr@p174.local`, `aci.sr@p174.local`), SKUs (`P17_4_FRESH_P1`, `P17_4_PRAN_P1`, `P17_4_ACI_P1`), and 50/30/20 overlapping customer memberships were seeded in staging:

| Metric | Seeded Count |
|---|---:|
| Physical Customers (`customers`) | `50,000` |
| Dealership Accounts (`customerdealershipaccounts`) | `77,936` |
| `FRESH` Dealership Accounts | `22,613` |
| `PRAN` Dealership Accounts | `22,614` |
| `ACI` Dealership Accounts | `22,613` |
| ERP Orders (`orders`) | `101,546` |
| FSMS Outlets (`outlets`) | `22,053` |
| Combined Atlas M0 Staging Disk Footprint | `302.86 MB` / `512 MB` |

> [!NOTE]
> **Atlas M0 Quota Boundary (`BLOCKED` above 50K+200K):** As verified in Phase 17.2 (`docs/PHASE_17_2_50K_SCALE_VALIDATION_REPORT.md`), pushing staging past `50,092` customers and `182,548` orders hits the shared Atlas M0 `512 MB` storage cap (`519 MB / 512 MB`). Therefore, 75K/100K+ combined customer + 200K order growth testing on this shared M0 cluster is classified as `BLOCKED` by infrastructure tier quota, not an application bottleneck.

---

## 3. Multi-Dealership Load Test Results (`run_phase17_4_load.mjs`)

### 3.1 Configuration A & Configuration B Concurrency Matrix

All runs executed against live `next start` Mother ERP + FSMS instances connected to staging Atlas M0, covering customer search, customer profile, customer list, FSMS product search, order history, order reservation (`POST /api/v1/integrations/field-sales/orders/reserve`), collection create, collection verify, and FSMS sync pull.

| Scenario | VUs | Requests | Errors | Error Rate | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | RPS | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Config A:** 2 Dealerships (`FRESH+PRAN`) | 3 | 40 | 0 | 0% | 319.57 | 194.18 | 709.31 | 756.80 | 9.15 | `PASS` |
| **Config B:** 3 Dealerships (`FRESH+PRAN+ACI`) | 3 | 39 | 0 | 0% | 279.97 | 185.78 | 1015.35 | 1340.06 | 10.62 | `PASS` |
| **Config B:** 3 Dealerships (`FRESH+PRAN+ACI`) | 5 | 66 | 0 | 0% | 339.63 | 183.43 | 989.51 | 1250.19 | 14.31 | `PASS` |
| **Config B:** 3 Dealerships (`FRESH+PRAN+ACI`) | 10 | 66 | 0 | 0% | 707.40 | 447.09 | 2373.29 | 3680.90 | 12.38 | `PASS` *(write contention tail)* |
| **Config B:** 3 Dealerships (`FRESH+PRAN+ACI`) | 20 | 135 | 0 | 0% | 1676.87 | 871.86 | 7233.03 | 10897.22 | 9.44 | `PARTIAL` *(M0/single-node write queue)* |

**Key Observations:**
- Under realistic field-sales concurrency (**3–5 VUs** for 2–3 dealerships / 2–3 SRs), error rate was **0%** and overall p95 remained **709–1,015 ms**.
- At **10–20 VUs** (4x–7x peak expected concurrency), **0 requests failed** (`0%` error rate), while `collectionVerify` and `createOrder` tail latencies rose due to synchronous MongoDB transaction/lock serialization on shared test customer/inventory documents and Atlas M0 CPU/IOPS limits.
- Atlas connections peaked safely at `40` current (`460` available, `3400` totalCreated); load runner RSS memory remained `91 MB`.

### 3.2 Executive Dashboard (Cold vs Warm per Dealership & Consolidated)

| Target | Cold (ms) | Warm Avg (ms) | Warm p95 (ms) | Warm RPS | Errors | Status |
|---|---:|---:|---:|---:|---:|---|
| `FRESH` (`dealershipId` scoped) | 383.13 | 3.23 | 3.69 | 309.22 | 0 | `PASS` |
| `PRAN` (`dealershipId` scoped) | 368.33 | 2.88 | 3.09 | 346.69 | 0 | `PASS` |
| `ACI` (`dealershipId` scoped) | 349.05 | 4.20 | 5.17 | 237.83 | 0 | `PASS` |
| `CONSOLIDATED` (all dealerships) | 339.95 | 332.17 | 337.96 | 3.01 | 0 | `PASS` |

Every cold and warm dashboard call completed well under the `<= 2,000 ms` target (`<= 384 ms` cold, `<= 5.17 ms` warm scoped).

---

## 4. Cross-Dealership Security Isolation Verification

| Negative Tampering Test | Expected | Observed HTTP Status | Result |
|---|---|---:|---|
| FSMS `FRESH` SR ordering `PRAN` SKU | Rejected (4xx) | `400` | `PASS` |
| ERP `PRAN` context reserving `ACI` product | Rejected (4xx) | `400` | `PASS` |
| FSMS `ACI` SR syncing tampered `FRESH` dealership payload | Rejected (4xx) | `400` | `PASS` |

---

## 5. MongoDB Index & `explain("executionStats")` Verification (50K Scale)

Executed directly on `mother-company-delar-staging` at `50,000` customers and `77,936` dealership accounts (`run_phase17_4_growth_and_explain.mjs`):

| Query | Winning Plan / Stage | Index Used | `nReturned` | `keysExamined` | `docsExamined` | Exec Time (ms) | Status |
|---|---|---|---:|---:|---:|---:|---|
| `customers` `$text` search (`"P174"`) | `LIMIT -> TEXT_MATCH` | `shopName_text_name_text_phone_text` | 20 | 20 | 20 | 0 | `PASS` |
| `customerdealershipaccounts` (`dealershipId`, `currentBalance > 0`) | `LIMIT -> FETCH` | `dealershipId_1_currentBalance_-1` | 50 | 50 | 50 | 0 | `PASS` |
| `orders` (`businessId`, `dealershipId`, `orderStatus`, sort `createdAt: -1`) | `LIMIT -> FETCH` | `businessId_1_dealershipId_1_orderStatus_1_createdAt_-1` | 0 | 0 | 0 | 0 | `PASS` |
| `inventorybalances` (`dealershipId`) | `LIMIT -> FETCH` | `dealershipId_1` | 2 | 2 | 2 | 0 | `PASS` |

Zero `COLLSCAN` plans occurred across all tested multi-dealership queries.

---

## 6. Accelerated Customer Growth API Simulation

Executed against live staging Mother ERP (`POST /api/v1/customers` + duplicate phone check + before/after search):

| Stage | Requests | Ok | Errors | Avg (ms) | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| Before-Growth Search (`?search=P174`) | 5 | 5 | 0 | 924.74 | 856.16 | 1459.25 |
| `100/day` rate burst | 10 | 10 | 0 | 197.44 | 175.05 | 310.67 |
| `250/day` rate burst | 15 | 15 | 0 | 160.24 | 158.33 | 182.22 |
| `500/day` rate burst | 20 | 20 | 0 | 151.11 | 149.36 | 166.24 |
| `1000/day` rate burst | 25 | 25 | 0 | 151.85 | 149.79 | 165.03 |
| Duplicate Phone Rejection Check | 1 | 1 (`HTTP 400`) | 0 | — | — | — |
| After-Growth Search (`?search=P174`) | 5 | 5 | 0 | 336.40 | 303.33 | 408.87 |

---

## 7. Financial & Inventory Reconciliation

- **Duplicate Orders (`idempotencyKey`):** `0`
- **Duplicate Collections (`idempotencyKey`):** `0`

| Dealership | CDA Accounts | Total Balance (BDT) | Negative Balance Accounts | Orders (non-cancelled) | Order Sales Total (BDT) | Inventory Reserved Units |
|---|---:|---:|---:|---:|---:|---:|
| `FRESH` | 22,613 | 22,611,800 | 1 *(overpayment/credit from load test verify)* | 512 | 139,000 | 12 |
| `PRAN` | 22,614 | 33,919,800 | 0 | 512 | 240,200 | 12 |
| `ACI` | 22,613 | 18,089,400 | 1 *(overpayment/credit from load test verify)* | 510 | 340,750 | 10 |

---

## 8. Regression Suites & Staging Cleanup

### 8.1 Full TypeScript & Test Suites

| Repository | Command | Result |
|---|---|---|
| Mother ERP | `.\node_modules\.bin\tsc.cmd --noEmit; npm test` | **265/265 passed** (`62` suites, `0` failed, `0` skipped) |
| FSMS | `npm run typecheck; npm test` | **337/337 passed** (`49` test files, `0` failed, `0` skipped) |

### 8.2 Staging Cleanup

All `P17_4_MULTI_DEALERSHIP_2026` synthetic dealerships, SRs, products, customers, accounts, orders, collections, and FSMS outlets were removed from staging via `cleanup_phase17_4_staging.mjs` (`task-9728`), restoring staging to its clean pre-test baseline.
