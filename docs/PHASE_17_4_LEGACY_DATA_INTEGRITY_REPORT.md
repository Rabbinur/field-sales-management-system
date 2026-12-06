# PHASE 17.4 — LEGACY DATA INTEGRITY AUDIT REPORT

**Date:** 2026-12-05  
**Scope:** Staging Databases Only (`mother-company-delar-staging`, `field-sales-staging`)  
**Status:** `PASS` (Read-only audit; zero legacy documents modified)

---

## 1. Executive Summary

Before seeding the Phase 17.4 50,000-customer multi-dealership dataset, a read-only integrity audit (`audit_legacy_data_integrity.mjs`) was executed against the staging databases to inventory baseline collections and identify any legacy `Order` or `Payment` records missing `dealershipId` or `businessId`.

- **No legacy documents were modified or deleted.**
- **46 staging orders** (`BDT 16,275` total) were found missing `businessId` (`source: "field_sales"`). All 10 sampled customers for these orders had `dealershipsCount: 1`, making them safely attributable via `CustomerDealershipAccount` if backfill is approved.
- **40,230 staging payments** (`BDT 67,246,910` total) were found missing `businessId` (`40,229` missing `dealershipId`). Of these, `40,123` are synthetic `P17_SCALE_2026` benchmark records and `106` are staging `DeliveryCollection` settlements attributable via `DeliveryCollection.collectionId`.

---

## 2. Baseline Staging Collection Counts (Pre-Phase 17.4 Seed)

| Database | Collection / Metric | Count |
|---|---|---:|
| `mother-company-delar-staging` | `customers` | 10,093 |
| `mother-company-delar-staging` | `customerdealershipaccounts` | 10,096 |
| `mother-company-delar-staging` | `orders` | 100,046 |
| `mother-company-delar-staging` | `payments` | 40,230 |
| `field-sales-staging` | `outlets` | 10,081 |
| `field-sales-staging` | `orders` | 10,017 |

---

## 3. Untagged Document Findings

### 3.1 Orders Missing `businessId` / `dealershipId`

| Metric | Observed Value |
|---|---|
| `ordersMissingBusinessId` / `untaggedOrdersCount` | `46` |
| Date Range | `2026-12-04T08:42:56.821Z` to `2026-12-05T07:13:03.934Z` |
| Total Order Value | `BDT 16,275` |
| Source | `field_sales` |
| Customer Dealership Cardinality (10 sampled) | `dealershipsCount: 1` for 10/10 |

**Attribution Assessment:** Because each sampled customer belongs to a single dealership (`dealershipsCount: 1`), these `field_sales` orders can be deterministically attributed via `CustomerDealershipAccount` lookup in a future approved backfill, or quarantined with explicit `dealershipId: null` if a customer spans multiple dealerships.

### 3.2 Payments Missing `businessId` / `dealershipId`

| Metric | Observed Value |
|---|---|
| `paymentsMissingBusinessId` | `40,230` |
| `untaggedPaymentsCount` (missing `dealershipId`) | `40,229` |
| Date Range | `2020-12-05T00:00:00.000Z` to `2026-12-05T07:28:46.634Z` |
| Total Payment Amount | `BDT 67,246,910` |
| Breakdown | `40,123` synthetic `P17_SCALE_2026` records + `106` `DeliveryCollection` settlements |

**Attribution Assessment:** The `106` operational `DeliveryCollection` settlements carry a `collectionId` reference and can be deterministically matched to `DeliveryCollection.dealershipId` and `DeliveryCollection.businessId`. The `40,123` records are synthetic Phase 17 benchmark data in staging.

---

## 4. Recommended Safe Backfill Governance (No Production Changes Performed)

1. **Pre-Image Backup First:** Capture BSON pre-image archives before any production backfill (`Phase 2B` rollback/pre-image engine).
2. **Deterministic Attribution Only:**
   - Orders: Attribute `dealershipId` and `businessId` only when the customer has exactly 1 `CustomerDealershipAccount` or when the linked `DeliveryCollection` / `OrderItem` product unambiguously identifies a single dealership.
   - Payments: Attribute via `DeliveryCollection.collectionId` join.
3. **Fail-Closed Quarantine:** Any ambiguous multi-dealership legacy record must remain explicitly quarantined (`dealershipId: null`) rather than guessed.
4. **Staging Policy:** All `P17_4_MULTI_DEALERSHIP_2026` test records were isolated with `RUN_TAG` and cleaned up post-benchmark; legacy staging records were left untouched.
