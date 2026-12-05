# Phase 16 Production Readiness & Deployment Plan

> **GATE:** Do NOT execute any production push, merge, DNS change, or deployment without explicit user authorization.

## 1. Permanent HTTPS Domain Plan
- **Mother ERP:** `https://erp.<your-domain>` (reverse proxy / TLS 1.3 via Cloudflare / Nginx / Managed PaaS; never expose `trycloudflare.com` quick tunnels in production).
- **FSMS:** `https://fsms.<your-domain>` (HTTPS mandatory for PWA Service Worker `/sw.js` + IndexedDB/RxDB + HttpOnly `Secure` cookies).
- **Integration Link:** Configure FSMS `ERPConfig.baseUrl` to `https://erp.<your-domain>` (SSRF guard allows HTTPS public domains only).

## 2. Production Environment Configuration Matrix
| Variable | Mother ERP | FSMS | Notes |
|---|---|---|---|
| `MONGODB_URI` / `MONGODB_URL` | Atlas `mother-company-delar` | Atlas `field-sales` | Least-privilege DB user, TLS enabled |
| `JWT_SECRET` / `AUTH_SECRET` | 256-bit random secret | 256-bit random secret | Distinct per app, rotated via secret manager |
| `ERP_ENCRYPTION_KEY` | N/A | 64-char hex / 32-byte key | Encrypts Mother ERP API credentials in DB |
| `FIELD_SALES_API_KEY` / `SECRET` | Set | Encrypted in `ERPConfig` | Shared service-to-service HMAC/header credentials |
| `NODE_ENV` | `production` | `production` | Enables `Secure` cookies & optimized Next.js build |

## 3. Secret Management & Atlas Backup Plan
- Store all secrets in deployment platform secret vault (never `.env` in Git).
- Enable MongoDB Atlas Continuous Cloud Backup + Point-in-Time Recovery (PITR) on `mother-company-delar` and `field-sales` before cutover; take an on-demand pre-release snapshot.

## 4. Rollback Strategy
- Keep `backup/suspect-origin-muktar-3ece80c`, `backup/muktar-before-sync`, and `mother-company-erp-sec-upgrade` preserved.
- Tag current release commits before deploy (`erp-v1.x`, `fsms-v1.x`).
- If post-deploy smoke fails: revert container/deployment to previous immutable tag and restore Atlas PITR snapshot only if schema/financial corruption occurred.

## 5. GitHub Push & Deployment Sequence (Pending User Approval)
1. Review `git status` and commit Phase 14–16 verified changes on `mother-company-erp` (`main`) and `field-sales-management-system` (`main`).
2. Push to `origin/main` for both repositories.
3. Deploy Mother ERP first -> verify `/login` and `/api/v1/integrations/field-sales/health`.
4. Deploy FSMS second -> update `ERPConfig.baseUrl` to permanent HTTPS Mother ERP domain -> trigger `/api/products/sync`.

## 6. Post-Deployment Smoke Tests & Financial Reconciliation Checklist
- **Smoke:** Unauthenticated `/dashboard` -> `/login`; Admin login + `/products` search; SR login + Service Worker active + `/sr/orders` SKU search; test order + test collection + manager verification + cleanup.
- **Monitoring:** Track 5xx rate, `/api/sync/push` failures, `ERPConfig` circuit-breaker state, and Atlas connection pool usage.
- **Financial Reconciliation:** Verify `SUM(verified collections) == CustomerDealershipAccount` balance reductions, no pending collections deducted from customer due, and `InventoryBalance.availableQuantity == onHandQuantity - reservedQuantity`.
