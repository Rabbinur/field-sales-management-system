# PHASE 17.4.1 — PERFORMANCE GAP CLOSURE, FINANCIAL RECONCILIATION & FINAL VALIDATION REPORT

**Date:** 2026-12-05 / 2026-12-06  
**Environment:** Staging Only (`mother-company-delar-staging`, `field-sales-staging` on MongoDB Atlas M0)  
**Preserved Phase 17.4 Baseline:** `50,000` physical customers, `77,817–77,936` dealership accounts (`FRESH`, `PRAN`, `ACI`), `2–3 VU` realistic workload `0%` errors, `10 VU` aggregate p95 `2,373 ms`, `20 VU` aggregate p95 `7,233 ms`, `302.86 MB / 512 MB` M0 peak footprint, zero duplicate orders/collections.  
**Overall Readiness Classification:** **`PARTIAL`** (Core 2–3 VU multi-dealership operations, per-dealership dashboards, financial double-entry/overpayment accounting, and both production builds/test suites **PASS**; Consolidated Executive Dashboard 500 error, concurrent `POST /api/v1/customers` `3–6.3%` error rate at 5 VUs, legacy untagged records backfill, and Atlas M0 `512 MB` storage cap remain open blockers before full production sign-off).

---

## 1. Per-Endpoint Latency Breakdown (50K Multi-Dealership Scale)

Each endpoint was benchmarked **independently** across **3, 5, 10, and 20 VUs** against `50,000` physical customers and `77,817` dealership accounts (`task-9781` and `paymentLedgerBench` in `task-9803`).

### 1.1 Summary Table (Overall Across `FRESH`, `PRAN`, `ACI`)

| Endpoint | 3 VUs (p50 / p95 / p99 ms, RPS, Err) | 5 VUs (p50 / p95 / p99 ms, RPS, Err) | 10 VUs (p50 / p95 / p99 ms, RPS, Err) | 20 VUs (p50 / p95 / p99 ms, RPS, Err) | Verdict |
|---|---|---|---|---|---|
| **Customer Search** (`GET /api/v1/customers?search=P174`) | `348.7 / 392.5 / 392.5` (`8.55`, `0%`) | `275.3 / 296.7 / 299.1` (`17.37`, `0%`) | `297.1 / 353.0 / 356.7` (`30.85`, `0%`) | `571.5 / 733.5 / 951.3` (`30.99`, `0%`) | `PASS` |
| **Customer Profile** (`GET /api/v1/customers/:id/profile`) | `129.7 / 156.2 / 156.2` (`22.00`, `0%`) | `200.7 / 754.6 / 759.5` (`10.77`, `0%`) | `906.1 / 954.9 / 963.0` (`12.58`, `0%`) | `1856.5 / 1888.6 / 1903.6` (`11.53`, `0%`) | `PASS` |
| **Customer List** (`GET /api/v1/customers?limit=20`) | `84.1 / 421.1 / 421.1` (`17.62`, `0%`) | `88.4 / 116.9 / 124.2` (`50.99`, `0%`) | `96.1 / 384.1 / 400.4` (`55.55`, `0%`) | `181.4 / 649.6 / 689.4` (`66.15`, `0%`) | `PASS` |
| **Product Search** (`FSMS GET /api/products`) | `195.1 / 481.5 / 481.5` (`10.15`, `0%`) | `194.7 / 306.3 / 310.8` (`21.91`, `0%`) | `254.3 / 820.6 / 856.3` (`21.05`, `0%`) | `1004.7 / 1787.7 / 1851.4` (`16.85`, `0%`) | `PASS` |
| **Order History** (`GET /api/v1/orders?dealershipId=...`) | `129.5 / 182.0 / 182.0` (`21.88`, `0%`) | `133.7 / 287.1 / 293.1` (`29.52`, `0%`) | `187.7 / 623.4 / 703.3` (`23.30`, `0%`) | `547.4 / 949.6 / 1003.1` (`26.24`, `0%`) | `PASS` |
| **Payment Ledger** (`GET /api/v1/payments/customer`) | `97.2 / 2091.5 / 2091.5` (`5.01`, `0%`) | `120.4 / 749.3 / 752.1` (`18.29`, `0%`) | `246.4 / 794.7 / 809.7` (`20.42`, `0%`) | `972.2 / 1000.6 / 1026.1` (`20.45`, `0%`) | `PASS` *(3VU cold)* |
| **FSMS Sync Pull** (`FSMS GET /api/sync/pull`) | `178.6 / 557.2 / 557.2` (`10.97`, `0%`) | `166.2 / 721.7 / 740.1` (`15.77`, `0%`) | `944.7 / 993.8 / 1007.5` (`10.72`, `0%`) | `1167.8 / 1993.9 / 2087.6` (`13.02`, `0%`) | `PASS` |
| **Order Reserve** (`POST .../orders/reserve`) | `724.0 / 1031.1 / 1031.1` (`3.42`, `0%`) | `734.7 / 811.4 / 811.4` (`6.47`, `0%`) | `1009.2 / 1790.7 / 1818.8` (`7.19`, `0%`) | `2781.6 / 2835.5 / 2836.0` (`7.27`, `3.33%`) | `PARTIAL` *(1/30 err @ 20VU)* |
| **Collection Create** (`POST .../collections`) | `193.6 / 221.6 / 221.6` (`14.51`, `0%`) | `192.0 / 243.4 / 243.4` (`22.55`, `0%`) | `195.2 / 214.5 / 216.2` (`46.65`, `0%`) | `674.3 / 789.2 / 795.0` (`21.03`, `0%`) | `PASS` |
| **Collection Verify** (`POST .../collections/:id/verify`) | `663.0 / 1516.0 / 1516.0` (`2.75`, `0%`) | `1068.8 / 3213.2 / 3213.2` (`2.85`, `0%`) | `3270.6 / 8885.0 / 8885.0` (`2.03`, `0%`) | `7067.2 / 10311.0 / 10311.0` (`1.75`, `0%`) | `PARTIAL` *(>=5VU write queue)* |
| **Fresh Dashboard** (`?dealershipId=FRESH`) | `7.4 / 403.4 / 403.4` (`22.29`, `0%`) | `16.8 / 19.4 / 19.4` (`282.55`, `0%`) | `31.2 / 43.4 / 46.2` (`296.90`, `0%`) | `67.6 / 87.8 / 94.7` (`261.50`, `0%`) | `PASS` |
| **PRAN Dashboard** (`?dealershipId=PRAN`) | `4.6 / 407.7 / 407.7` (`22.08`, `0%`) | `15.3 / 18.3 / 18.3` (`299.84`, `0%`) | `29.1 / 31.8 / 31.9` (`329.35`, `0%`) | `65.1 / 92.1 / 108.9` (`261.46`, `0%`) | `PASS` |
| **ACI Dashboard** (`?dealershipId=ACI`) | `6.9 / 397.7 / 397.7` (`22.63`, `0%`) | `12.6 / 16.2 / 16.2` (`345.63`, `0%`) | `30.5 / 33.5 / 36.2` (`304.33`, `0%`) | `58.6 / 68.4 / 111.0` (`314.66`, `0%`) | `PASS` |
| **Consolidated Dashboard** (`no dealershipId`) | `0 / 0 / 0` (`8.10`, `100%` HTTP 500) | `0 / 0 / 0` (`9.81`, `100%` HTTP 500) | `0 / 0 / 0` (`7.93`, `100%` HTTP 500) | `0 / 0 / 0` (`7.67`, `100%` HTTP 500) | `FAIL` *(HTTP 500 CastError)* |

### 1.2 Per-Dealership Breakdown (`FRESH` / `PRAN` / `ACI` at 3 VUs & 20 VUs)

| Endpoint | Dealership | 3 VU (p50 / p95 / p99 ms, Err) | 20 VU (p50 / p95 / p99 ms, Err) |
|---|---|---|---|
| **Customer Search** | `FRESH` / `PRAN` / `ACI` | `345.6/392.5/392.5 (0)` \| `325.4/373.1/373.1 (0)` \| `348.7/385.5/385.5 (0)` | `575.0/733.5/740.6 (0)` \| `570.5/731.4/739.4 (0)` \| `573.1/733.5/951.3 (0)` |
| **Customer Profile** | `FRESH` / `PRAN` / `ACI` | `128.3/145.0/145.0 (0)` \| `124.6/152.7/152.7 (0)` \| `133.0/156.2/156.2 (0)` | `1837.9/1888.6/1903.6 (0)` \| `1859.6/1888.7/1894.2 (0)` \| `1852.2/1888.5/1891.4 (0)` |
| **Customer List** | `FRESH` / `PRAN` / `ACI` | `83.2/84.5/84.5 (0)` \| `82.6/86.8/86.8 (0)` \| `84.1/421.1/421.1 (0)` | `182.2/649.6/689.4 (0)` \| `179.9/648.1/673.7 (0)` \| `181.4/652.3/663.7 (0)` |
| **Product Search** | `FRESH` / `PRAN` / `ACI` | `186.8/481.5/481.5 (0)` \| `193.1/434.8/434.8 (0)` \| `195.1/417.7/417.7 (0)` | `1005.2/1781.3/1787.7 (0)` \| `1002.7/1806.4/1851.4 (0)` \| `1004.7/1775.4/1829.5 (0)` |
| **Order History** | `FRESH` / `PRAN` / `ACI` | `129.5/159.2/159.2 (0)` \| `98.2/169.1/169.1 (0)` \| `105.2/182.0/182.0 (0)` | `541.8/927.9/944.3 (0)` \| `561.4/949.8/959.0 (0)` \| `534.1/953.5/1003.1 (0)` |
| **Payment Ledger** | `FRESH` / `PRAN` / `ACI` | `92.5/2091.5/2091.5 (0)` \| `91.4/2088.6/2088.6 (0)` \| `97.2/2085.8/2085.8 (0)` | `971.4/996.3/998.7 (0)` \| `973.2/1001.4/1013.7 (0)` \| `974.2/1006.5/1026.1 (0)` |
| **FSMS Sync Pull** | `FRESH` / `PRAN` / `ACI` | `151.3/203.9/203.9 (0)` \| `184.2/557.2/557.2 (0)` \| `178.6/550.2/550.2 (0)` | `1176.7/1964.3/2008.8 (0)` \| `1158.4/2014.2/2087.6 (0)` \| `1167.8/1948.4/2053.9 (0)` |
| **Order Reserve** | `FRESH` / `PRAN` / `ACI` | `655.4/1031.1/1031.1 (0)` \| `660.3/994.5/994.5 (0)` \| `724.0/978.9/978.9 (0)` | `2781.6/2823.3/2823.3 (1)` \| `2230.6/2831.9/2831.9 (0)` \| `2789.3/2836.0/2836.0 (0)` |
| **Collection Create** | `FRESH` / `PRAN` / `ACI` | `193.6/214.0/214.0 (0)` \| `180.5/221.6/221.6 (0)` \| `191.6/212.6/212.6 (0)` | `674.3/789.2/789.2 (0)` \| `658.8/765.8/765.8 (0)` \| `666.0/795.0/795.0 (0)` |
| **Collection Verify** | `FRESH` / `PRAN` / `ACI` | `663.0/1516.0/1516.0 (0)` \| `637.9/907.2/907.2 (0)` \| `634.3/1196.3/1196.3 (0)` | `7364.7/9360.8/9360.8 (0)` \| `4730.4/8614.0/8614.0 (0)` \| `6505.3/10311.0/10311.0 (0)` |

---

## 2. Daily Customer Growth Simulation (Actual 30-Day Counts)

To stay safely within the Atlas M0 `512 MB` cap while validating actual 30-day customer growth counts (`3,000`, `7,500`, `15,000`, `30,000`), each scenario accumulated Days 1–29 in `Customer` + `CustomerDealershipAccount`, executed live Day-30 `POST /api/v1/customers` requests (5 concurrent VUs) alongside concurrent SR search and duplicate phone checks, measured search latency **before, during, and after**, and cleaned up between stages (`task-9803`).

| Scenario (30-Day Target) | Accumulated + Day-30 API | Day-30 API Ok / Err | Day-30 Create (avg / p95 ms) | Dup Phone Check | Search p95 Before -> During -> After (ms) | Peak Disk (MB) | Status |
|---|---:|---:|---:|---:|---:|---:|---|
| **100/day × 30d (`3,000`)** | `2,900 + 100` | `97 / 3` (`3.0%`) | `289.7 / 2008.8` | `400` | `261.6 -> 1959.6 -> 122.5` | `283.03` | `PARTIAL` |
| **250/day × 30d (`7,500`)** | `7,250 + 250` | `243 / 7` (`2.8%`) | `150.1 / 197.4` | `400` | `2262.0 -> 295.3 -> 111.5` | `283.02` | `PARTIAL` |
| **500/day × 30d (`15,000`)** | `14,500 + 500` | `478 / 22` (`4.4%`) | `148.4 / 199.1` | `400` | `2050.0 -> 268.4 -> 129.1` | `282.84` | `PARTIAL` |
| **1,000/day × 30d (`30,000`)** | `29,000 + 1,000` | `937 / 63` (`6.3%`) | `152.5 / 222.2` | `400` | `5346.9 -> 513.9 -> 205.6` | `309.02` | `PARTIAL` |

**Finding:** Search performance stayed fast after growth (`111.5–205.6 ms` p95) and duplicate phone enforcement returned `HTTP 400` in every stage. However, concurrent `POST /api/v1/customers` at 5 VUs exhibited `2.8%–6.3%` HTTP 400 errors due to auto-generated `customerCode` / sequence contention under parallel creation.

---

## 3. Financial Reconciliation & Negative-Balance Investigation

### 3.1 Accounting Model & Negative-Balance Root Cause (`PaymentService.ts`)

Inspection of `D:\own\Delear Project\mother-company-erp\src\services\PaymentService.ts` and `DeliveryCollectionSyncService.ts` plus controlled live verification in staging (`negativeBalanceAudit` in `task-9803`) confirmed:
- **Overpayment / Advance Credit Representation:** `PaymentService.recordCustomerPayment` decrements `CustomerDealershipAccount.currentBalance` via `$inc: { currentBalance: -amount }` without clamping at `0`. A **negative `currentBalance` represents a valid customer advance/credit balance** (overpayment relative to current receivable).
- **Controlled Reproduction (`FRESH` customer `6b1448ef0b654c61941ce20f`):**
  - Initial `currentBalance`: `BDT 800`
  - Reserved order (`orders/reserve`, `grandTotal: BDT 125`; reservations do not debit `currentBalance` until invoiced/confirmed)
  - Verified overpayment collection: `BDT 1,225` (`verifyFirstStatus: 200`)
  - Resulting `currentBalance`: **`BDT -425`** (`800 - 1,225 = -425`, matching expected advance credit)
  - Idempotency replay (`verifyReplayStatus: 200`): `DeliveryCollectionSyncService.verifyCollection` short-circuited on `status === "verified"`, preventing double-decrementing `currentBalance` (`Payment` ID `6b1455dce1c53daed29f0a41` created once).
  - **Double-Entry Journal (`6b1455dce1c53daed29f0a40`):** `journalDebits: BDT 1,225` (Cash/Asset), `journalCredits: BDT 1,225` (Accounts Receivable), `journalBalanced: true`.
  - **Cross-Dealership Isolation:** `crossDealershipBalanceChanged: false` (`PRAN` and `ACI` balances for the same physical customer remained untouched).
- **Root Cause of Phase 17.4 Negative Balances:** During the Phase 17.4 load test, `collectionVerify` repeatedly verified `100 BDT` collections against a single `CustomerDealershipAccount` per dealership, driving `FRESH` and `ACI` test accounts into valid advance-credit negative balances.

### 3.2 Per-Dealership Reconciliation Snapshot (50K Dataset in `task-9803`)

| Dealership | CDA Accounts | Invoiced/Active Orders (`count`) | Invoiced Sales (BDT) | Verified Collections (`count` / BDT) | Returns / Credits (BDT) | Closing Outstanding (BDT) | Negative Accounts | Status |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **FRESH** | 22,573 | 523 | 140,375 | 19 / 2,125 | 0 | 22,570,875 *(seeded opening `22,573,000` - `2,125`)* | 1 | `PASS` |
| **PRAN** | 22,574 | 522 | 242,450 | 17 / 850 | 0 | 33,860,150 *(seeded opening `33,861,000` - `850`)* | 0 | `PASS` |
| **ACI** | 22,574 | 521 | 344,325 | 17 / 850 | 0 | 18,058,350 *(seeded opening `18,059,200` - `850`)* | 0 | `PASS` |

*(Note: Seeded synthetic `orders/reserve` orders are `pending`/`reserved` rather than invoiced ledger postings, so Closing Outstanding equals Seeded Opening CDA Balance minus Verified Collections (`22,573,000 - 2,125 = 22,570,875` for FRESH; `33,861,000 - 850 = 33,860,150` for PRAN; `18,059,200 - 850 = 18,058,350` for ACI) with zero unexplained delta.)*

---

## 4. Complete Legacy Order & Payment Attribution (`task-9756`)

All legacy documents in `mother-company-delar-staging` were inspected without modifying or backfilling any record:

### 4.1 All 46 Legacy Orders Missing `businessId` (`100%` Inspected)

| Metric | Observed Count | Details |
|---|---:|---|
| Total Orders Missing `businessId` | `46` | Also missing `dealershipId: 46` (`field_sales: 16`, `admin_dashboard: 30`) |
| **Deterministic via Single `CustomerDealershipAccount`** | **`46` (`100%`)** | Every single one of the 46 orders belongs to a customer with `cdaCount === 1` |
| Ambiguous Multi-Dealership | `0` | — |
| Orphaned (No Evidence) | `0` | — |

### 4.2 All 40,230 Payments Missing `businessId` (`40,229` Missing `dealershipId`)

| Category | Count | Attribution Evidence |
|---|---:|---|
| Synthetic Phase 17 Benchmark Payments (`P17_SCALE_2026` / `P17`) | `40,123` | Staging-only synthetic benchmark records |
| Non-`P17_SCALE` Payments | `107` | `17` matched directly to `DeliveryCollection` (with valid `dealershipId` + `businessId` across 17 dealerships); `68` `COL-*` & `22` `P17_PERF_2026-COL2-*` staging test payments whose `DeliveryCollection` records were removed by earlier test cleanups |

### 4.3 Proposed Migration Plan (No Execution Performed)

1. Capture BSON pre-image archive (`Phase 2B` engine) before any backfill.
2. Backfill the 46 orders deterministically via `CustomerDealershipAccount` (`cdaCount === 1`).
3. Purge staging-only `P17_SCALE_2026` / `P17_PERF_2026` benchmark payments in staging, and attribute any live `DeliveryCollection`-linked payments via `DeliveryCollection.collectionId` / `paymentId`; quarantine any unlinked records with `dealershipId: null`.

---

## 5. Executive Dashboard Cache, Consolidated & Role Validation

### 5.1 Cold, Warm, Concurrent Misses & Role Isolation (`task-9803`)

| Test Case | Cold (ms) | Warm Avg / p95 (ms) | HTTP Status | Result |
|---|---:|---:|---:|---|
| `FRESH` (`dealershipId` scoped) | `378.00` | `5.64 / 6.38` | `200` | `PASS` |
| `PRAN` (`dealershipId` scoped) | `372.95` | `5.03 / 5.26` | `200` | `PASS` |
| `ACI` (`dealershipId` scoped) | `365.61` | `4.99 / 5.69` | `200` | `PASS` |
| **Consolidated** (`no dealershipId`) | `324.32` | `321.68 / 327.18` | **`500`** | **`FAIL`** |
| Concurrent Cold Misses (5 parallel) | `2025.60` wall | — | `200` (4 scoped), `500` (1 consolidated) | `PARTIAL` |
| Non-Executive `sales_staff` requesting `PRAN` | — | — | `403 Forbidden` | `PASS` *(fail-closed)* |

### 5.2 Explanations

1. **Why Consolidated Warm Latency (`321.68 ms`) Differed From Dealership-Scoped Warm Latency (`5.0–5.6 ms`):**  
   `ExecutiveDashboardService.getExecutiveDashboard` threw an unhandled Mongoose `CastError: Cast to ObjectId failed for value "null" (type string) at path "_id" for model "Product"` when aggregating unconsolidated orders across all dealerships (where at least one staging/legacy order item has `"null"` as `productId`). Because it threw HTTP 500 before `dashboardCache.set(...)`, **consolidated requests never cached** and re-ran the ~322 ms failing aggregation on every call.
2. **Cache Isolation Across Dealerships & Roles:**  
   `ExecutiveDashboardService.ts` constructs the 45-second TTL cache key as `${businessId}:${dealershipId || "all"}:${principalCompanyId || "all"}:${periodPreset}:${startDate}:${endDate}:${canViewCosts !== false}`, preventing cross-dealership or cross-cost-visibility cache leakage. `route.ts` additionally enforces non-executive dealership pinning and `403` permission checks.

---

## 6. Production Build & Regression Results

| Repository | Command | Result | Status |
|---|---|---|---|
| **Mother ERP** | `.\node_modules\.bin\tsc.cmd --noEmit; npm test` (`task-9818`) | `tsc` clean; **`265/265` tests passed** (`62` suites, `0` failed, `0` skipped) | `PASS` |
| **Mother ERP** | `npm run build` (`task-9844`, `BypassSandbox: true` after 2 sandbox `EPERM mkdir` retries) | **Compiled cleanly; `87/87` static pages generated** | `PASS` |
| **FSMS** | `npm run typecheck; npm test` (`task-9819`) | `tsc --noEmit` clean; **`337/337` tests passed** (`49` test files, `0` failed, `0` skipped) | `PASS` |
| **FSMS** | `npm run build` (`task-9848`, `BypassSandbox: true` after 2 sandbox `EPERM mkdir` retries) | **Compiled cleanly; `96/96` static pages generated** | `PASS` |

---

## 7. Infrastructure Capacity & Projections (No Atlas Upgrade Performed)

| Metric | Measured vs Projected | Value / Assessment |
|---|---|---|
| Baseline Staging Footprint (post-cleanup) | **Measured** (`task-9756`) | `284.70 MB` (`238.03 MB` ERP + `46.67 MB` FSMS); `227.30 MB` remaining of `512 MB` M0 cap |
| 50K Multi-Dealership Dataset Footprint | **Measured** (`task-9774` / Phase 17.4) | `283.50–302.86 MB / 512 MB` (`209–228 MB` remaining) |
| Atlas M0 Connections | **Measured** | `4` idle / `40` peak under 20 VU load (`460` available out of `500` max) |
| 50K Customers + 100K Orders | **Measured** | Fits comfortably on M0 (`~303 MB`) |
| 75K / 100K Customers + 200K Orders | **Measured `BLOCKED` / Projected** | `BLOCKED` on shared M0 (`519 MB / 512 MB` hit in Phase 17.2 at `50,092` customers + `182,548` orders); projected `~600–750 MB` with indexes |
| Performance Degradation Threshold | **Measured** | Reads stay `< 1s` p95 up to `10–20 VUs`; write transactions (`collectionVerify`, `orderReserve`) degrade above **`5 VUs`** (`p95 > 3.2s` at 5 VU, `> 8.8s` at 10 VU) due to M0 shared CPU/IOPS & single-node write serialization |
| Recommended Dedicated Atlas Tier | **Projected** | **MongoDB Atlas M10** (`10 GB` storage, `2 GB` RAM, dedicated vCPU, automated backups) for production launch; scale to **M20** when approaching `100K` customers + `500K` orders |
| Region Alignment | **Projected** | Co-locate Atlas cluster in **`ap-south-1` (Mumbai)** or **`ap-southeast-1` (Singapore)** in the exact same region as the Next.js app host to cut cross-region RTT (`~140ms` per query -> `< 15ms`) |

---

## 8. Remaining Blockers & Readiness Verdict

1. **`FAIL` — Consolidated Executive Dashboard HTTP 500:** `SalesAnalyticsAggregator` fails with `Cast to ObjectId failed for value "null"` when `dealershipId` is omitted across legacy/staging orders.
2. **`PARTIAL` — Concurrent Customer Creation (`2.8%–6.3%` errors at 5 VUs):** `POST /api/v1/customers` encounters collisions/errors under parallel creation bursts.
3. **`PARTIAL` — Collection Verify Write Queue Tail (`> 5 VUs`):** `p95` reaches `3.21s` at 5 VUs and `10.31s` at 20 VUs on M0.
4. **`BLOCKED` — 75K–100K Customers + 200K Orders on Atlas M0:** Blocked by `512 MB` shared cluster quota; requires dedicated **M10+** tier for production scale.
5. **Legacy Staging Hygiene:** `46` orders and `107` non-`P17_SCALE` test/staging payments remain un-backfilled (awaiting authorized cleanup/backfill governance).
