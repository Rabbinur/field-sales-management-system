# LIVE_E2E_2026_12_07_003 Database Reconciliation Report (Read-Only)

**Execution Tag:** `LIVE_E2E_2026_12_07_003`  
**Databases Inspected:** `mother-company-delar-staging`, `field-sales-staging`  
**Mode:** Strict Read-Only Audit (zero writes, zero replays, zero cleanup performed)

---

## Executive Verdict

- **Unexplained Discrepancies:** `0`
- **Potential Duplicates:** `0`
- **Inventory Equation:** `Available (92) = On Hand (100) - Reserved (8)` — **Reconciled to 0 variance**
- **Why 4 ERP Orders & 4 `ERP_ACCEPTED` FSMS Orders Exist:**
  - `1` API integration test order (`ORD-20261207-A86E60` -> `ORD-202612-5375`)
  - `3` separate Playwright offline browser runs (`task-10404`, `task-10416`, `task-10426`), each using a fresh `userDataDir` and therefore queueing its own distinct offline mutation UUID (`eaf21799-...`, `1f2ba29c-...`, `c4bd6d13-...`). The first two Playwright runs (`task-10404`, `task-10416`) timed out at 90s while inspecting IndexedDB *after* `POST /api/sync/push` had already succeeded on the server; `task-10426` completed cleanly end-to-end.
  - The earlier manifest text mentioning "three FSMS orders marked `ERP_ACCEPTED`" had miscounted; `field-sales-staging.orders` actually contains **6** total `_003` orders (`2` pre-fix `FAILED` + `4` post-fix `ERP_ACCEPTED`), matching the **4** ERP orders 1-for-1.

---

## 1. Complete FSMS-to-ERP Order Mapping (All 6 FSMS Orders)

All 6 orders belong to Dealership `6b16336b6db8d3d614450ed9` (`LIVE_E2E_2026_12_07_003_DLR1_067060`), SKU `LIVE_E2E_003_SKU_067060`, Quantity `2`, Subtotal/Grand Total `500 BDT`.

| # | FSMS Order ID | FSMS Order # | Created At (UTC) | Source / Notes | Status / ERP Sync | Idempotency Key (UUID suffix) | Outbox Event ID & Status | ERP Order ID & Order # | Classification |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `6b16337d9e62b881b42683b6` | `ORD-20261207-03090C` | `2026-12-07T04:18:05.241Z` | `WEB_PORTAL` / `LIVE_E2E_2026_12_07_003` | `PENDING_ERP` / `FAILED` | `...212e26a9-e1cc-47e5-86f9-2fedeeab186a` | `6b16337d9e62b881b42683b7` (`EVT-b3830835-...`) / `DEAD_LETTER` | `null` / None | **Failed test attempt** (pre-fix missing `erpDealershipCode`) |
| 2 | `6b1634159e62b881b42683be` | `ORD-20261207-3E598E` | `2026-12-07T04:20:37.756Z` | `SR_MOBILE` / `...OFFLINE BROWSER ORDER` | `PENDING_ERP` / `FAILED` | `...3f3a611a-11cb-489b-b85b-6ea375e57dd4` | `6b1634159e62b881b42683bf` (`EVT-15e24c0d-...`) / `DEAD_LETTER` | `null` / None | **Failed test attempt** (pre-fix `task-10263` offline browser sync) |
| 3 | `6b163c94e8d43c55c720b0c9` | `ORD-20261207-A86E60` | `2026-12-07T04:56:52.100Z` | `WEB_PORTAL` / `...VERIFIED ORDER` | `ERP_ACCEPTED` / `ACCEPTED` | `...85fc50b3-7ee7-476d-919b-595daf2920ed` | `6b163c94e8d43c55c720b0ca` (`EVT-d0e2c28d-...`) / `SUCCEEDED` | `6b163c94778c7e2184321718` / `ORD-202612-5375` | **Expected separate test submission** (`verify_order_erp_003.mjs`) + **Confirmed idempotent replay** on retry (`HTTP 200`, `isIdempotentReplay: true`) |
| 4 | `6b163d42e8d43c55c720b0d1` | `ORD-20261207-4EECE7` | `2026-12-07T04:59:46.943Z` | `SR_MOBILE` / `...OFFLINE BROWSER ORDER` | `ERP_ACCEPTED` / `ACCEPTED` | `...eaf21799-4d64-4951-a5ab-d00de31b2fd5` | `6b163d43e8d43c55c720b0d2` (`EVT-fd4c14f4-...`) / `SUCCEEDED` | `6b163d43778c7e218432171d` / `ORD-202612-2522` | **Expected separate test submission** (Playwright run `task-10404` offline browser sync before 90s IDB timeout) |
| 5 | `6b163dc7e8d43c55c720b0d7` | `ORD-20261207-9E5F35` | `2026-12-07T05:01:59.722Z` | `SR_MOBILE` / `...OFFLINE BROWSER ORDER` | `ERP_ACCEPTED` / `ACCEPTED` | `...1f2ba29c-7614-4069-a469-97c23d44cdee` | `6b163dc7e8d43c55c720b0d8` (`EVT-47fc070e-...`) / `SUCCEEDED` | `6b163dc8778c7e2184321722` / `ORD-202612-8808` | **Expected separate test submission** (Playwright run `task-10416` offline browser sync before 90s IDB timeout) |
| 6 | `6b163e09e8d43c55c720b0dd` | `ORD-20261207-EC0814` | `2026-12-07T05:03:05.586Z` | `SR_MOBILE` / `...OFFLINE BROWSER ORDER` | `ERP_ACCEPTED` / `ACCEPTED` | `...c4bd6d13-3740-4509-9af0-dba7e1fbb86f` | `6b163e09e8d43c55c720b0de` (`EVT-c55cc8c2-...`) / `SUCCEEDED` | `6b163e0a778c7e2184321727` / `ORD-202612-3819` | **Expected separate test submission** (final completed Playwright run `task-10426`) |

---

## 2. Reconciliation of All 4 Mother ERP Orders

All 4 ERP orders are for Customer `6b163374778c7e2184321713`, Warehouse `6b127cf5d8ca5bb407b0cb67`, Product `6b16336b6db8d3d614450edb`, Variant `6b16336b6db8d3d614450edc`, SKU `LIVE_E2E_003_SKU_067060`, Quantity `2`, `customerPriceSnapshot: 250`, `subtotal: 500`, `grandTotal: 500`, `orderStatus: "confirmed"`, `fulfillmentStatus: "unfulfilled"`.

| ERP Order ID | ERP Order # | Corresponding FSMS Order | Reservation ID & # | Reservation Status | Qty Reserved | Created At (UTC) | Classification |
|---|---|---|---|---|---|---|---|
| `6b163c94778c7e2184321718` | `ORD-202612-5375` | `6b163c94e8d43c55c720b0c9` (`ORD-20261207-A86E60`) | `6b163c94778c7e2184321717` (`RES-202612-9485`) | `active` | `2` | `2026-12-07T04:56:52.900Z` | **Expected separate test submission** |
| `6b163d43778c7e218432171d` | `ORD-202612-2522` | `6b163d42e8d43c55c720b0d1` (`ORD-20261207-4EECE7`) | `6b163d43778c7e218432171c` (`RES-202612-9948`) | `active` | `2` | `2026-12-07T04:59:47.851Z` | **Expected separate test submission** |
| `6b163dc8778c7e2184321722` | `ORD-202612-8808` | `6b163dc7e8d43c55c720b0d7` (`ORD-20261207-9E5F35`) | `6b163dc8778c7e2184321721` (`RES-202612-8776`) | `active` | `2` | `2026-12-07T05:02:00.488Z` | **Expected separate test submission** |
| `6b163e0a778c7e2184321727` | `ORD-202612-3819` | `6b163e09e8d43c55c720b0dd` (`ORD-20261207-EC0814`) | `6b163e0a778c7e2184321726` (`RES-202612-9514`) | `active` | `2` | `2026-12-07T05:03:06.323Z` | **Expected separate test submission** |

No ERP order exists for customer `6b163374778c7e2184321713` without a matching `ERP_ACCEPTED` FSMS order.

---

## 3. Inventory Reconciliation (`LIVE_E2E_003_SKU_067060`)

**InventoryBalance ID:** `6b16336b6db8d3d614450ede` (`mother-company-delar-staging.inventorybalances`)

| Metric | Value | Notes |
|---|---|---|
| Initial On-Hand Quantity | `100` | Created at `2026-12-07T04:17:47.501Z` |
| Current On-Hand Quantity | `100` | Unchanged (no fulfillment/dispatch) |
| Reserved Quantity | `8` | Sum of 4 active reservations (`2 + 2 + 2 + 2 = 8`) |
| Available Quantity | `92` | `100 - 8 = 92` |
| Active Reservations Count | `4` | Zero released, zero duplicate reservations |

**StockMovement Ledger (`stockmovements`):**
1. `STK-RES-202612-5232` (`04:56:52.776Z`): `ORD-202612-5375`, `qty: 2`, `reserved: 0 -> 2`
2. `STK-RES-202612-4472` (`04:59:47.742Z`): `ORD-202612-2522`, `qty: 2`, `reserved: 2 -> 4`
3. `STK-RES-202612-9011` (`05:02:00.390Z`): `ORD-202612-8808`, `qty: 2`, `reserved: 4 -> 6`
4. `STK-RES-202612-3996` (`05:03:06.227Z`): `ORD-202612-3819`, `qty: 2`, `reserved: 6 -> 8`

**Inventory Equation Verification:**
$$\text{Available } (92) = \text{On Hand } (100) - \text{Reserved } (8)$$
*(Matches the over-stock test observation `available 98` at `04:56:53Z` right after reservation 1, followed by reservations 2–4 reducing `available` `98 -> 96 -> 94 -> 92`.)*

---

## 4. `DEAD_LETTER` Outbox Events Investigation

1. **`6b16337d9e62b881b42683b7` (`EVT-b3830835-724a-457d-bf2d-f30108814b3f`)**
   - **Why `DEAD_LETTER`:** Pre-fix dealership `6b16336b6db8d3d614450ed9` lacked `erpDealershipCode`, so `externalCustomerId` defaulted to `"LIVE_E2E_2026_12_07_003_DLR1_067060"`. Mother ERP rejected it with `VALIDATION_ERROR`: `"input must be a 24 character hex string, 12 byte Uint8Array, or an integer"` (`04:18:05.657Z`).
   - **ERP Side Impact:** **None** (0 ERP orders, 0 reservations, 0 stock movements).
   - **Retry Observation:** When `verify_order_erp_003.mjs` retried this exact `idempotencyKey` (`212e26a9-...`) via `POST /api/orders` at `04:56:58Z`, `OrderService` reused FSMS order `6b16337d9e62b881b42683b6` without creating a duplicate `Order`, then `OutboxService.enqueueEvent` threw `E11000 duplicate key error` on `integrationoutboxes.idempotencyKey_1` (HTTP `500`), leaving `idempotencyrecords` (`6b1633789e62b881b42683b5`) as `FAILED` and preventing any partial ERP mutation. *(Failed test attempt — safe against duplicate ERP creation, though `POST /api/orders` replay of a `DEAD_LETTER` key hits `OutboxService.enqueueEvent` uniqueness unless dispatched via `/api/orders/[id]/retry`.)*

2. **`6b1634159e62b881b42683bf` (`EVT-15e24c0d-fc04-4b8b-bf14-423c6a713419`)**
   - **Why `DEAD_LETTER`:** Same pre-fix `externalCustomerId` (`"LIVE_E2E_2026_12_07_003_DLR1_067060"`) during the initial Playwright run (`task-10263`, `04:20:38.142Z`).
   - **ERP Side Impact:** **None** (0 ERP orders, 0 reservations, 0 stock movements).
   - **Classification:** **Failed test attempt**; the newer Playwright runs generated fresh mutation UUIDs after `erpDealershipCode` was configured and succeeded cleanly.

---

## 5. Offline Browser Idempotency Evidence

- **Why 3 `ERP_ACCEPTED` `OFFLINE BROWSER ORDER` records exist:** `run_playwright_offline_order_003.mjs` was executed 3 times post-fix (`task-10404`, `task-10416`, `task-10426`). Each invocation created a fresh temporary browser profile (`fs.mkdtempSync(..., "pw-fsms-offline-")`), generating 3 distinct offline mutation IDs (`eaf21799-...`, `1f2ba29c-...`, `c4bd6d13-...`).
- **Final Intended Offline Submission (`task-10426`):**
  - **Offline capture & reload:** `ctx1` queued **1** offline order (`validationShownOffline: true`, `offlineSaveBanner: true`) and retained it across offline reload (`offlineReloadHasDraft: true`).
  - **Persistent browser restart:** `ctx1` closed and `ctx2` launched with the **same** `userDataDir` while still offline; `browserRestartHasDraft: true` confirmed the **same** draft was restored without generating a new order.
  - **Repeated Sync clicks:** Clicking Sync twice upon reconnect sent only **1** `POST /api/sync/push` (`HTTP 200`), mapping 1:1 to FSMS Order `6b163e09e8d43c55c720b0dd` (`ORD-20261207-EC0814`) and Mother ERP Order `6b163e0a778c7e2184321727` (`ORD-202612-3819`, Reservation `6b163e0a778c7e2184321726`).
  - **Idempotency Record:** `6b163e05e8d43c55c720b0dc` (`status: "COMPLETED"`).

---

## 6. Next Step

All `_003` database records are fully reconciled with zero unexplained discrepancies or duplicates. **Awaiting explicit user approval before performing any `_003` test data cleanup or database mutation.**
