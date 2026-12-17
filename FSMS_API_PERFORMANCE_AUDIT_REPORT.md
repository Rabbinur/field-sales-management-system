# API PERFORMANCE BEFORE / AFTER COMPARISON
**Generated:** 2026-12-17T12:32:22.332Z

## 1. Mother ERP Targeted Endpoint Comparison
| Endpoint | Status (Before → After) | Before p95 | After p50 | After p95 | Improvement |
|---|---|---:|---:|---:|---:|
| `/api/v1/accounting/reports/balance-sheet` | 200 → 200 | 2483 ms | 458 ms | 756 ms | 70% |
| `/api/v1/reports/kpis` | 200 → 200 | 1728 ms | 151 ms | 161 ms | 91% |
| `/api/v1/reports/trial-balance` | 200 → 200 | 1333 ms | 94 ms | 108 ms | 92% |
| `/api/v1/reports/profit-loss` | 200 → 200 | 1297 ms | 90 ms | 102 ms | 92% |
| `/api/v1/accounts` | 200 → 200 | 1284 ms | 110 ms | 116 ms | 91% |
| `/api/v1/accounting/reports/profit-loss` | 200 → 200 | 1246 ms | 104 ms | 119 ms | 90% |
| `/api/v1/accounting/reports/trial-balance` | 200 → 200 | 1166 ms | 107 ms | 122 ms | 90% |
| `/api/v1/accounting/reports/ledger` | 500 → 400 | 49 ms | 55 ms | 57 ms | -16% |
| `/api/v1/auth/me` | 200 → 200 | 49 ms | 61 ms | 78 ms | -59% |
| `/api/v1/notifications` | 200 → 200 | 107 ms | 108 ms | 121 ms | -13% |

## 2. Post-Optimization Concurrency Test (5 Concurrent Requests)
| Endpoint | Concurrency | Total Wall Time | Max Request Time | Result |
|---|---:|---:|---:|---|
| `/api/v1/accounting/reports/balance-sheet` | 5 | 198 ms | 196 ms | 0% errors (all 200) |
| `/api/v1/reports/kpis` | 5 | 436 ms | 434 ms | 0% errors (all 200) |
| `/api/v1/auth/me` | 5 | 147 ms | 146 ms | 0% errors (all 200) |

## 3. FSMS Baseline Summary (All Tested GET Endpoints Already Under Target)
- `49` non-dynamic GET endpoints tested; **100% of accessible endpoints achieved p95 <= 261 ms** (target: `< 500 ms` simple reads, `< 1,500 ms` analytics).
- Regression suites after all edits:
  - Mother ERP: `npx tsc --noEmit` (**PASS**), `npm test` (**295/295 PASS**, 68 suites), `npm run build` (**PASS**, 99/99 pages).
  - FSMS: `npm run typecheck` (**PASS**), `npm run lint` (**PASS**, 0 errors), `npm test` (**341/341 PASS**, 49 files), `npm run build` (**PASS**, 96/96 pages).
