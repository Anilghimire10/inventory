# MVP Launch Checklist

Status of the Inventory Management SaaS toward a sellable launch.
`web` = shop app (:5173), `admin` = super-admin (:5174), `api` = NestJS backend.

Legend: ✅ done · 🚧 partial · ⬜ not started

---

## ✅ Already built (the product core)

- **Inventory** — products (images, expiry, multi-category), categories, stock per store, reorder levels, stock-movement history.
- **Procurement** — suppliers, purchases (receive stock, batches), buy-on-credit.
- **Batch & expiry tracking**, low-stock + expiring alerts (notification bell).
- **POS & sales** — selling, returns/refunds, multiple payment methods, hold/credit.
- **Customers & credit** — receivables, supplier payables, credit/invoices page, record payments.
- **Reports & analytics** — sales/profit analytics, dashboard widgets (owner/manager only).
- **Taxes** — admin-defined VAT/tax rates applied to products.
- **Bulk product import/export** (CSV).
- **Email** — verification, password reset, low-stock digest, customer receipt (needs token).
- **Roles** — OWNER / MANAGER / CASHIER / STOCK_KEEPER via JWT.
- **Audit / activity log** — tracks user actions.
- **Super-admin panel** — businesses, drill-downs (staff/customers/sales/activity), global activity, suspend, **subscription activate/expire**.
- **Subscription gating** — `isSubscribed` + `subscribedTo`; access blocked when inactive.

---

## 🔴 Must-have before launch (blockers)

### Monetization
- ⬜ **Fonepay payment integration** — self-serve pay → set `isSubscribed`/`subscribedTo`. (Fields + gating already exist; only the payment flow + webhook remain.)
- ⬜ **Trial + renewal flow** — new signup gets an N-day trial; in-app "renew/subscribe" screen when expired (instead of a hard lockout message).
- ⬜ **Pricing page** on the marketing/login side.

### Shop-floor usability (a real shop won't adopt without these)
- ✅ **Receipt printing** — 80mm thermal receipt + A4 invoice (browser print) with VAT breakdown; Receipt/Invoice buttons on Sales, "Last receipt" on POS.
- ✅ **Barcode scanning at POS** — scan/Enter looks up by barcode and adds to cart.
- ✅ **Tax on receipts/invoices + VAT report** — per-rate VAT breakdown on printed docs; Tax/VAT report (collected, taxable, by-rate, CSV) on Analytics. _Still verify rates match local rules for your market._

### Operational / config
- ⬜ **Configure `ZEPTOMAIL_TOKEN` + `ZEPTOMAIL_FROM`** in prod env (verification, digests, receipts all need it).
- ⬜ **Production secrets** — strong `JWT_SECRET`, real `DATABASE_URL`, `CORS_ORIGIN` set.

### Trust & legal (required to take money)
- ⬜ **Terms of Service + Privacy Policy** pages.
- ⬜ **Automated database backups** (Neon PITR / scheduled dumps).
- ⬜ **HTTPS + production hosting** for api/web/admin.
- ⬜ **Error monitoring** (e.g. Sentry) + basic uptime check.

---

## 🟡 Strongly recommended for a smooth launch

- ⬜ **Onboarding wizard** — first-run setup (business details, first store, sample data) so a non-technical owner is productive in ~10 min.
- ⬜ **Customer-facing receipt polish** — SMS receipt option (currently email only).
- ✅ **Owner data export** — Settings → "Export all data" downloads a full JSON snapshot (`GET /business/export`, owner-only).
- ⬜ **Plan/usage limits enforcement** (optional) — cap users/products per tier if you tier pricing.
- ✅ **Rate-limit / abuse hardening** — throttling is env-configurable (`THROTTLE_TTL`/`THROTTLE_LIMIT`), body size capped (`BODY_LIMIT`, default 8mb), and email-receipt is throttled to curb mail abuse. _Still set tighter prod values in `.env`._
- ⬜ **Empty states + help text** pass across screens.

---

## 🟢 Post-launch (v1.1+)

- ⬜ **Offline-tolerant POS** (PWA + local cache + sync) — big for flaky internet.
- ⬜ **Mobile app / PWA** for stock-taking and dashboards.
- ⬜ **Weight/scale items** (grocery), promotions/discounts engine.
- ⬜ **Multi-currency / multi-language** if expanding regions.
- ⬜ **Accounting integration / export** (e.g. to local accounting tools).
- ⬜ **Automated tests** (unit + e2e) and CI.
- ⬜ **Restaurant module** (tables/KOT/recipes) — only if you target that vertical.

---

## Suggested launch order

1. **Fonepay + trial/renew** → you can charge.
2. **Receipt printing + barcode scan** → shops can actually run their day.
3. **Email token + secrets + HTTPS + backups + ToS/Privacy** → safe to take real customers.
4. **Onboarding wizard** → users activate instead of churning.

> Pick ONE primary vertical (pharmacy / grocery / retail) to polish first rather than being generic for all.
