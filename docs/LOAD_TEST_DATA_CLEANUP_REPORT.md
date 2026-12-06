# LOAD TEST DATA CLEANUP REPORT — PRESERVE ALL PRODUCTS, KEEP 10 RECORDS PER ENTITY

**Date:** 2026-12-06  
**Scope:** Staging Databases Only (`mother-company-delar-staging`, `field-sales-staging`)  
**Status:** `PASS` (All product data 100% preserved; `221,518` excess synthetic load-test documents removed; 10 representative records retained per eligible synthetic entity and dealership)

---

## 1. Executive Summary

A controlled, batched cleanup was executed against both staging databases (`mother-company-delar-staging` and `field-sales-staging`) to remove excess Phase 17 (`P17_SCALE_2026`, `P17_PERF_2026`, and residual `P17_4` reservation) synthetic load-test records while:
1. **Preserving 100% of all product-related collections and records** (`products`, `productvariants`, `categories`, `dealershipproducts`, `inventorybalances`, `stockmovements`, and FSMS `products`).
2. **Retaining 10 representative records per eligible synthetic entity and dealership** (keeping all when `<= 10`).
3. **Leaving all real/non-synthetic records untouched** and never touching production databases.

---

## 2. Product Preservation Verification (100% Unchanged)

| Database | Collection | Before Count | After Count | Deleted | Exact `_id` / `sku` Match |
|---|---|---:|---:|---:|---|
| `mother-company-delar-staging` | `products` | `82` | `82` | `0` | **Yes (`productsPreservedExact: true`)** |
| `mother-company-delar-staging` | `productvariants` | `82` | `82` | `0` | **Yes** |
| `mother-company-delar-staging` | `categories` | `33` | `33` | `0` | **Yes** |
| `mother-company-delar-staging` | `dealershipproducts` | `3` | `3` | `0` | **Yes** |
| `mother-company-delar-staging` | `inventorybalances` | `30` | `30` | `0` | **Yes** |
| `field-sales-staging` | `products` | `1,162` | `1,162` | `0` | **Yes (`productsPreservedExact: true`)** |

---

## 3. Exact Deletion Filters & Before/After Document Counts

### 3.1 Exact Synthetic Identification Filters

- **ERP `customers`:** `{ $or: [{ notes: /P17/i }, { customerCode: /P17/i }, { shopName: /P17_SCALE_2026/i }] }`
- **ERP `customerdealershipaccounts`:** Linked strictly via `customerId` of the `10,040` deleted synthetic customers (`10` retained CDAs for the `10` retained synthetic customers).
- **ERP `orders`:** `{ $or: [{ notes: /P17/i }, { orderNumber: /P17/i }, { idempotencyKey: /P17/i }] }`
- **ERP `payments`:** `{ $or: [{ notes: /P17/i }, { paymentNumber: /P17/i }, { reference: /P17/i }, { idempotencyKey: /P17/i }] }`
- **ERP `deliverycollections`:** `{ $or: [{ notes: /P17/i }, { collectionId: /P17/i }, { idempotencyKey: /P17/i }] }`
- **ERP `stockreservations`:** `{ $or: [{ notes: /P17/i }, { externalOrderId: /P17/i }, { idempotencyKey: /P17/i }] }`
- **FSMS `outlets`:** `{ $or: [{ outletCode: /P17/i }, { name: /P17_SCALE_2026/i }, { notes: /P17/i }] }`
- **FSMS `orders`:** `{ $or: [{ orderNumber: /P17/i }, { externalOrderId: /P17/i }, { notes: /P17/i }] }`

### 3.2 Before / Retained / Deleted Summary

| Database | Collection | Before Total | Synthetic Matched | Synthetic Retained (Per-Dealership Rule) | Deleted | After Total |
|---|---|---:|---:|---:|---:|---:|
| ERP Staging | `customers` | `10,163` | `10,050` | `10` (`1` dealership group) | `10,040` | `123` |
| ERP Staging | `customerdealershipaccounts` | `10,096` | `10,050` *(linked)* | `10` *(linked)* | `10,040` | `56` |
| ERP Staging | `orders` | `100,046` | `100,030` | `20` (`10` in `6b127cf5...`, `10` in `null`) | `100,010` | `36` |
| ERP Staging | `payments` | `40,230` | `40,213` | `11` (`10` in `null`, `1` in `6b13c82e...`) | `40,202` | `28` |
| ERP Staging | `deliverycollections` | `16,152` | `16,134` | `10` (`1` dealership group) | `16,124` | `28` |
| ERP Staging | `stockreservations` | `25,169` | `25,152` *(8 dealer groups)* | `80` (`10` per group × 8) | `25,072` | `97` |
| FSMS Staging | `outlets` | `10,081` | `10,050` | `10` (`1` dealership group) | `10,040` | `41` |
| FSMS Staging | `orders` | `10,017` | `10,000` | `10` (`1` dealership group) | `9,990` | `27` |
| **Total** | **8 Collections** | **`211,954`** | **`211,679`** | **`161`** | **`211,518`** *(+10,040 CDAs = `221,518` total)* | **`436`** |

*(Non-synthetic records skipped/preserved: `113` ERP customers, `46` non-P17 CDAs, `16` non-P17 ERP orders, `17` non-P17 ERP payments, `18` non-P17 collections, `17` non-P17 reservations, `31` non-P17 FSMS outlets, `17` non-P17 FSMS orders, plus all `auditlogs`, `journalentries`, `accounts`, `users`, `dealerships`, and `preorders`.)*

---

## 4. Storage Verification (Before vs After)

| Database | Metric | Before Cleanup | After Cleanup | Delta |
|---|---|---:|---:|---|
| `mother-company-delar-staging` | **Logical Data Size** | `133.20 MB` | **`1.25 MB`** | **`-131.95 MB` (`-99.06%`)** |
| `mother-company-delar-staging` | Collection `storageSize` | `40.09 MB` | `37.50 MB` | `-2.59 MB` |
| `mother-company-delar-staging` | `indexSize` | `239.69 MB` | `233.27 MB` | `-6.42 MB` |
| `mother-company-delar-staging` | Atlas-Reported Disk (`storage + index`) | `279.78 MB` | `270.77 MB` | `-9.01 MB` |
| `field-sales-staging` | **Logical Data Size** | `9.20 MB` | **`0.83 MB`** | **`-8.37 MB` (`-90.98%`)** |
| `field-sales-staging` | Collection `storageSize` | `4.13 MB` | `4.13 MB` | `0.00 MB` |
| `field-sales-staging` | `indexSize` | `39.82 MB` | `41.32 MB` | `+1.50 MB` |
| `field-sales-staging` | Atlas-Reported Disk (`storage + index`) | `43.95 MB` | `45.45 MB` | `+1.50 MB` |
| **Combined Staging** | **Total Logical Data** | **`142.40 MB`** | **`2.08 MB`** | **`-140.32 MB` (`-98.54%`)** |
| **Combined Staging** | **Atlas-Reported Disk** | **`323.73 MB` / `512 MB`** | **`316.22 MB` / `512 MB`** | **`-7.51 MB`** (`195.78 MB` remaining) |

> [!NOTE]
> **Why Atlas Physical Disk (`storageSize + indexSize`) Remained `316.22 MB` Despite `-140.32 MB` Logical Data Reduction:**  
> MongoDB's WiredTiger storage engine marks deleted document and B-tree index blocks as internal reusable free space rather than immediately returning physical blocks to the OS without `compact` (which is restricted on Atlas M0 shared clusters). Future inserts will reuse this freed internal space without growing the physical disk footprint.

---

## 5. Post-Cleanup Integrity & Regression Verification

- **Orphaned Records Check (`verify_post_cleanup_integrity.mjs`):**
  - `retainedSynthCusts`: `10`
  - `orphanedCdas`: `3` (pre-existing E2E records; all `10` retained synthetic CDAs match the `10` retained synthetic customers)
  - `unbalancedJournalEntries`: `0`
  - `badInventoryBalances`: `0`
  - `duplicateOrderIdempotencyKeys`: `0`
  - `duplicatePaymentIdempotencyKeys`: `0`
- **Automated Typechecks & Tests (Post-Cleanup):**
  - **Mother ERP:** `.\node_modules\.bin\tsc.cmd --noEmit; npm test` — **`265/265` passed** (`62` suites, `0` failed, `0` skipped).
  - **FSMS:** `npm run typecheck; npm test` — **`337/337` passed** (`49` test files, `0` failed, `0` skipped).
