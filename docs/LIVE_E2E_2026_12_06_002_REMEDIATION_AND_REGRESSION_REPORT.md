# LIVE E2E DEFECT REMEDIATION & REGRESSION REPORT (`LIVE_E2E_2026_12_06_002`)

**Date:** 2026-12-06 / 2026-12-07  
**Execution Tag:** `LIVE_E2E_2026_12_06_002` (preserving `LIVE_E2E_2026_12_06_001`)  
**Final Overall Status:** **`PARTIAL`** *(All 5 Gates executed; Gates 1, 2, 3 PASSED; Gate 4 Browser UI + Offline Reload PASSED with pre-existing Mother ERP Consolidated Dashboard 500 error observed in live browser; Gate 5 Integration PASSED for Customer/Visit/Collection/Inventory/ERP Orders, while live FSMS → ERP order creation returned `400 Insufficient stock` due to `0` Central Warehouse stock on `E2E_TEST_SKU_01` in staging.)*

---

## 1. Bugs Discovered, Root Causes & Files Modified

| Priority | Defect | Root Cause | Fix & Files Modified |
|---|---|---|---|
| **Priority 1 (`CRITICAL`)** | `orders/reserve` failed `Order.create` (`items.1.name: Path 'name' is required`) yet left `3` units reserved (`RES-202612-2989`) | `OrderService.createOrder` read `variant.variantName` (undefined on legacy `P11_MX91QX1Q_TEA_500G`) without `Product` fallback, and called `InventoryService.reserveStock` before `Order.create` without transaction or rollback | `D:\own\Delear Project\mother-company-erp\src\services\OrderService.ts`: added `Product` fallback (`variantName \|\| prod.name \|\| prod.productName \|\| sku \|\| "Product"`), wrapped `reserveStock` + `Order.create` in MongoDB transaction (`startSession`/`withTransaction`) with compensating `InventoryService.releaseReservation` rollback fallback |
| **Priority 2 (`HIGH`)** | FSMS `next start` (`NODE_ENV=production`) blocked local staging `http://127.0.0.1:3041` with `503 HTTPS is required` | `validateExternalHttpUrl` rejected all `http://` URLs when `NODE_ENV === "production"` with no local staging opt-in | `D:\own\Delear Project\field-sales-management-system\src\lib\security\url-validator.ts` & `src\lib\erp\providers\mother-erp-http.ts`: added explicit server-side `ALLOW_LOCAL_STAGING_ERP_HTTP === "true"` check allowing ONLY `localhost` and `127.0.0.1` over HTTP; all other HTTP/private/arbitrary hosts remain blocked |
| **Priority 3 (`MEDIUM`)** | `POST /api/visits` returned `404` when passed MongoDB `_id` of a valid outlet | `VisitCreationService.createVisit` queried only `{ outletId: input.outletId }`, ignoring `_id` | `D:\own\Delear Project\field-sales-management-system\src\lib\field-operations\visit-creation.ts`: supports `$or: [{ outletId }, { _id }]` while strictly enforcing `dealershipId` & `businessId` |

---

## 2. Database Changes & Before/After Inventory Evidence

Targeted orphan correction for `LIVE_E2E_2026_12_06_001` (`fix_orphan_live_e2e_inv.mjs`, zero records deleted):
- **Reservation `6b1581f3354d8a3d27519106` (`RES-202612-2989`):** `status: "active"` → `"released"`.
- **`6b1581f07f9a10e6cf119506` (`E2E_TEST_SKU_01`):** `onHand: 100`, `reserved: 2 → 0`, `available: 98 → 100`.
- **`6b1581f07f9a10e6cf119508` (`P11_MX91QX1Q_TEA_500G`):** `onHand: 100`, `reserved: 1 → 0`, `available: 99 → 100`.

---

## 3. Gate-by-Gate Verification & Test Results

### Gate 1 — Critical Inventory Atomicity (`PASS`)
- `singleOrderStatus: 201`, `multiOrderStatus: 201` (`itemsCount: 2`, including legacy `P11_MX91QX1Q_TEA_500G`), `dupOrderStatus: 201` (`sameOrderIdOnDup: true`), `insufficientStockStatus: 400` (`reservedBeforeFail: [3, 1]` → `reservedAfterFail: [3, 1]`, zero partial reservation).

### Gate 2 — Secure Local Staging ERP Connectivity (`PASS`)
All 7 `validateExternalHttpUrl` regression cases passed:
- `local_localhost_http` (`allowLocalStagingHttp: true, isProduction: true`) → `valid: true`
- `local_127_http` (`allowLocalStagingHttp: true, isProduction: true`) → `valid: true`
- `deployed_staging_https` (`allowLocalStagingHttp: false, isProduction: true`) → `valid: true`
- `prod_https` (`allowLocalStagingHttp: false, isProduction: true`) → `valid: true`
- `prod_arbitrary_http` → `valid: false` (`HTTPS is required for external URLs in production.`)
- `invalid_url` → `valid: false` (`Malformed URL.`)
- `unauth_private_ip` (`http://10.0.0.5:3000`) → `valid: false`

### Gate 3 — Outlet Visit Workflow (`PASS`)
- Assigned outlet by `_id` (`6b162f61e6f93c473a0ed228`): `POST /api/visits` → **`201`** (`visitId: vst-ed8d8ee7-f`).
- Wrong dealership (`dlr2Id`): **`403`**; cross-dealership outlet: **`404`**; nonexistent outlet: **`404`**; unassigned SR: **`403`** (`FORBIDDEN`).

### Gate 4 — Live Browser UI & Real Offline-First Testing (`PARTIAL` via Playwright + Chrome)
Executed via Playwright + `chrome.exe` (`task-10163`):
- **Mother ERP Desktop (`1280x800`):** Logged-out `/dashboard` redirected to `/login` (`true`); invalid login rejected (`true`); admin login reached `/dashboard`; `/dashboard`, `/products`, `/customers`, `/orders`, `/inventory`, `/payments` all returned HTTP `200`; captured [erp_dashboard_desktop.png](file:///C:/Users/User/.gemini/antigravity/brain/5d6b6793-a6e6-486c-9836-9384e0902a42/erp_dashboard_desktop.png). *Note: Live browser observed `3` HTTP `500` responses on `GET /api/v1/dashboard/executive?period=last_30_days` (pre-existing Consolidated Dashboard `CastError` documented in Phase 17.4.1).*
- **FSMS Mobile (`390x844`) + Real Network Disconnection:** SR logged into `/sr/home`; `/sr/home`, `/sr/outlets`, `/sr/orders`, `/sr/sync` all returned HTTP `200` (`0` HTTP 5xx); **14 RxDB/Dexie IndexedDB stores** populated (`products`, `outlets`, `visits`, `order_drafts`, `mutation_queue`, `cash_collections`, `conflicts`, `sr_context`, `sync_meta`, `beats`, `routes`, `targets`, `notifications`, `_rxdb_internal`); **`context.setOffline(true)` + `page.reload()` succeeded offline** (`offlineReloadSucceeded: true`); `context.setOffline(false)` recovered `/sr/sync` (`200`); captured [fsms_sr_mobile_online.png](file:///C:/Users/User/.gemini/antigravity/brain/5d6b6793-a6e6-486c-9836-9384e0902a42/fsms_sr_mobile_online.png) and [fsms_sr_mobile_offline.png](file:///C:/Users/User/.gemini/antigravity/brain/5d6b6793-a6e6-486c-9836-9384e0902a42/fsms_sr_mobile_offline.png). *(Offline order creation form submission inside browser UI was not completed in the automated Playwright pass.)*

### Gate 5 — Regression Suites, Builds & Cross-System Integration (`PARTIAL`)
- **Mother ERP:** `tsc --noEmit` clean, **`265/265`** tests passed (`task-10107`), `npm run build` compiled **`87/87`** pages (`task-10134`).
- **FSMS:** `npm run typecheck` clean, **`337/337`** tests passed (`task-10108`), `npm run build` compiled **`96/96`** pages (`task-10144`).
- **Collection Integration:** `colCreateStatus: 201`, `colVerifyStatus: 200`, balanced `JournalEntry` (`6b162f6bc177f60f0f5401e8`) & `Payment` (`6b162f6bc177f60f0f5401e9`).
- **FSMS → ERP Order Push (`400 Insufficient stock`):** FSMS reached Mother ERP over local HTTP and failed stock validation because Central Warehouse `6b127cf5d8ca5bb407b0cb67` has `0` available stock for existing product `E2E_TEST_SKU_01` (existing product balances were not modified per rules).

---

## 4. Remaining Blockers & Cleanup Manifest

1. **Pre-existing Consolidated Dashboard `HTTP 500`** (`GET /api/v1/dashboard/executive?period=last_30_days` `CastError` on legacy `productId: "null"`).
2. **Cleanup Manifest:** See [LIVE_E2E_2026_12_06_002_CLEANUP_MANIFEST.md](file:///D:/own/Delear%20Project/field-sales-management-system/docs/LIVE_E2E_2026_12_06_002_CLEANUP_MANIFEST.md) (no test records deleted automatically).
