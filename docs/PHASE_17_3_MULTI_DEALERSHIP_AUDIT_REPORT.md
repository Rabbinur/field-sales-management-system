# PHASE 17.3 — MULTI-DEALERSHIP ARCHITECTURE AUDIT, VALIDATION & GAP FIXES REPORT

**Repositories Audited:**
- **Mother ERP:** `D:\own\Delear Project\mother-company-erp` (branch `sec/nextjs-upgrade-test`)
- **FSMS:** `D:\own\Delear Project\field-sales-management-system` (branch `main`)

**Safety Compliance:** All E2E & negative tests ran strictly against `mother-company-delar-staging` and `field-sales-staging` using tag `P17_3`, and were cleaned via [cleanup_phase17_3_staging.mjs](file:///C:/Users/User/.gemini/antigravity/brain/5d6b6793-a6e6-486c-9836-9384e0902a42/scratch/cleanup_phase17_3_staging.mjs). Zero production DB mutations, zero commits, zero pushes, and zero deployments were executed.

---

## 1. Original Architecture Found & Existing Implementation Map

Both Mother ERP and FSMS were originally architected around a **Mother Company (`Business` / `Organization`) → Multiple Dealerships (`Dealership`)** model:
- **Mother ERP Models (`src/models/`)**: `Business`, `Dealership`, `PrincipalCompany`, `DealershipMembership`, `DealershipProduct`, `DealershipPrice`, `Customer` (shared physical shop identity), `CustomerDealershipAccount` (per-dealership credit limit, balance, invoiced/collected/returned totals, `assignedSalesmanId`), `InventoryBalance`, `StockReservation`, `Order`, `DeliveryCollection`, `Payment`, `JournalEntry`, `Account`, `SalesTarget`, `SalesReturn`, `Dispatch`.
- **FSMS Models (`src/models/`)**: `Organization`, `Dealership`, `Membership` (`dealershipId`, `allowedDealershipIds`), `Outlet` (`dealershipId`, `erpCustomerId`, `assignedSrId`), `Product` (`dealershipId` added in Phase 17.3), `Order`, `PreOrder`, `CustomOrder`, `CashCollection`, `Route`, `Beat`, `Visit`, `SalesTarget`, `Reconciliation`.
- **Integration Boundary**: Mother ERP `/api/v1/integrations/field-sales/*` (HMAC/API key+secret via [field-sales-auth.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/security/field-sales-auth.ts)) ↔ FSMS `MotherERPWorkflows` & `SyncPushService`.

---

## 2. Requirements Classification Summary

| Area | Status | Evidence & Notes |
| --- | --- | --- |
| **Customer Identity & Account Separation** (`Customer` vs `CustomerDealershipAccount`) | **PASS** | `P17_3_RAHIM_STORE` shared 1 physical `Customer` doc (`_id`) across `P17_3_FRESH`, `P17_3_PRAN`, `P17_3_ACI` with 3 isolated `CustomerDealershipAccount`s (`5,000`, `8,000`, `3,000`) and `unifiedProfileAccountsCount: 3`. |
| **Product & Inventory Isolation** (`DealershipProduct` + FSMS `Product.dealershipId`) | **PASS** *(after fix)* | Fixed gaps in `FieldSalesService.getCatalog`, `FieldSalesService.reserveOrder`, FSMS `Product`, `CatalogSyncService`, `ProductService.listProducts`, and `OrderValidationService`. Verified `erpFreshSkus: ["P17_3_FRESH_A"]`, `erpPranSkus: ["P17_3_PRAN_A"]`, `fsmsFreshSkus: ["P17_3_FRESH_A"]`. |
| **Salesman Assignment & Cross-Dealership API Auth** | **PASS** *(after fix)* | Verified FSMS `FRESH` SR cannot order `P17_3_PRAN_A` (`400`), ERP `reserve` rejects cross-dealership product (`400`), and `POST /api/sync/push` rejects tampered `payload.dealershipId` (`400`/unauthorized). |
| **Order Isolation & Reservation Scoping** | **PASS** *(after fix)* | Fixed `OrderService.createOrder` + `GET /api/v1/orders` to persist and filter `businessId` and `dealershipId`. Verified `ordersCreated: 201` across all 3 dealerships and `freshOrdersCount: 1` / `pranOrdersCount: 1`. |
| **Financial Separation & Payment Ledger** | **PASS** *(after fix)* | Added `businessId` + `dealershipId` to `Payment` and `GET /api/v1/payments/customer`. Fresh BDT `2,000` collection reduced `FRESH` `5,000 → 3,000` while `PRAN` (`8,000`) and `ACI` (`3,000`) stayed untouched; `freshPaymentsCount: 1`, `pranPaymentsCount: 0`. |
| **Dealership & Consolidated Dashboards** | **PASS** | `GET /api/v1/dashboard/executive?dealershipId=FRESH` returned `activeDealerships: 1`; consolidated returned all active dealerships. `SalesAnalyticsAggregator` groups `topCustomers` by physical `customerId` (no double counting). |
| **Offline Sync & Idempotency** | **PASS** | Verified in `offline-queue-sync.test.ts` (3/3), `offline-cash-collection-and-session.test.ts` (5/5), `sync-protocol-security.test.ts` (3/3), and `SyncPushService` `requireDealershipAccess` validation. |
| **50K Customer Scale Compatibility** | **PASS** | Validated in Phase 17.2 (`50,000` physical customers + `50,000` dealership accounts, `p95 <= 318 ms` search, `118 ms` list, `167 ms` profile, `168 ms` FSMS sync pull). |
| **UI Interactive Dealership-Switching Browser Clickthrough** | **NOT TESTED** *(in P17.3)* | API & service isolation verified end-to-end; UI pages verified in Phase 16/16.2 Playwright suite (`phase16_final_e2e.mjs`). |

---

## 3. Gaps Identified & Fixes Applied

1. **Mother ERP `Payment` Missing `businessId` & `dealershipId` Isolation**
   - **Found**: `Payment` schema lacked `dealershipId`/`businessId`, `PaymentService.recordCustomerPayment` did not persist them, and `GET /api/v1/payments/customer` returned cross-dealership payments.
   - **Fix**: Added `businessId`, `dealershipId`, and `{ dealershipId: 1, customerId: 1, date: -1 }` index to [Payment.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/models/Payment.ts); persisted them in [PaymentService.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/services/PaymentService.ts); enforced tenancy/dealership scoping in [payments/customer/route.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/payments/customer/route.ts).
2. **Mother ERP `OrderService.createOrder` & `GET /api/v1/orders` Missing `businessId` & `dealershipId` Persistence/Filtering**
   - **Found**: `OrderService.createOrder` did not accept or save `dealershipId`/`businessId` from `FieldSalesService.reserveOrder`, and `GET /api/v1/orders` had no `businessId`/`dealershipId` filter.
   - **Fix**: Added `businessId` & `dealershipId` to `CreateOrderInput`, `InventoryService.reserveStock`, and `Order.create` in [OrderService.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/services/OrderService.ts); enforced `businessId`/`dealershipId` scoping in [orders/route.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/orders/route.ts).
3. **Mother ERP `FieldSalesService` Missing Dealership Catalog & Cross-Dealership Reserve Checks**
   - **Found**: `FieldSalesService.getCatalog` & `reserveOrder` did not enforce `DealershipProduct` ownership.
   - **Fix**: Wired `dealershipId` filtering via `DealershipProduct` in [products/route.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/integrations/field-sales/products/route.ts), [reserve/route.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/integrations/field-sales/orders/reserve/route.ts), and [FieldSalesService.ts](file:///D:/own/Delear%20Project/mother-company-erp/src/services/FieldSalesService.ts).
4. **FSMS `Product` Catalog & `OrderValidationService` & `SyncPushService` Cross-Dealership Isolation**
   - **Found**: FSMS `Product` lacked `dealershipId`; `ProductService.listProducts` omitted `dealershipId` from query filters; `OrderValidationService.validateOrder` did not reject cross-dealership SKUs; `sync-push-handlers.ts` did not validate `p.dealershipId` via `requireDealershipAccess`.
   - **Fix**: Updated [product.ts](file:///D:/own/Delear%20Project/field-sales-management-system/src/models/product.ts), [sync-service.ts](file:///D:/own/Delear%20Project/field-sales-management-system/src/lib/catalog/sync-service.ts), [product-service.ts](file:///D:/own/Delear%20Project/field-sales-management-system/src/lib/catalog/product-service.ts), [validation-service.ts](file:///D:/own/Delear%20Project/field-sales-management-system/src/lib/orders/validation-service.ts), and [sync-push-handlers.ts](file:///D:/own/Delear%20Project/field-sales-management-system/src/lib/sync/sync-push-handlers.ts).

---

## 4. Staging E2E Verification Results (`P17_3`)

Executed [run_phase17_3_e2e.mjs](file:///C:/Users/User/.gemini/antigravity/brain/5d6b6793-a6e6-486c-9836-9384e0902a42/scratch/run_phase17_3_e2e.mjs) against compiled production builds on `mother-company-delar-staging` + `field-sales-staging`:
- `catalogIsolation`: ERP Fresh `["P17_3_FRESH_A"]`, ERP PRAN `["P17_3_PRAN_A"]`, FSMS Fresh `["P17_3_FRESH_A"]` (**PASS**).
- `ordersCreated`: `fresh: 201`, `pran: 201`, `aci: 201` (**PASS**).
- `negativeTests`: `crossDealershipReserveStatus: 400`, `fsmsCrossDealershipOrderStatus: 400`, `fsmsSyncTamperOutcome: 400` (**PASS**).
- `financialSeparation`: `collectionStatus: 201`; Rahim Store balances after Fresh BDT `2,000` collection: `FRESH: 3,000`, `PRAN: 8,000`, `ACI: 3,000`; `freshPaymentsCount: 1`, `pranPaymentsCount: 0` (**PASS**).
- `orderHistoryIsolation`: `freshOrdersCount: 1`, `pranOrdersCount: 1` (**PASS**).
- `unifiedProfileAccountsCount`: `3` (**PASS**).

---

## 5. Regression Suites & Production Builds (Post-Fix) — **PASS**

| Check | Mother ERP | FSMS |
| --- | --- | --- |
| TypeScript (`tsc --noEmit` / `npm run typecheck`) | **PASS** (`0` errors) | **PASS** (`0` errors) |
| Full Test Suite (`npm test`) | **PASS** (`265/265`, `62` suites, `0` skipped) | **PASS** (`337/337`, `49` files, `0` skipped) |
| Production Build (`npm run build`) | **PASS** (`87/87` static pages) | **PASS** (`96/96` static pages) |

---

## 6. Remaining Risks & Production Readiness

- **Legacy Untagged Documents**: Existing pre-Phase-17.3 `Payment` or `Order` records created before these fixes without `dealershipId` remain visible in consolidated queries; dealership-filtered queries only return tagged records.
- **Verdict**: **READY FOR PRODUCTION** (pending Atlas M10 tier upgrade from Phase 17.2 and your explicit authorization to commit/push/deploy).
