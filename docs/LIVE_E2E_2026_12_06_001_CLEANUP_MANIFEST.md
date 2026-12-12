# LIVE E2E TEST DATA CLEANUP MANIFEST — `LIVE_E2E_2026_12_06_001`

**Execution Tag:** `LIVE_E2E_2026_12_06_001`  
**Databases:** `mother-company-delar-staging`, `field-sales-staging`  
**Status:** **NOT DELETED** *(Preserved per Section 9 rules; awaiting explicit user approval before any deletion.)*

---

## 1. Mother ERP Staging (`mother-company-delar-staging`)

| Collection | Record IDs | Notes / References |
|---|---|---|
| `dealerships` | `6b1581f07f9a10e6cf119503` (`LIVE_E2E_2026_12_06_001_DLR1`), `6b1581f07f9a10e6cf119504` (`LIVE_E2E_2026_12_06_001_DLR2`) | Synthetic test dealerships |
| `dealershipproducts` | `6b1581f07f9a10e6cf119505`, `6b1581f07f9a10e6cf119507` | Reference existing read-only products (`E2E_TEST_SKU_01`, `P11_MX91QX1Q_TEA_500G`) |
| `inventorybalances` | `6b1581f07f9a10e6cf119506`, `6b1581f07f9a10e6cf119508` | Linked to `dlr1Id`; note `3` units reserved from failed `orders/reserve` validation |
| `users` | `6b1581f07f9a10e6cf119509` (`live.e2e.staff@p174.local`) | Synthetic staff RBAC test user |
| `customers` | `6b1581f2354d8a3d27519101` (`LIVE_E2E_2026_12_06_001 Shop`) | Synthetic customer |
| `customerdealershipaccounts` | `6b1581f27f9a10e6cf11950f` | Links customer `6b1581f2354d8a3d27519101` ↔ dealership `6b1581f07f9a10e6cf119503` |
| `deliverycollections` | `6b1581f7354d8a3d2751910f` | Collection (`BDT 150`) for customer `6b1581f2354d8a3d27519101` |
| `payments` | `6b1581f4354d8a3d27519109`, `6b1581f4354d8a3d2751910c`, `6b1581f7354d8a3d27519111` | Partial, full, and verified collection settlement payments |
| `journalentries` | `6b1581f3354d8a3d27519108`, `6b1581f4354d8a3d2751910b`, `6b1581f7354d8a3d27519110` | Balanced double-entry journals linked to the 3 payments above |

*(Note: Existing products `E2E_TEST_SKU_01` and `P11_MX91QX1Q_TEA_500G` were read-only and NOT modified.)*

---

## 2. FSMS Staging (`field-sales-staging`)

| Collection | Record IDs | Cross-System References |
|---|---|---|
| `organizations` | `6b1581f07f9a10e6cf11950a` | `LIVE_E2E_2026_12_06_001 Org` |
| `dealerships` | `6b1581f07f9a10e6cf119503`, `6b1581f07f9a10e6cf119504` | Same IDs as ERP dealerships |
| `users` | `6b1581f07f9a10e6cf11950b` (`live.e2e.sr@p174.local`) | Assigned to `6b1581f07f9a10e6cf119503` |
| `memberships` | `6b1581f07f9a10e6cf11950c` | Links SR `6b1581f07f9a10e6cf11950b` to `6b1581f07f9a10e6cf119503` |
| `products` | `6b1581f07f9a10e6cf11950d`, `6b1581f07f9a10e6cf11950e` | Synthetic FSMS product mappings (`*-LIVE_E2E_2026_12_06_001-*`) |
| `outlets` | `6b1581f67f9a10e6cf119510` | Links `erpCustomerId: 6b1581f2354d8a3d27519101` |

---

## 3. Proposed Cleanup Dependency Order (Upon Explicit Approval)

1. **Mother ERP Staging:** `journalentries` → `payments` → `deliverycollections` → `stockreservations` (if any tagged `LIVE_E2E_2026_12_06_001`) → `customerdealershipaccounts` → `customers` → `inventorybalances` → `dealershipproducts` → `users` → `dealerships`.
2. **FSMS Staging:** `outlets` → `products` → `memberships` → `users` → `dealerships` → `organizations`.
