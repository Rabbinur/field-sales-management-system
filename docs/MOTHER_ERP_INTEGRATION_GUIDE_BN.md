# Mother ERP ↔ FSMS — ইন্টিগ্রেশন, সেটআপ ও অপারেশনাল ডকুমেন্টেশন

> **নিরাপত্তা নোট:** এই ডকুমেন্টেশনে কোনো বাস্তব secret, API key বা database credential উল্লেখ করা হয়নি। প্রোডাকশনে সবসময় environment-specific শক্তিশালী secret ব্যবহার করুন।

---

## ১. Mother ERP (`mother-company-erp`) সেটআপ গাইড
1. রিপোজিটরি ডিরেক্টরি: `mother-company-erp` (প্রস্তাবিত লোকাল পোর্ট: `3001`)।
2. ডিপেনডেন্সি ইনস্টল: `npm install` (সর্বদা `package.json` এর যাচাইকৃত scripts ব্যবহার করুন)।
3. `.env` কনফিগারেশন তৈরি করে `MONGODB_URI`, `FIELD_SALES_API_KEY`, `FIELD_SALES_API_SECRET` এবং `CRON_SECRET` সেট করুন।
4. প্রোডাকশন বিল্ড যাচাই: `npm run build`।
5. লোকাল স্টার্ট: `npm run dev -- -p 3001` অথবা `npm run start -- -p 3001`।

## ২. FSMS (`field-sales-management-system`) সেটআপ গাইড
1. রিপোজিটরি ডিরেক্টরি: `field-sales-management-system` (প্রস্তাবিত লোকাল পোর্ট: `3000`)।
2. ডিপেনডেন্সি ইনস্টল: `npm install`।
3. `.env` কনফিগারেশনে `MONGODB_URI`, `SESSION_SECRET`, `ERP_ENCRYPTION_KEY`, `MOTHER_ERP_URL`, `MOTHER_ERP_API_KEY` এবং `MOTHER_ERP_API_SECRET` সেট করুন।
4. প্রোডাকশন বিল্ড যাচাই: `npm run build`।
5. লোকাল স্টার্ট: `npm run dev -- -p 3000` অথবা `npm run start -- -p 3000`।

## ৩. Environment Variable রেফারেন্স (Secret ব্যতীত)

### Mother ERP (`.env`)
| Variable নাম | উদ্দেশ্য | উদাহরণ / ফরম্যাট |
|---|---|---|
| `MONGODB_URI` | Mother ERP-এর নিজস্ব MongoDB ডাটাবেস | `mongodb+srv://.../mother-company-delar` |
| `FIELD_SALES_API_KEY` | FSMS থেকে আগত রিকোয়েস্ট যাচাইয়ের Public API Key | `<strong-random-key>` |
| `FIELD_SALES_API_SECRET` | FSMS থেকে আগত রিকোয়েস্ট যাচাইয়ের Secret Key | `<strong-random-secret>` |
| `CRON_SECRET` | `/api/cron/automation` রুটের Bearer secret | `<strong-cron-secret>` |

### FSMS (`.env`)
| Variable নাম | উদ্দেশ্য | উদাহরণ / ফরম্যাট |
|---|---|---|
| `MONGODB_URI` | FSMS-এর পৃথক MongoDB ডাটাবেস | `mongodb+srv://.../field-sales` |
| `SESSION_SECRET` | সেশন কুকি ও অথেনটিকেশনের জন্য >=32 chars secret | `<strong-session-secret>` |
| `ERP_ENCRYPTION_KEY` | `ERPConfig` credentials AES-256-GCM এনক্রিপশনের key | `<64-char-hex-or-32+-chars>` |
| `MOTHER_ERP_URL` | Mother ERP সার্ভারের Base URL | `http://localhost:3001` (লোকাল) / `https://...` (প্রোডাকশন) |
| `MOTHER_ERP_API_KEY` | Mother ERP `FIELD_SALES_API_KEY`-এর সাথে ম্যাচ করা Key | `<matching-api-key>` |
| `MOTHER_ERP_API_SECRET` | Mother ERP `FIELD_SALES_API_SECRET`-এর সাথে ম্যাচ করা Secret | `<matching-api-secret>` |

## ৪. লোকাল ডেভেলপমেন্ট স্টার্টআপ নির্দেশনা
1. প্রথমে **Mother ERP** চালু করুন পোর্ট `3001`-এ:
   - `npm run dev -- -p 3001`
2. এরপর **FSMS** চালু করুন পোর্ট `3000`-এ:
   - `npm run dev -- -p 3000`
3. ব্রাউজারে `http://localhost:3000/login` ওপেন করুন এবং `/erp-operations` অথবা `/settings/erp` থেকে `Test ERP Health` যাচাই করুন।

## ৫. ইন্টিগ্রেশন আর্কিটেকচার
- **Single Source of Truth:** Mother ERP হলো Product, Variant, Customer, Stock Reservation, Order Lifecycle এবং Financial Ledger-এর একমাত্র অথরিটেটিভ সোর্স।
- **FSMS Provider Layer:** `ERPService.getProvider()` রানটাইমে কেবল `MotherERPProvider` ব্যবহার করে (`MockERPProvider` রানটাইমে নিষিদ্ধ)।
- **HTTP Client & SSRF Guard:** `MotherERPHttpClient` প্রতিটি রিকোয়েস্টে bounded timeout (`AbortController`), `x-correlation-id`, এবং `validateExternalHttpUrl()` প্রয়োগ করে।
- **Reliability:** Order submission ও Collection recording-এ `idempotencyKey` ব্যবহার করা হয় যাতে নেটওয়ার্ক টাইমআউট বা retry-তে ডুপ্লিকেট লেনদেন তৈরি না হয়।
- **Frontend State:** সব ERP API কল একক `baseApi.injectEndpoints()` (`src/redux/api/mother-erp-api.ts`) দিয়ে পরিচালিত।

## ৬. API Authentication ডকুমেন্টেশন
- Mother ERP-এর `authenticateFieldSales(req)` (`src/lib/security/field-sales-auth.ts`):
  - সার্ভার সাইডে `FIELD_SALES_API_KEY` ও `FIELD_SALES_API_SECRET` না থাকলে fail-closed (`401`) রিটার্ন করে।
  - `x-api-key` + `x-api-secret` হেডার অথবা `Authorization: Bearer <key>:<secret>` ফরম্যাট গ্রহণ করে।
  - Key-only Bearer token **সম্পূর্ণভাবে নিষিদ্ধ**।
  - `crypto.timingSafeEqual` ব্যবহার করে constant-time তুলনা করা হয়।
- **Role Restrictions:** Sales Representative-রা নিজেরা Cash Collection verify করতে পারেন না; ভেরিফিকেশনের জন্য `DEALERSHIP_ADMIN` বা `MOTHER_COMPANY_ADMIN` অনুমোদন বাধ্যতামূলক (`/api/integrations/erp/collections/[id]/verify`)।

## ৭. ডাটাবেস কনফিগারেশন ও Isolation গাইড
- Mother ERP (`mother-company-delar`) এবং FSMS (`field-sales`) সম্পূর্ণ আলাদা ডাটাবেস ব্যবহার করে।
- অটোমেটেড টেস্ট সবসময় isolated test fixture / test database-এ চালাতে হবে; কখনোই প্রোডাকশন ডাটাবেসে destructive টেস্ট বা seed চালানো যাবে না।

## ৮. টেস্টিং নির্দেশনা
- **Mother ERP:**
  - `npx tsc --noEmit`
  - `npm test`
  - `node --experimental-strip-types --import ./tests/register.mjs --test tests/field-sales-integration.test.mjs tests/phase4-step3-cron.test.mjs`
- **FSMS:**
  - `npm run typecheck`
  - `npm run lint`
  - `npx vitest run`
  - `npm run build`

## ৯. ট্রাবলশুটিং গাইড
- **`401 Invalid API credentials`:** Mother ERP `.env`-এর `FIELD_SALES_API_KEY` / `FIELD_SALES_API_SECRET` এবং FSMS `.env`-এর `MOTHER_ERP_API_KEY` / `MOTHER_ERP_API_SECRET` হুবহু মিলছে কিনা যাচাই করুন।
- **`503 Provider Unavailable / Configuration Error`:** `MOTHER_ERP_URL` সঠিকভাবে সেট আছে কিনা এবং Mother ERP সার্ভার চালু আছে কিনা দেখুন; প্রোডাকশনে `https://` URL ও `ERP_ENCRYPTION_KEY` বাধ্যতামূলক।
- **`403 CSRF_BLOCKED`:** স্টেট-চেঞ্জিং API কলে সঠিক same-origin `Origin`/`Referer` হেডার যাচ্ছে কিনা পরীক্ষা করুন (`src/proxy.ts`)।

## ১০. প্রোডাকশন ডিপ্লয়মেন্ট চেকলিস্ট
- [ ] প্রোডাকশন `SESSION_SECRET` (>=32 chars, dev default নয়) এবং `ERP_ENCRYPTION_KEY` (>=32 chars) কনফিগার করা আছে।
- [ ] `MOTHER_ERP_URL` HTTPS এনফোর্স করছে এবং private/loopback IP নয়।
- [ ] `FIELD_SALES_API_KEY` ও `FIELD_SALES_API_SECRET` শক্তিশালী র‍্যান্ডম মান দিয়ে সেট করা আছে।
- [ ] Mother ERP ও FSMS আলাদা প্রোডাকশন ডাটাবেসে সংযুক্ত।
- [ ] উভয় রিপোজিটরিতে `npm run build`, typecheck ও টেস্ট পাস করেছে।
- [ ] Next.js security advisory (`next@16.4.3` in Mother ERP) মূল্যায়ন ও পরিকল্পিত আপগ্রেডের জন্য নোট করা আছে।
