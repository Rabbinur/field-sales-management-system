# Mother Company ERP ও Field Sales Management System (FSMS) — সম্পূর্ণ বাংলা ইউজার ম্যানুয়াল

> **নিরাপত্তা ও ডকুমেন্টেশন নোট:** এই ম্যানুয়ালটি সরাসরি অ্যাপ্লিকেশনের সোর্স কোড ও যাচাইকৃত UI মেনু অনুযায়ী তৈরি। এখানে কোনো বাস্তব পাসওয়ার্ড, API key, secret বা ব্যক্তিগত গ্রাহক তথ্য উল্লেখ করা হয়নি। যেসব লাইভ ডাটাবেস-মিউটেশন ওয়ার্কফ্লো লোকাল MongoDB সার্ভার না থাকায় সরাসরি ব্রাউজারে চালানো যায়নি, সেগুলো স্পষ্টভাবে **[অটোমেটেড ফিক্সচারে যাচাইকৃত / লাইভ DB মিউটেশন ব্লকড]** হিসেবে চিহ্নিত করা হয়েছে।

---

## ১. পরিচিতি (Introduction)
**Mother Company ERP** (পোর্ট `3001`) হলো কেন্দ্রীয় ব্যবসা, ইনভেন্টরি, ক্রয়, বিক্রয়, রিটার্ন ও ডাবল-এন্ট্রি অ্যাকাউন্টিং সিস্টেম। **Field Sales Management System — FSMS / FieldSales Pro** (পোর্ট `3000`) হলো মাঠপর্যায়ের সেলস রিপ্রেজেন্টেটিভ (SR), ডিলারশিপ অ্যাডমিন এবং মাদার কোম্পানি অ্যাডমিনদের অপারেশনাল ইন্টারফেস—যা অফলাইনেও (RxDB PWA) কাজ করে এবং সরাসরি Mother ERP-এর সাথে সিঙ্ক হয়।

## ২. সিস্টেম আর্কিটেকচার ও ERP–FSMS সম্পর্ক
- **Single Source of Truth:** Product, Product Variant, Stock Reservation, Customer, Order Lifecycle এবং Financial Ledger-এর একমাত্র মূল উৎস হলো **Mother Company ERP**।
- **FSMS Provider:** FSMS রানটাইমে `MotherERPProvider` ব্যবহার করে `http://localhost:3001/api/v1/integrations/field-sales/*` এন্ডপয়েন্টের মাধ্যমে যোগাযোগ করে।
- **ডাটাবেস বিচ্ছিন্নতা (Isolation):** Mother ERP (`mother-company-delar`) এবং FSMS (`field-sales`) সম্পূর্ণ আলাদা MongoDB ডাটাবেস ব্যবহার করে।

## ৩. লগইন ও লগআউট (Login / Logout)
### Mother ERP (`http://localhost:3001/login`)
1. ব্রাউজারে `http://localhost:3001/login` খুলুন।
2. আপনার নির্ধারিত ইমেইল ও পাসওয়ার্ড দিয়ে **Sign In** করুন।
3. কাজ শেষে সাইডবারের নিচে **Logout** বাটনে ক্লিক করে সেশন নিরাপদে বাতিল করুন।

![Mother ERP Login Screen](./manual-screenshots/mother-erp-login.png)

### FSMS (`http://localhost:3000/login`)
1. ব্রাউজারে `http://localhost:3000/login` খুলুন।
2. ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।
3. সেশন `HttpOnly` নিরাপদ কুকিতে সংরক্ষিত থাকে এবং `/api/auth/logout` এর মাধ্যমে লগআউট হয়।

![FSMS Login Screen](./manual-screenshots/fsms-login.png)

## ৪. ড্যাশবোর্ড পরিচিতি (Dashboard)
- **Mother ERP (`/dashboard`):** সাইডবার থেকে **Dashboard** মেনুতে গেলে বিক্রয়, ইনভেন্টরি এবং ফিন্যান্সিয়াল KPI ও চার্ট দেখা যায়।
- **FSMS (`Overview` — `/dashboard`):** অর্ডার সারসংক্ষেপ, পেন্ডিং রিকনসিলিয়েশন, এবং টার্গেট অ্যাচিভমেন্ট দেখা যায়।

## ৫. ইউজার, রোল ও পারমিশন ম্যানেজমেন্ট
- **Mother ERP (`Staff & User Roles` — `/users`, `Dealership Staff` — `/dealership-memberships`):**
  - রোল অনুযায়ী এক্সেস: `admin`, `manager`, `accountant`, `warehouse_staff`, `salesman`/`sales_staff`, `deliveryman`/`delivery_staff`।
  - **সতর্কতা:** ডেলিভারি স্টাফ বা সেলস স্টাফ কখনোই গ্রাহকের গোপন ক্রয়মূল্য (Purchase Price) বা সম্পূর্ণ GL অ্যাকাউন্টিং জার্নাল দেখতে পান না।
- **FSMS রোলসমূহ:** `SOFTWARE_SUPER_ADMIN`, `MOTHER_COMPANY_ADMIN`, `DEALERSHIP_ADMIN`, এবং `SALES_REPRESENTATIVE`।

## ৬. প্রোডাক্ট ও ক্যাটাগরি ম্যানেজমেন্ট
- **Mother ERP (`Products & Variants` — `/products`, `Categories & Brands` — `/categories`, `Pricing Management` — `/pricing`):**
  - এখানে মূল প্রোডাক্ট, ভ্যারিয়েন্ট (`sku`, `customerPrice`, `retailPrice`), ক্যাটাগরি ও ব্র্যান্ড তৈরি/সম্পাদনা করা হয়।
- **FSMS (`Products` — `/products`):** Mother ERP থেকে ক্যাটালগ সিঙ্ক করে সক্রিয় পণ্যের তালিকা ও দাম দেখা যায়।

## ৭. ওয়্যারহাউস ম্যানেজমেন্ট (`Warehouses` — `/warehouses`)
- Mother ERP-তে কেন্দ্রীয় (`isCentral: true`) এবং ডিলারশিপ ওয়্যারহাউস কনফিগার করা হয়। ফিল্ড সেলস অর্ডারের স্টক রিজার্ভেশন কেন্দ্রীয় ওয়্যারহাউস থেকে হয়।

## ৮. ইনভেন্টরি ও স্টক অপারেশন (`Central Inventory` — `/inventory`)
- **Available Stock সূত্র:** `Available = OnHand - Reserved`।
- সমর্থিত অপারেশন: Stock-In (GRN মাধ্যমে), Stock Adjustment (`/api/v1/inventory/adjust`), Stock Transfer (`/api/v1/inventory/transfers`), এবং Damage/Count।
- **সতর্কতা:** অনুমোদিত স্টকের চেয়ে বেশি পরিমাণ অর্ডার বা ডেলিভারি করলে সিস্টেম স্টক নেতিবাচক হওয়া আটকে দেয়। *(লাইভ ব্রাউজার DB মিউটেশন: লোকাল DB না থাকায় ব্লকড; ফিক্সচার টেস্টে যাচাইকৃত)*

## ৯. কাস্টমার ম্যানেজমেন্ট (`Customers / Retailers` — `/customers` ও FSMS `/erp-operations`)
- **নতুন কাস্টমার তৈরি / লিংক:** FSMS-এর **Mother ERP Live Operations** (`/erp-operations`) → **Customers** ট্যাবে `Contact Name`, `Shop / Business Name`, `Phone Number`, `Address` পূরণ করে **Save Customer** ক্লিক করুন। ফোন নম্বর অনুযায়ী ডুপ্লিকেট চেক হয়ে Mother ERP-তে সেভ বা ডিলারশিপের সাথে লিংক হবে।
- **কাস্টমার এডিট:** `PATCH /api/integrations/erp/customers/[id]` এর মাধ্যমে অনুমোদিত ইউজার নাম, দোকান ও ঠিকানা আপডেট করতে পারেন (ডুপ্লিকেট ফোন নম্বর ব্লক হয়)।

## ১০. সেলস ও অর্ডার ম্যানেজমেন্ট (`Sales Orders` — `/orders` ও FSMS `/orders`, `/erp-operations`)
- নতুন অর্ডার তৈরিতে:
  1. Mother ERP-র বৈধ কাস্টমার নির্বাচন করুন।
  2. সক্রিয় Product Variant (`sku` বা `variantId`) ও পরিমাণ দিন।
  3. সিস্টেম সার্ভার থেকে authoritative মূল্য (`customerPrice`) যাচাই করে `idempotencyKey` সহ Mother ERP-তে পাঠায় (`/api/v1/integrations/field-sales/orders/reserve`) এবং অ্যাটমিকভাবে স্টক রিজার্ভ করে।

## ১১. অর্ডার এডিট ও বাতিলকরণ (Order Edit & Cancellation)
- **এডিট (`PATCH /api/integrations/erp/orders/[id]`):** কেবল `draft`, `pending`, বা `confirmed` অবস্থার অর্ডার এডিট করা যায়। এডিট করলে পুরনো স্টক রিজার্ভেশন ছেড়ে দিয়ে নতুন পরিমাণ অনুযায়ী পুনরায় রিজার্ভ হয়। `dispatched`, `delivered`, বা `cancelled` অর্ডার এডিট করা যায় না।
- **বাতিলকরণ (`Cancel Order` বাটন):** বাতিলের কারণ (`reason`) দেওয়া বাধ্যতামূলক। বাতিল করলে রিজার্ভ করা স্টক নিরাপদে মুক্ত হয়; কোনো কনফার্মড অর্ডার হার্ড-ডিলিট হয় না।

## ১২. পেমেন্ট ও কালেকশন রেকর্ডিং (`Payments & Receipts` — `/payments` ও FSMS `/erp-operations` → **Collections**)
- বর্তমানে ফিল্ড কালেকশনে **Cash (`paymentMethod: "cash"`)** সমর্থিত।
- `Customer ID` বা `Order ID`, `Amount (BDT)` ও `Notes` দিয়ে **Submit Cash Collection** ক্লিক করলে `idempotencyKey` সহ Mother ERP-তে `pending_verification` অবস্থায় রেকর্ড হয়।

## ১৩. পেমেন্ট ভেরিফিকেশন ও রিভার্সাল
- **গুরুত্বপূর্ণ নিয়ম:** কোনো `SALES_REPRESENTATIVE` বা কালেক্টর নিজের কালেকশন নিজে ভেরিফাই করতে পারেন না।
- `DEALERSHIP_ADMIN` বা `MOTHER_COMPANY_ADMIN` / `accountant` / `manager` কেবল **Verify** বাটনের মাধ্যমে কালেকশন অনুমোদন করতে পারেন (`/api/integrations/erp/collections/[id]/verify`), যার পর ডাবল-এন্ট্রি লেজারে সেটেলমেন্ট হয়।
- **অপরিবর্তনীয়তা:** আর্থিক রেকর্ড বা পেমেন্ট কখনো হার্ড-ডিলিট করা হয় না; ভুল সংশোধনের জন্য কেবল অনুমোদিত অ্যাকাউন্টিং রিভার্সাল ওয়ার্কফ্লো (`/api/v1/accounting/journals/[id]/reverse`) ব্যবহার করতে হয়।

## ১৪. কাস্টমার বকেয়া ও লেজার (Customer Due & Ledger)
- `GET /api/integrations/erp/customers/[id]?dealershipId=...` থেকে ডিলারশিপ-ভিত্তিক বকেয়া, ক্রেডিট লিমিট, ইনভয়েস হিস্ট্রি এবং পেন্ডিং কালেকশন দেখা যায়। ক্রয়মূল্য বা অন্য ডিলারশিপের তথ্য এখানে প্রদর্শিত হয় না।

## ১৫. সেলস রিটার্ন ও রিফান্ড (`Returns Management` — `/returns`)
- **ওয়ার্কফ্লো:** Return Create → Inspect (`/inspect`) → Approve (`/approve`) → Refund (`/refund`)।
- অনুমোদিত রিটার্নে স্টক পুনরায় ইনভেন্টরিতে যুক্ত হয় এবং অ্যাকাউন্টিং সমন্বয় হয়। *(লাইভ ব্রাউজার DB মিউটেশন: ব্লকড; ফিক্সচার টেস্ট `phase3-returns-claims.test.mjs`-এ যাচাইকৃত)*

## ১৬. অ্যাকাউন্টিং (`Financial Accounts` — `/accounts`, `/accounting`)
- Mother ERP-তে স্বয়ংক্রিয় ও ম্যানুয়াল ডাবল-এন্ট্রি জার্নাল (Debits == Credits), Accounting Period Close/Reopen, Trial Balance, Profit & Loss, Balance Sheet এবং AR/AP Aging রিপোর্ট রয়েছে।

## ১৭. ফিল্ড সেলস ইন্টিগ্রেশন ও অফলাইন মোড (`External Integrations`, FSMS `/erp-operations`, `/offline`)
- FSMS ↔ Mother ERP অথেনটিকেশনের জন্য উভয় সার্ভারে ম্যাচিং `FIELD_SALES_API_KEY` ও `FIELD_SALES_API_SECRET` কনফিগার থাকতে হয় (`x-api-key` + `x-api-secret` বা `Bearer key:secret`; key-only Bearer নিষিদ্ধ)।
- নেটওয়ার্ক বিচ্ছিন্ন হলে FSMS ব্যবহারকারী `/offline` PWA পেজ ও RxDB কিউ দেখতে পান।

![FSMS Offline Fallback Screen](./manual-screenshots/fsms-offline.png)

## ১৮. রিপোর্ট ও অ্যানালিটিক্স (`Business Reports` — `/reports`, `/analytics`)
- তারিখ ও ডিলারশিপ ফিল্টারসহ Sales Trends, Inventory, Operational Analytics, এবং Salesman Performance রিপোর্ট দেখা যায়।

## ১৯. অটোমেশন ও শিডিউলড টাস্ক (`/automation`, `/api/cron/automation`)
- রুল-ভিত্তিক অটোমেশন ডিটেক্টর এবং Vercel/HTTP Cron এন্ডপয়েন্ট `CRON_SECRET` Bearer টোকেন (timing-safe comparison) দিয়ে সুরক্ষিত।

## ২০. সাধারণ ত্রুটি ও ট্রাবলশুটিং
- **`401 Invalid API credentials`:** Mother ERP এবং FSMS `.env`-এর API Key ও Secret ঠিক আছে কিনা যাচাই করুন।
- **`403 Cross-site request blocked (CSRF_BLOCKED)`:** ব্রাউজার থেকে সরাসরি একই origin (`http://localhost:3000`) দিয়ে রিকোয়েস্ট পাঠান।
- **`503 Mother ERP baseUrl/credentials not configured`:** `MOTHER_ERP_URL` ও API credentials সেট করুন।

## ২১. ব্যাকআপ ও অপারেশনাল নিরাপত্তা
- `.env` ও `.env.*` ফাইল কখনো Git-এ কমিট করবেন না (`.gitignore` যাচাই করুন)।
- প্রোডাকশনে `NODE_ENV=production` সহ শক্তিশালী `SESSION_SECRET`, `ERP_ENCRYPTION_KEY`, এবং HTTPS `MOTHER_ERP_URL` ব্যবহার করুন।
- কোনো সন্দেহজনক ফরেনসিক Git ব্রাঞ্চ বা ডাটাবেস রেকর্ড অনুমোদন ছাড়া ডিলিট করবেন না।

## ২২. সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)
1. **প্রশ্ন:** ফিল্ড সেলস অ্যাপ থেকে কি অফলাইনে অর্ডার করা যায়?  
   **উত্তর:** হ্যাঁ, FSMS RxDB PWA অফলাইন কিউ ব্যবহার করে; ইন্টারনেট ফিরে এলে সার্ভারের সাথে সিঙ্ক ও প্রাইস/স্টক পুনঃযাচাই হয়।
2. **প্রশ্ন:** সেলসম্যান কি নিজের তোলা ক্যাশ কালেকশন নিজে ভেরিফাই করতে পারবেন?  
   **উত্তর:** না, নিরাপত্তার স্বার্থে সিস্টেম ও API উভয় স্তরেই এটি কঠোরভাবে ব্লক করা আছে।


---

## অধ্যায় ৮: অফলাইন PWA ও অফলাইন ক্যাশ কালেকশন নির্দেশিকা (SR মোবাইল)

Field Sales Management System (FSMS) এর `/sr/*` মোবাইল ওয়ার্কস্পেস একটি সম্পূর্ণ অফলাইন-সক্ষম PWA (Progressive Web App), যা ইন্টারনেট সংযোগ ছাড়াই অর্ডার এবং **ক্যাশ কালেকশন** রেকর্ড করার সুবিধা দেয়।

### ১. FSMS PWA ইনস্টলেশন (মোবাইল ও ডেস্কটপ)
1. মোবাইল ব্রাউজার (Android Chrome বা iOS Safari) দিয়ে FSMS লগইন পেজে যান এবং SR অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
2. Chrome মেনু থেকে **Add to Home screen** / **Install app** নির্বাচন করুন (অথবা iOS Safari-তে Share → **Add to Home Screen**)।
3. হোম স্ক্রিনে **FieldSales SR** আইকন যুক্ত হবে এবং অ্যাপটি ফুল-স্ক্রিন স্ট্যান্ডঅ্যালোন মোডে (`/sr/home`) খুলবে।

### ২. প্রথমবার সেটআপ ও প্রাথমিক ডেটা সিঙ্ক
- প্রথমবার ইনস্টল ও লগইন করার সময় ইন্টারনেট সংযোগ থাকা আবশ্যক।
- লগইন সফল হলে অ্যাপটি স্বয়ংক্রিয়ভাবে `/api/sync/bootstrap` থেকে আপনার নির্ধারিত রুট, বিট, আউটলেট/কাস্টমার তালিকা, প্রোডাক্ট ক্যাটালগ, টার্গেট এবং সার্ভিস ওয়ার্কার ক্যাশ (`/sr/home`, `/sr/orders`, `/sr/collections`, `/sr/outlets`, `/sr/visits`, `/sr/sync`) আপনার ডিভাইসের IndexedDB (RxDB) ও CacheStorage-এ সংরক্ষণ করে।

### ৩. অফলাইন লগইন ও সেশন মেয়াদ নীতি
- অনলাইনে সফলভাবে লগইন করার পর একটি নিরাপদ, ইউজার ও অর্গানাইজেশন-স্কোপড অফলাইন সেশন ডিভাইসে সংরক্ষিত হয় (৭ দিন মেয়াদ; কোনো পাসওয়ার্ড বা অ্যাক্সেস টোকেন ক্লায়েন্টে সংরক্ষণ করা হয় না)।
- ইন্টারনেট না থাকলেও মেয়াদ থাকা অবস্থায় অ্যাপ খুললে আপনি আপনার নিজস্ব `/sr/*` ডেটা দেখতে ও কাজ করতে পারবেন।
- সেশনের মেয়াদ শেষ হলে বা লগআউট করলে অ্যাপটি **Online Authentication Required** বার্তা দেখাবে—নিরাপত্তার স্বার্থে তখন অনলাইনে পুনরায় লগইন করতে হবে। এক SR-এর ক্যাশড ডেটা অন্য কোনো SR দেখতে পারবেন না।

### ৪. ইন্টারনেট ছাড়া FSMS চালু করা
- প্রাথমিক সিঙ্ক সম্পন্ন হওয়ার পর ফোনের ডেটা/ওয়াইফাই বন্ধ করেও হোম স্ক্রিনের **FieldSales SR** আইকন থেকে সরাসরি অ্যাপটি খোলা যায়।
- `/sr/home`, `/sr/orders`, `/sr/collections`, `/sr/outlets`, `/sr/visits` এবং `/sr/sync` পেজগুলো অফলাইনেই রিলোড ও নেভিগেট করা যায়।

### ৫. অফলাইন কাস্টমার ও প্রোডাক্ট অ্যাক্সেস
- **Outlets** ট্যাবে (`/sr/outlets`) ক্যাশড আউটলেটগুলোর নাম, কোড, মালিকের নাম ও ফোন নম্বর দিয়ে সার্চ করা যায়।
- **Orders** ও **Collect** ট্যাবে যথাক্রমে ক্যাশড প্রোডাক্ট ক্যাটালগ (দাম ও স্টক স্ন্যাপশটসহ) এবং ক্যাশড কাস্টমার তালিকা অফলাইনেই পাওয়া যায়।

### ৬. অফলাইন অর্ডার তৈরি (Regular, Pre-Order ও Custom Order)
1. নিচের নেভিগেশন বার থেকে **Orders** (`/sr/orders`) ট্যাবে যান।
2. **Regular**, **Pre-Order**, অথবা **Custom** ট্যাব নির্বাচন করুন।
3. ক্যাশড আউটলেট সিলেক্ট করুন, প্রোডাক্টের পরিমাণ দিন (অথবা Custom Order-এর বিবরণ লিখুন) এবং সাবমিট করুন।
4. অর্ডারটি তাৎক্ষণিক RxDB-তে **QUEUED** হিসেবে সেভ হবে এবং অনলাইন হওয়ার সাথে সাথে সার্ভারে সিঙ্ক হবে।

### ৭. অফলাইন ক্যাশ কালেকশন রেকর্ড করা
1. নিচের নেভিগেশন বার থেকে **Collect** (`/sr/collections`) ট্যাবে যান (অথবা SR Home থেকে **Cash Collection** কার্ডে ট্যাপ করুন)।
2. সার্চ বক্সে নাম, কোড বা ফোন লিখে ক্যাশড কাস্টমার/আউটলেট সিলেক্ট করুন।
3. **Amount (BDT)** ঘরে ধনাত্মক (positive) টাকার পরিমাণ লিখুন। পেমেন্ট মেথড **Physical Cash** হিসেবে নির্ধারিত থাকবে।
4. প্রয়োজন হলে **Ref / Voucher #**, **Order ID**, **ERP Customer ID** এবং **Notes** লিখুন।
5. **Record Cash Collection** বাটনে ট্যাপ করুন।

![SR Mobile Offline Cash Collection](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/fsms-sr-mobile-collections-offline.png)

### ৮. লোকাল রিসিপ্ট ও `PENDING SYNC` অবস্থা
- অফলাইনে কালেকশন সেভ করার সাথে সাথে স্ক্রিনে একটি **Collection Receipt** কার্ড প্রদর্শিত হবে এবং একটি অস্থায়ী লোকাল রিসিপ্ট নম্বর (`LOC-COL-YYYYMMDD-XXXXXX`) তৈরি হবে।
- সিঙ্ক হওয়ার আগে রিসিপ্টের স্ট্যাটাস স্পষ্টভাবে **`PENDING SYNC`** হিসেবে দেখানো হবে—এটি কখনোই ERP-Verified বা চূড়ান্ত রিকনসাইলড হিসেবে দেখানো হয় না।
- রিসিপ্ট কার্ড থেকে **Share / Copy** বা **Print** বাটনের মাধ্যমে রিসিপ্ট সংরক্ষণ বা শেয়ার করা যায়।

### ৯. ইন্টারনেট ফিরে এলে স্বয়ংক্রিয় সিঙ্ক (Reconnection & Auto-Sync)
- ফোনে ইন্টারনেট ফিরে আসার সাথে সাথে **OfflineProvider** অনলাইন স্ট্যাটাস শনাক্ত করে এবং স্বয়ংক্রিয়ভাবে সিঙ্ক ইঞ্জিন চালু করে (অথবা **Sync** ট্যাবে গিয়ে **Sync Now** চাপা যায়)।
- সিঙ্ক সফল হলে:
  - সার্ভারে ক্যাশ কালেকশন রেকর্ড তৈরি হয় (`PENDING_VERIFICATION` অবস্থায়)।
  - লোকাল স্ট্যাটাস **`SUBMITTED • PENDING VERIFICATION`**-এ পরিবর্তিত হয় এবং অফিসিয়াল রিসিপ্ট নম্বর (`COL-...`) প্রদর্শিত হয়।
  - Mother ERP-তে অ্যাকাউন্ট্যান্ট/ম্যানেজার ভেরিফাই না করা পর্যন্ত কাস্টমারের চূড়ান্ত ERP বকেয়া (due) স্বয়ংক্রিয়ভাবে কমানো হয় না।

![SR Mobile Synced Cash Collection](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/fsms-sr-mobile-collections-synced.png)

### ১০. ব্যর্থ কালেকশন সিঙ্ক ও নিরাপদ পুনঃজমা (Failed Sync & Resubmission)
- কোনো কালেকশন সার্ভার বা ERP ভ্যালিডেশনে প্রত্যাখ্যাত হলে স্ট্যাটাস **`REJECTED`** হবে এবং ঠিক কী কারণে প্রত্যাখ্যাত হয়েছে তা লাল ব্যানারে দেখানো হবে।
- **Collection History** তালিকা থেকে **Fix & Resubmit** বাটনে ট্যাপ করে পরিমাণ বা রেফারেন্স সংশোধন করে নতুন করে সাবমিট করা যায়—এতে কোনো ডুপ্লিকেট এন্ট্রি তৈরি হয় না।
- নেটওয়ার্ক সাময়িকভাবে বিচ্ছিন্ন থাকলে বা ৫xx ত্রুটি হলে সিঙ্ক ইঞ্জিন এক্সপোনেনশিয়াল ব্যাকঅফসহ পুনরায় চেষ্টা করে (`PENDING SYNC` হিসেবেই নিরাপদ থাকে)।

### ১১. ডুপ্লিকেট সুরক্ষা ও আইডেমপোটেন্সি (Duplicate Protection)
- **ডাবল-ট্যাপ সুরক্ষা:** একই কাস্টমার ও একই পরিমাণের কালেকশন ১০ সেকেন্ডের মধ্যে দুবার সাবমিট করতে গেলে অ্যাপ তা আটকে দেয় (`Duplicate collection prevented`)।
- **সার্ভার আইডেমপোটেন্সি:** প্রতিটি কালেকশনের সাথে একটি ইউনিক ক্লায়েন্ট UUID ও `idempotencyKey` পাঠানো হয়, ফলে নেটওয়ার্ক টাইমআউট বা পুনঃচেষ্টায় কখনোই সার্ভারে একাধিক পেমেন্ট তৈরি হয় না।

### ১২. অফলাইন সমস্যার সমাধান (Troubleshooting)
- **অ্যাপ অফলাইনে খুলছে না:** নিশ্চিত করুন প্রথমবার লগইনের পর অন্তত একবার ইন্টারনেট থাকা অবস্থায় `/sr/home` লোড হয়েছিল এবং ব্রাউজারের সাইট ডেটা/ক্যাশ মুছে ফেলা হয়নি।
- **সেশন এক্সপায়ার্ড বার্তা দেখাচ্ছে:** আপনার অফলাইন সেশনের মেয়াদ শেষ হয়েছে; ইন্টারনেট চালু করে পুনরায় `/login` থেকে সাইন-ইন করুন।
- **সিঙ্ক আটকে আছে:** **Sync** ট্যাবে (`/sr/sync`) গিয়ে পেন্ডিং আইটেম বা কনফ্লিক্ট দেখুন এবং **Sync Now** অথবা **Retry** বাটনে চাপুন। কখনোই পেন্ডিং সিঙ্ক থাকা অবস্থায় লগআউট করবেন না, কারণ লগআউট করলে স্থানীয় ক্যাশ মুছে যায়।

> **গুরুত্বপূর্ণ আর্থিক সতর্কতা:** **`PENDING SYNC`** অথবা **`SUBMITTED • PENDING VERIFICATION`** রিসিপ্ট কখনোই চূড়ান্ত ERP ভেরিফিকেশন বা লেজার সেটেলমেন্টের প্রমাণ নয়। কেবল Mother ERP অ্যাকাউন্ট্যান্ট/ম্যানেজার যাচাই করার পর **`VERIFIED`** স্ট্যাটাস দেখালে তবেই কালেকশনটি চূড়ান্তভাবে নিষ্পত্তি হয়েছে বলে গণ্য হবে।

### যাচাইকৃত লাইভ HTTPS স্টেজিং স্ক্রিনশটসমূহ
- অফলাইন ক্যাশ কালেকশন ও রিসিপ্ট (`PENDING SYNC`): [p11-offline-collection.png](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/p11-offline-collection.png)
- সিঙ্ককৃত ক্যাশ কালেকশন (`SUBMITTED • PENDING VERIFICATION`): [p11-synced-collection.png](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/p11-synced-collection.png)
- অফলাইন অর্ডার তৈরি: [p11-offline-order.png](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/p11-offline-order.png)
- সিঙ্ককৃত অর্ডারসমূহ: [p11-synced-order.png](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/p11-synced-order.png)
- প্রত্যাখ্যাত (`REJECTED`) কালেকশন ও `Fix & Resubmit` অবস্থা: [p11-rejected-state.png](file:///d:/own/Delear%20Project/field-sales-management-system/docs/manual-screenshots/p11-rejected-state.png)
