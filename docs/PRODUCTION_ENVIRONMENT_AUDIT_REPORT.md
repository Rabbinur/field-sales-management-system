# Production Environment Audit & Deployment Preparation Report

**Applications:** Field Sales Management System (FSMS) + Mother Company ERP  
**Audit Mode:** Strictly Read-Only (no `.env` overwrites, no secret rotation, no Atlas/Vercel changes, no deployment, zero production writes)  
**Final Verdict:** **`READY AFTER ENVIRONMENT FIXES`**

---

## A. Environment Inventory

### 1. Existing Files Discovered
- **FSMS (`D:\own\Delear Project\field-sales-management-system`):** `.env`, `.env.example`, `package.json` *(no `.env.local`, `.env.production`, `.env.production.local`, or `vercel.json`)*.
- **Mother ERP (`D:\own\Delear Project\mother-company-erp`):** `.env`, `.env.example`, `package.json`, `vercel.json` *(no `.env.local`, `.env.production`, or `.env.production.local`)*.

### 2. Variable Audit (Derived from `process.env` Usage in Source Code — Zero Secret Values Exposed)

| Application | Source | Variable | Status | Validation Notes |
|---|---|---|---|---|
| FSMS | `.env` | `NODE_ENV` | **Missing / Unset** | Defaults to `development` locally; Vercel sets `production` at runtime |
| FSMS | `.env` | `MONGODB_URI` | **Missing** | Code falls back to `MONGODB_URL` |
| FSMS | `.env` | `MONGODB_URL` | **Present (Atlas M0)** | `mongodb+srv://`, DB `field-sales` (`atlas-srjymx-shard-0`), missing explicit `retryWrites=true&w=majority` |
| FSMS | `.env` | `SESSION_SECRET` | **INVALID (Placeholder)** | `64` chars, matches placeholder/dev pattern (`isPlaceholder: true`) |
| FSMS | `.env` | `SESSION_COOKIE_NAME` | **Present** | `fsms_session` |
| FSMS | `.env` | `SESSION_MAX_AGE_DAYS` | **Present** | `7` |
| FSMS | `.env` | `ERP_PROVIDER` | **UNSAFE for Prod** | Currently `mock` instead of live Mother ERP provider |
| FSMS | `.env` | `ERP_ENCRYPTION_KEY` | **MISSING (Blocker)** | Required `>=32` chars in `validateProductionEnv()` |
| FSMS | `.env` | `MOTHER_ERP_URL` | **INVALID for Prod** | `http://localhost:...` (`isHttps: false`, `isLocalhost: true`) |
| FSMS | `.env` | `MOTHER_ERP_API_KEY` | **Present** | `19` chars (matches Mother ERP `FIELD_SALES_API_KEY`) |
| FSMS | `.env` | `MOTHER_ERP_API_SECRET` | **Present (Short)** | `22` chars (functional match, `<32` chars) |
| FSMS | `.env` | `ALLOW_LOCAL_STAGING_ERP_HTTP` | **Unset (Safe)** | Must remain unset/`false` in production |
| FSMS | `.env` | `CRON_SECRET` / `RECONCILIATION_CRON_SECRET` | **Missing** | Required if scheduled reconciliation/cron endpoints are invoked |
| FSMS | `.env` | `MONGODB_MAX_POOL_SIZE` / `MIN_POOL_SIZE` | **Missing** | Defaults to `20` / `2` in `src/lib/db/mongodb.ts` |
| Mother ERP | `.env` | `NODE_ENV` | **Missing / Unset** | Vercel sets `production` at runtime |
| Mother ERP | `.env` | `MONGODB_URI` | **Missing** | Code falls back to `MONGODB_URL` |
| Mother ERP | `.env` | `MONGODB_URL` | **Present (Atlas M0)** | `mongodb+srv://`, DB `mother-company-delar` (`atlas-srjymx-shard-0`), missing explicit `retryWrites=true&w=majority` |
| Mother ERP | `.env` | `JWT_SECRET` | **WEAK (17 chars)** | Present, `17` chars (`<32` chars); `jwt.ts` also has a hardcoded fallback string |
| Mother ERP | `.env` | `AUTH_SECRET` | **Missing** | `jwt.ts` checks `JWT_SECRET || AUTH_SECRET` |
| Mother ERP | `.env` | `FIELD_SALES_API_KEY` | **Present** | `19` chars (matches FSMS `MOTHER_ERP_API_KEY`) |
| Mother ERP | `.env` | `FIELD_SALES_API_SECRET` | **Present (Short)** | `22` chars (`<32` chars) |
| Mother ERP | `.env` | `CRON_SECRET` | **MISSING (Blocker)** | Required by `vercel.json` cron `/api/cron/automation` (`cron-auth.ts` returns `500` if unset) |
| Mother ERP | `.env` | Optional Integrations (`RESEND_API_KEY`, `PAYMENT_GATEWAY_*`, `GOOGLE_VISION_KEY`, `SUPPORT_HMAC_SECRET`) | **Missing** | Required only if those optional features are enabled |

---

## B. MongoDB Atlas Production Readiness (Read-Only)

- **Cluster Observed:** `atlas-srjymx-shard-0` (MongoDB `8.0.40-patch-1d3ae863dea`), `connections.available: 498` (`500` max connections) — **Atlas M0 Shared/Free Tier**.
- **Databases on Cluster:**
  - `field-sales`: `20` collections, `494` objects, `0.28 MB` data, `5.73 MB` indexes (`175` indexes).
  - `mother-company-delar`: `28` collections, `33` objects, `0.01 MB` data, `1.68 MB` indexes (`205` indexes).
  - Same M0 cluster also hosts staging DBs (`field-sales-staging`, `mother-company-delar-staging`).
- **Assessment:** **UNSUITABLE FOR PRODUCTION.** Sharing an M0 512MB / 500-connection cluster between staging and production creates storage exhaustion, noisy-neighbor contention, and lack of dedicated backup/SLA guarantees.
- **Access Limitation:** Atlas CLI (`atlas`) is not installed locally; IP allowlist, database user RBAC granularity, and automated backup snapshot schedules require manual verification in the MongoDB Atlas UI.

---

## C. Vercel Configuration & ERP Connectivity

- **Vercel CLI / Account Access:** `vercel` CLI is not installed and no Vercel plugin is connected; therefore, Vercel project mappings, production branches, Node.js runtime versions, Preview/Production env vars, domains, and deployment protection could not be inspected automatically and require **manual verification in the Vercel Dashboard**.
- **Repository Deployment Files Verified:**
  - `mother-company-erp/vercel.json` defines a daily cron (`GET /api/cron/automation`, `"0 0 * * *"`), which requires `CRON_SECRET` in Vercel Production env vars.
  - Both `next.config.ts` enforce `typescript.ignoreBuildErrors: false`, `poweredByHeader: false`, and strict security headers (`HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- **ERP Connectivity & URL Validation:**
  - Currently FSMS `.env` sets `ERP_PROVIDER="mock"` and `MOTHER_ERP_URL="http://localhost:..."`, which is blocked in `NODE_ENV=production` by `validateExternalHttpUrl` (`src/lib/security/url-validator.ts`).
  - Live production connectivity between Vercel deployments could not be tested because production deployments/URLs are not yet live.

---

## D. Proposed Mother ERP Health Monitoring (Phase 6 — Proposal Only)

Mother ERP currently has **no** `/api/health` endpoint. Proposed lightweight endpoints (do not deploy without approval):
1. **Liveness (`GET /api/health`):** Returns `200 { status: "ok", timestamp }` without DB calls or secrets.
2. **Readiness (`GET /api/health?ready=true` or `GET /api/ready`):** Calls `connectDB()` + `mongoose.connection.db.admin().ping()` with a `3000 ms` timeout; returns `200 { status: "ready", db: "connected" }` or `503 { status: "degraded", db: "unavailable" }` with zero credentials, URIs, or stack traces exposed.

---

## E. Risk Classification

| Severity | Finding |
|---|---|
| **BLOCKER** | FSMS `.env` has placeholder `SESSION_SECRET`, missing `ERP_ENCRYPTION_KEY`, `ERP_PROVIDER="mock"`, and `MOTHER_ERP_URL="http://localhost:..."` (`http:`). |
| **BLOCKER** | Mother ERP `.env` has weak `17`-char `JWT_SECRET` and missing `CRON_SECRET` (breaking `vercel.json` `/api/cron/automation`). |
| **BLOCKER** | Production DB URIs point to the shared **Atlas M0** cluster (`atlas-srjymx-shard-0`) that also hosts staging databases. |
| **HIGH** | `MONGODB_URL` strings lack explicit `?retryWrites=true&w=majority` and `MONGODB_URI` is unset (relying on fallback). |
| **HIGH** | Vercel Dashboard settings (Production/Preview env vars, domains, Node.js version, branch protection) & Atlas UI settings (IP allowlist, backups, DB user roles) unverified due to missing CLI/account access. |
| **MEDIUM** | Mother ERP lacks `/api/health` liveness/readiness endpoints for uptime monitoring. |
| **MEDIUM** | Integration API secrets (`MOTHER_ERP_API_SECRET` / `FIELD_SALES_API_SECRET`) are `22` chars (`<32` chars). |
| **LOW** | `mother-company-erp/src/lib/auth/jwt.ts` contains a hardcoded dev fallback string if both `JWT_SECRET` and `AUTH_SECRET` are unset. |

---

## F. Required Actions

### 1. Must Fix Before Production
1. Provision a **dedicated MongoDB Atlas production cluster** (M10+ recommended, isolated from staging) with automated backups, least-privilege DB user, and explicit `retryWrites=true&w=majority` in `MONGODB_URI` / `MONGODB_URL`.
2. Configure **Vercel Production Environment Variables** for **FSMS**:
   - `NODE_ENV=production`
   - `MONGODB_URI` / `MONGODB_URL` -> Production Atlas FSMS DB
   - `SESSION_SECRET` -> `>=32`-char unique cryptographically random secret (replace placeholder)
   - `ERP_ENCRYPTION_KEY` -> `>=32`-char (or 64-hex) key
   - `ERP_PROVIDER` -> live Mother ERP provider (not `mock`)
   - `MOTHER_ERP_URL` -> `https://` production Mother ERP domain (never `localhost`)
   - `ALLOW_LOCAL_STAGING_ERP_HTTP` -> unset or `false`
   - `MOTHER_ERP_API_KEY` & `MOTHER_ERP_API_SECRET` -> matching production credentials
3. Configure **Vercel Production Environment Variables** for **Mother ERP**:
   - `NODE_ENV=production`
   - `MONGODB_URI` / `MONGODB_URL` -> Production Atlas Mother ERP DB
   - `JWT_SECRET` / `AUTH_SECRET` -> `>=32`-char unique cryptographically random secret
   - `FIELD_SALES_API_KEY` & `FIELD_SALES_API_SECRET` -> matching FSMS credentials
   - `CRON_SECRET` -> `>=32`-char secret for `vercel.json` `/api/cron/automation`
4. Manually verify in **Vercel Dashboard** and **Atlas UI**: separate projects/repos, `main` production branch, Node.js version, custom HTTPS domains, and Atlas IP allowlist/backups.

### 2. Recommended Before Production
1. Add the proposed `/api/health` liveness/readiness endpoint to Mother ERP.
2. Rotate `MOTHER_ERP_API_SECRET` / `FIELD_SALES_API_SECRET` to `>=32`-char random values in production.
3. Configure `CRON_SECRET` / `RECONCILIATION_CRON_SECRET` and `MONGODB_MAX_POOL_SIZE` / `MONGODB_MIN_POOL_SIZE` in FSMS Vercel env if needed for serverless pooling.

### 3. Optional Post-Launch Improvements
1. Remove the hardcoded fallback string in `mother-company-erp/src/lib/auth/jwt.ts` in production mode (fail closed if `JWT_SECRET` and `AUTH_SECRET` are missing).
2. Configure optional third-party integration keys (`RESEND_API_KEY`, `PAYMENT_GATEWAY_*`, `GOOGLE_VISION_KEY`) when those modules are activated.

---

## G. Final Verdict

**`READY AFTER ENVIRONMENT FIXES`**

Application code, TypeScript checks, automated tests (`266/266` + `341/341`), and production builds (`87/87` + `96/96`) are verified clean, but **production deployment must not proceed** until the dedicated production Atlas cluster and Vercel Production environment variables listed in Section F.1 are configured and verified.
