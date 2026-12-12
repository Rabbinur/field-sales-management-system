# LIVE_E2E_2026_12_07_003 Cleanup Manifest

Execution tag: `LIVE_E2E_2026_12_07_003`  
Environments: `mother-company-delar-staging` and `field-sales-staging` only (no production data touched).  
Preservation note: All `_001`, `_002`, and pre-existing product/inventory records were preserved untouched.

## 1. Mother ERP (`mother-company-delar-staging`)

- Synthetic Customer: `6b163374778c7e2184321713`
- Synthetic Product: `6b16336b6db8d3d614450edb` (`SKU: LIVE_E2E_003_SKU_067060`)
- Synthetic ProductVariant: `6b16336b6db8d3d614450edc`
- Synthetic InventoryBalance: `6b16336b6db8d3d614450ede` (initial stock: `100`)
- Created Orders (all `orderStatus: "confirmed"`, `grandTotal: 500`):
  - `6b163c94778c7e2184321718` (`ORD-202612-5375`, reservation `6b163c94778c7e2184321717`, notes: `LIVE_E2E_2026_12_07_003 VERIFIED ORDER`)
  - `6b163d43778c7e218432171d` (`ORD-202612-2522`, reservation `6b163d43778c7e218432171c`, notes: `LIVE_E2E_2026_12_07_003 OFFLINE BROWSER ORDER`)
  - `6b163dc8778c7e2184321722` (`ORD-202612-8808`, reservation `6b163dc8778c7e2184321721`, notes: `LIVE_E2E_2026_12_07_003 OFFLINE BROWSER ORDER`)
  - `6b163e0a778c7e2184321727` (`ORD-202612-3819`, reservation `6b163e0a778c7e2184321726`, notes: `LIVE_E2E_2026_12_07_003 OFFLINE BROWSER ORDER`)

## 2. FSMS (`field-sales-staging`)

- Synthetic Business/Organization: `6b16336b6db8d3d614450edf`
- Synthetic Dealership: `6b16336b6db8d3d614450ed9` (`code: LIVE_E2E_2026_12_07_003_DLR1_067060`, `erpDealershipCode: 6b163374778c7e2184321713`)
- Synthetic SR User: `6b16336b6db8d3d614450ee1` (`live.e2e3.sr.067060@p174.local`, `role: SALES_REPRESENTATIVE`)
- Synthetic Outlet: `6b1633746db8d3d614450ee5` (`OUT-LIVE_E2E_2026_12_07_003-067060`, `LIVE_E2E_2026_12_07_003 Shop`)
- Synthetic Product: `6b16336b6db8d3d614450ee3` (`erpProductId: 6b16336b6db8d3d614450edb`, `SKU: LIVE_E2E_003_SKU_067060`)
- Created Orders:
  - `6b16337d9e62b881b42683b6` (`ORD-20261207-03090C`, pre-fix `PENDING_ERP`/`FAILED`)
  - `6b1634159e62b881b42683be` (`ORD-20261207-3E598E`, pre-fix `PENDING_ERP`/`FAILED`)
  - `6b163c94e8d43c55c720b0c9` (`ORD-20261207-A86E60`, `ERP_ACCEPTED`, `erpOrderId: 6b163c94778c7e2184321718`)
  - `6b163d42e8d43c55c720b0d1` (`ORD-20261207-4EECE7`, `ERP_ACCEPTED`, `erpOrderId: 6b163d43778c7e218432171d`)
  - `6b163dc7e8d43c55c720b0d7` (`ORD-20261207-9E5F35`, `ERP_ACCEPTED`, `erpOrderId: 6b163dc8778c7e2184321722`)
  - `6b163e09e8d43c55c720b0dd` (`ORD-20261207-EC0814`, `ERP_ACCEPTED`, `erpOrderId: 6b163e0a778c7e2184321727`)
- Created IntegrationOutbox Events:
  - `6b16337d9e62b881b42683b7` (`EVT-b3830835-724a-457d-bf2d-f30108814b3f`, `DEAD_LETTER`)
  - `6b1634159e62b881b42683bf` (`EVT-15e24c0d-fc04-4b8b-bf14-423c6a713419`, `DEAD_LETTER`)
  - `6b163c94e8d43c55c720b0ca` (`EVT-d0e2c28d-b9f0-4ed2-afdb-7958c4b3ddc7`, `SUCCEEDED`)
  - `6b163d43e8d43c55c720b0d2` (`EVT-fd4c14f4-e288-4da3-a6f4-c5833645fb73`, `SUCCEEDED`)
  - `6b163dc7e8d43c55c720b0d8` (`EVT-47fc070e-5aec-4cf8-b20f-ccb4acdc9070`, `SUCCEEDED`)
  - `6b163e09e8d43c55c720b0de` (`EVT-c55cc8c2-a7ea-4ab3-9550-1e81777760c0`, `SUCCEEDED`)
