# AIEL Ecommerce Setup & Testing Guide

## 1. Architecture Summary
- **Storefront UI**: Unchanged static HTML/CSS/Vanilla JS in `AIEL-Storefront-GitHub/` (`index.html`, `style.css`, `app.js`).
- **Additive Pages & Hooks**: `addons.js`, `addons.css`, `shared-shell.js`, `/product` (`product.html`), `/wishlist` (`wishlist.html`), `/account` (`account.html`), `/orders` (`orders.html`), and protected `/admin` (`admin.html`).
- **API & DB**: Single Vercel Serverless Function router (`api/index.js` -> `server/app.js`) and local Node server (`server/local.js`). Uses PostgreSQL (`pg`) when `DATABASE_URL` is set, or embedded local PostgreSQL (`@electric-sql/pglite` in `.local-db/`) when `DATABASE_URL` is omitted.

## 2. Environment Variables
| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | Prod (Vercel) | _(uses PGlite locally)_ | PostgreSQL connection string (Neon / Supabase / Vercel Postgres). |
| `DATABASE_SSL` | Optional | `true` for remote URLs | Set `false` for local Postgres without SSL. |
| `ADMIN_EMAIL` | Optional | `admin@aielstudio.in` | Initial admin email created by `seed.js`. |
| `ADMIN_PASSWORD` | Required in prod | _(random generated if omitted)_ | Initial admin password used by `seed.js` when creating the admin account. |
| `SELLER_NAME` | Optional | `AIEL Design & Printing Studio` | Seller legal name printed on GST invoices. |
| `SELLER_GSTIN` | Optional | `34AABCA1234D1Z5` | Seller 15-char GSTIN printed on GST invoices. |
| `SELLER_STATE` | Optional | `Puducherry` | Seller state used to split CGST+SGST vs IGST. |
| `SELLER_ADDRESS` | Optional | `Mission Street, White Town, Puducherry 605001, India` | Seller address on GST invoices. |
| `COURIER_PROVIDER` | Optional | `mock` | `mock`, `shiprocket`, or `delhivery`. |
| `SHIPROCKET_TOKEN` | If `shiprocket` | — | Shiprocket Bearer API token. |
| `DELHIVERY_API_TOKEN` | If `delhivery` | — | Delhivery API token. |
| `COURIER_WEBHOOK_SECRET` | Optional | — | Shared secret / HMAC key verified on `POST /api/webhooks/courier`. |
| `PORT` / `HOST` | Optional | `3000` / `127.0.0.1` | Local HTTP server listen address. |

## 3. Migrations & Local Run
```powershell
npm install
npm run migrate
npm run seed
npm start
```
Open `http://127.0.0.1:3000/`.

## 4. Automated Verification
```powershell
npm test
```
Runs `tests/e2e.test.js` in-memory against PGlite covering auth, wishlist merge, coupons, pincodes/shipping, intra-state CGST+SGST vs inter-state IGST, atomic stock / oversell protection, gap-free FY GST PDF invoices & credit notes, courier webhooks, delivery-gated reviews, refunds + restock, customer JSON/CSV exports, and protected `/admin` CRUD/reports.

## 5. Manual Feature Testing Checklist
1. **Storefront visual integrity**: Visit `/` and confirm existing hero, package cards, customizer, FAQs, and WhatsApp quote flow look and behave identically.
2. **Wishlist (`/wishlist`)**: Toggle hearts on product cards as a guest, then sign up/log in at `/account` to merge into your account wishlist.
3. **Product details & Pincode (`/product?id=1`)**: Select fit/color/size to inspect variant stock, check PIN `605001` (COD yes), `700001` (COD no), `799999` (unserviceable), and add Related / Frequently Bought Together items.
4. **Coupons & Checkout (`Your bag`)**: Apply `PONDY10`, `FLAT100` (min ₹899), or `FREESHIP`, choose shipping method, and click **Place Order & Generate GST Invoice** (or keep using **Request quote on WhatsApp**).
5. **Order History & GST Invoice (`/orders`)**: Download the generated `INV/2026-27/...` PDF, test **Reorder**, or request a return/review once delivered.
6. **Admin Back Office (`/admin`)**: Sign in with your configured `ADMIN_EMAIL` / `ADMIN_PASSWORD` to update order statuses, generate AWB shipments, restock variants, approve refunds (auto-generating `CN/...` credit notes), moderate reviews, edit products/coupons/seller GSTIN, and export CSV reports.
7. **Data Export (`/account`)**: Download personal account data as JSON or CSV.
