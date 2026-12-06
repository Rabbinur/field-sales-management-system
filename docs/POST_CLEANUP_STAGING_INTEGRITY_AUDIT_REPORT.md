# POST-CLEANUP STAGING DATABASE INTEGRITY AUDIT REPORT

**Date:** 2026-12-06  
**Mode:** Strictly Read-Only Audit (Zero writes, deletes, updates, compactions, or index modifications)  
**Databases Audited:** `mother-company-delar-staging`, `field-sales-staging`  
**Overall Verdict:** **`FAIL` / `HOLD BEFORE NEXT LOAD TEST`** *(Critical referential orphans exist among retained synthetic child records, pre-existing E2E fixtures, and inventory/reservation links; recommended remediation steps below must be reviewed before starting another load-testing cycle.)*

---

## 1. Category Status Summary

| Audit Category | Status | Key Summary |
|---|---|---|
| 1. Referential Integrity | **`FAIL`** | `3` orphaned CDAs (Phase 17.3 E2E fixture remnants), `45` CDAs missing dealership, `10` orders / `11` payments / `10` collections missing customer, `87` reservations missing product, `31` FSMS outlets missing dealership |
| 2. Retained Synthetic Records | **`FAIL`** | `10` customers & `10` linked CDAs valid; `10/20` retained ERP orders valid (`10` orphaned), `0/11` retained payments & `0/10` retained collections link to the `10` retained customers |
| 3. Product & Inventory Integrity | **`PARTIAL`** | All `82` ERP products & `82` variants (`0` missing/orphaned variants) and `1,162` FSMS products preserved; pre-existing `1` duplicate SKU, `3` orphaned `dealershipproducts`, `3` orphaned `inventorybalances`, `105` orphaned `stockmovements`, and `14` over-reserved `inventorybalances` (`reserved > onHand`) |
| 4. Financial Integrity | **`PASS`** *(with note)* | `0` unbalanced `JournalEntry` rows (`195` checked), `0` duplicate payment numbers or idempotency keys, `0` negative CDA balances; `4` `Customer` rows have negative `currentReceivable` (advance/overpayment credits) |
| 5. Database Health | **`PASS`** | `51` ERP collections (`258.93 MB` disk: `1.25 MB` data, `31.92 MB` storage, `227.01 MB` index); `26` FSMS collections (`43.63 MB` disk: `0.83 MB` data, `3.53 MB` storage, `40.10 MB` index); combined `302.56 MB / 512 MB` (`209.44 MB` remaining) |
| 6. Regression Suites | **`PASS`** | Mother ERP `tsc --noEmit` + **`265/265`** tests passed (`62` suites); FSMS `npm run typecheck` + **`337/337`** tests passed (`49` test files) |

---

## 2. Detailed Findings

### 2.1 Investigation of the 3 Orphaned `CustomerDealershipAccount` Records

All **3** orphaned CDA records belong to a **single deleted E2E test customer** (`customerId: 6b13c82e76328faae97e5e3a`) created on **`2026-12-05T08:15:42Z`–`08:15:43Z`** during Phase 17.3 multi-dealership isolation E2E testing:

| CDA `_id` | Missing `customerId` | Missing `dealershipId` | `businessId` | `currentBalance` | `createdAt` |
|---|---|---|---|---:|---|
| `6b13c82e76328faae97e5e3c` | `6b13c82e76328faae97e5e3a` | `6b13c82e76328faae97e5e37` | `6b127cf5d8ca5bb407b0cb65` | `3,000` | `2026-12-05T08:15:42.512Z` |
| `6b13c82e76328faae97e5e40` | `6b13c82e76328faae97e5e3a` | `6b13c82e76328faae97e5e38` | `6b127cf5d8ca5bb407b0cb65` | `8,000` | `2026-12-05T08:15:42.813Z` |
| `6b13c82f76328faae97e5e44` | `6b13c82e76328faae97e5e3a` | `6b13c82e76328faae97e5e39` | `6b127cf5d8ca5bb407b0cb65` | `3,000` | `2026-12-05T08:15:43.074Z` |

**Conclusion:** These 3 records are **pre-existing Phase 17.3 E2E test fixture remnants** whose parent customer and 3 temporary dealerships were deleted after Phase 17.3 testing. They were **not** caused by the Phase 17 load-test cleanup.

### 2.2 Cross-Collection Referential Integrity (`task-9918`)

| Check | Count / Result | Root Cause |
|---|---:|---|
| `CustomerDealershipAccount` missing `Customer` | `3` | Phase 17.3 E2E test fixture (`6b13c82e76328faae97e5e3a`) |
| `CustomerDealershipAccount` missing `Dealership` | `45` | Pre-existing E2E test CDAs whose temporary dealerships were deleted (only `1` dealership remains in ERP `dealerships`) |
| `Order` missing `Customer` | `10` | Retained `P17` orders whose parent `P17` customers were deleted during 10-per-entity cleanup |
| `Payment` missing `Customer` | `11` | Retained `P17` payments whose parent `P17` customers were deleted during 10-per-entity cleanup |
| `DeliveryCollection` missing `Customer` | `10` | Retained `P17` collections whose parent `P17` customers were deleted during 10-per-entity cleanup |
| `DeliveryCollection` missing `Order` | `8` | Linked orders deleted during cleanup |
| `StockReservation` missing `Product` | `87` | Reservations referencing deleted synthetic `P17_4` / E2E products |
| `StockReservation` missing `Order` | `7` | Linked orders deleted during cleanup |
| FSMS `Outlet` missing `Dealership` | `31` *(out of 41)* | Temporary Phase 11/12/17 dealerships removed in ERP/FSMS |
| FSMS `Outlet` (`erpCustomerId`) missing ERP `Customer` | `0` *(10/10 valid)* | All 10 retained FSMS outlets with `erpCustomerId` link cleanly to the 10 retained ERP customers |

### 2.3 Retained Synthetic Records Summary

| Entity | Retained Count | Valid Parent Link | Notes |
|---|---:|---|---|
| ERP `customers` (`P17`) | `10` | N/A | Present |
| ERP `customerdealershipaccounts` | `10` | `10/10` link to retained customers | Consistent |
| ERP `orders` (`P17`) | `20` | `10/20` link to retained customers | `10` orphaned (`P17_SCALE`/`P17_PERF` orders picked independently of customer IDs) |
| ERP `payments` (`P17`) | `11` | `0/11` link to retained customers | All `11` point to deleted `P17` customers |
| ERP `deliverycollections` (`P17`) | `10` | `0/10` link to retained customers | All `10` point to deleted `P17` customers |
| ERP `stockreservations` (`P17`) | `80` | `87` total reservations missing `productId` | Reference deleted `P17_4`/E2E products or orders |
| FSMS `outlets` (`P17`) | `10` | `10/10` valid `erpCustomerId` | Consistent with ERP customers |
| FSMS `orders` (`P17`) | `10` | Present | Present |

### 2.4 Product, Inventory & Financial Integrity

- **Product & Variant Integrity:** `82` ERP products (`82` variants, `0` variants without product, `0` products without variant) and `1,162` FSMS products intact.
  - Pre-existing anomalies (not caused by cleanup): `1` duplicate SKU in `products`, `3` orphaned `dealershipproducts`, `3` orphaned `inventorybalances`, `105` orphaned `stockmovements`, and `14` `inventorybalances` with `reserved > onHand`.
- **Financial Integrity:**
  - `unbalancedJournalEntries`: **`0`** (all `195` entries balanced)
  - `duplicatePaymentNumbers`: **`0`**
  - `duplicatePaymentIdempotencyKeys`: **`0`**
  - `negativeBalanceCdas`: **`0`**
  - `negativeReceivableCustomers`: **`4`** (advance/overpayment credits on `Customer.currentReceivable`)

### 2.5 Database Health & Storage Snapshot

- **`mother-company-delar-staging`:** `51` collections (`21` non-empty, `30` empty), `1.25 MB` logical data, `31.92 MB` storage, `227.01 MB` index, **`258.93 MB`** total disk.
- **`field-sales-staging`:** `26` collections (`17` non-empty, `9` empty), `0.83 MB` logical data, `3.53 MB` storage, `40.10 MB` index, **`43.63 MB`** total disk.
- **Combined Staging Footprint:** **`302.56 MB / 512 MB`** (`209.44 MB` remaining).

---

## 3. Regression Test Results

- **Mother ERP (`.\node_modules\.bin\tsc.cmd --noEmit; npm test`):** `tsc` clean; **`265/265` passed** (`62` suites, `0` failed, `0` skipped).
- **FSMS (`npm run typecheck; npm test`):** `tsc --noEmit` clean; **`337/337` passed** (`49` test files, `0` failed, `0` skipped).

---

## 4. Recommended Remediation Steps (Not Executed — Read-Only Audit)

1. **Purge Orphaned E2E & Cross-Phase Remnants:**
   - Remove the `3` orphaned Phase 17.3 CDAs (`customerId: 6b13c82e76328faae97e5e3a`) and the `45` CDAs whose temporary E2E dealerships no longer exist.
   - Remove the `87` `stockreservations` referencing deleted `P17_4`/E2E products, plus the `3` orphaned `dealershipproducts`, `3` orphaned `inventorybalances`, and `105` orphaned `stockmovements` from deleted E2E test products.
2. **Re-Align Retained `P17` Child Records:**
   - Replace/purge the `10` orphaned `orders`, `11` orphaned `payments`, and `10` orphaned `deliverycollections` whose parent `P17` customers were deleted, or link only child records belonging to the `10` retained `P17` customers.
3. **Resolve Pre-Existing Product/Inventory Anomalies:**
   - Deduplicate the `1` duplicate SKU in `products` and reconcile the `14` `inventorybalances` rows where `reserved > onHand` before running the next load test.
