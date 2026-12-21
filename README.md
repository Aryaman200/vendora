# Vendora — multi-vendor e-commerce template

A modern, fast and secure marketplace starter for India (INR, GST-inclusive prices, Razorpay), built with Next.js 15, Prisma and Tailwind CSS v4. It has three surfaces:

| Surface | Path | Who |
|---|---|---|
| **Storefront** | `/`, `/products`, `/products/[slug]`, `/stores/[slug]`, `/cart`, `/checkout`, `/orders`, `/wishlist`, `/account` | Everyone / buyers |
| **Seller dashboard** | `/seller` — overview & revenue chart, product CRUD, order fulfilment, store settings, onboarding | `SELLER` (and admins with a store) |
| **Admin panel** | `/admin` — marketplace KPIs, users (roles, suspend), product moderation & featuring, orders, categories, audit log | `ADMIN` |

## Highlights

- **Storefront**: search, department and sub-category filters, product galleries, verified-buyer reviews, wishlist, cart that follows you across devices, Razorpay checkout.
- **Hybrid recommender**: content + collaborative + session co-visitation, with offline evaluation (see below).
- **Account area**: profile, address book (Home/Work/Other, default address), order history, reviews, password change and per-device sign-out.
- **Seller dashboard** and **admin panel** with moderation and an audit log.
- **Security first**: hashed session tokens, nonce-based CSP, server-side authorization on every action, rate limiting, verified payment signatures (details below).
- **Content policy**: sensitive women’s intimate and swimwear listings are hidden from the storefront automatically (`src/lib/content-policy.ts`).

## Quick start

Requires Node.js 20+.

```bash
npm install
cp .env.example .env
npm run catalog:import   # downloads the demo catalogue (~17,500 products; not committed to the repo)
npm run setup            # creates the SQLite DB and seeds demo data (~1 min)
npm run dev              # http://localhost:3000
```

Demo accounts (password `Password123`): `admin@vendora.dev`, `seller@vendora.dev`, `buyer@vendora.dev`, plus nine more sellers (one store each). `npm run db:seed` restores the demo data at any time.

The demo buyer has saved addresses, past orders and a browsing history, so the home page shows personal recommendations right away.

Production build: `npm run build && npm start` (set `ALLOW_MOCK_PAYMENTS="true"` in `.env` to try checkout without Razorpay keys).

## Stack

- **Next.js 15.5 (App Router)** with React Server Components and Server Actions — almost all UI renders on the server; client JS is limited to forms and nav state (~103 kB first load, shared).
- **TypeScript (strict)**, **Tailwind CSS v4**, **Prisma 6** ORM, **Zod 4** validation.
- SQLite for zero-config local dev. For production change `provider = "postgresql"` in `prisma/schema.prisma` and set `DATABASE_URL`.

## Catalogue (demo data)

The demo store has about 18,000 products across 5 departments (Electronics, Computers & Accessories, Home & Kitchen, Beauty, Clothing & Accessories), 144 sub-categories and 10 shops:

| Source | Products | Command | File |
|---|---|---|---|
| amazon.in best-seller lists (real INR prices, ranked) | ~540 | `npm run catalog:crawl` | `prisma/data/amazon-catalog.json` |
| [Amazon Reviews 2023](https://amazon-reviews-2023.github.io) metadata, McAuley Lab (UCSD) | 17,500 | `npm run catalog:import` | `prisma/data/amazon-dataset.json` |

```bash
npx playwright install chromium   # once, for the crawler
npm run catalog:import            # streams ~3,500 products per department from Hugging Face (stops early; ~100 MB read)
npm run catalog:crawl             # optional: amazon.in best sellers, resumable
npm run db:seed                   # wipes and reseeds the database (~1 min)
```

- **Crawler**: walks the best-seller subcategory tree breadth-first with one tab and 2.5–5 s pauses, and **stops when Amazon shows a bot check**, saving a checkpoint (`prisma/data/.crawl-state.json`) so a later run resumes. It never tries to get around a check; in practice amazon.in shows one after a dozen or so pages.
- **Dataset import**: dataset prices are USD; they are converted at a fixed demo rate (₹83/$) and rounded to shelf prices ending in 9. The dataset has no M.R.P., so those products show no discount. It includes extra images (shown as a gallery), bullet points and descriptions.
- **Licence**: product names and images belong to their owners, and the dataset is for research use. This data is for local development and demos only; replace it with your client’s catalogue before launch.

## Recommendations

A hybrid recommender (`src/lib/recommender/`) powers "Recommended for you", "Frequently bought together", "Similar products", the cart suggestions and "Recently viewed". Everything is sparse (inverted index, per-item neighbour maps), so rebuilding 18k products takes about 30 seconds.

- **Content model**: TF-IDF over title words and word pairs, highlights, brand (within its department), department and sub-category, plus price-band affinity. Works for brand-new products with no history.
- **Collaborative model**: item-to-item cosine over views, wishlists, add-to-carts and purchases (weighted 1/2/3/5), with inverse-user-frequency weighting and shrinkage `n/(n+λ)`.
- **Co-visitation**: items opened one after another in the same session ("viewed next", phone → case).
- **Blend**: per pair, `score = α·(collab + β·covisit) + (1−α)·content` with `α = n/(n+κ)`, so behaviour only takes over once enough shoppers back a pair. A new store with little traffic behaves like the content model; this is deliberate.
- **Personal ranking**: session-weighted history (1-hour half-life), sub-category affinity from the whole history, a popularity prior, and sub-category diversity (MMR). The three most recently viewed items are left out because they already show under "Recently viewed".
- Events are recorded for signed-in users and anonymous visitors (first-party `vendora_vid` cookie), and merged into the account on sign-in.
- Neighbours are precomputed into `ProductSimilarity`. Rebuild with `npm run recs:build` (schedule it nightly) or the **Rebuild recommendations** button in `/admin`.

Offline evaluation (`npm run recs:eval`, add `--tune` to grid-search on a separate validation seed): leave-last-purchase-out with 1,500 simulated shoppers × 3 test seeds on the full 18,044-product catalogue (~900 held-out purchases per seed). A hit means the hidden purchase is in the shopper’s top 10 out of 18,044 products.

| Model | HR@10 | NDCG@10 |
|---|---|---|
| Popularity (best sellers) | 0.0% | 0.000 |
| Collaborative only | 2.1% | 0.011 |
| Content only | 19.4% | 0.115 |
| Previous ranking (v1 settings) | 14.5% | 0.089 |
| **Hybrid (shipped)** | **19.4%** | **0.114** |

How to read this: the new ranking is about 30% better than the previous one (NDCG 0.114 vs 0.089). Behaviour signals add little yet because ~1,500 shoppers spread over 18k products is very sparse data (most pairs are seen once); the blend correctly falls back to content rather than letting noisy pairs hurt. Results come from simulated shoppers, so treat them as relative comparisons, not a forecast. Re-run the evaluation on real events once the store has traffic.

## Payments (Razorpay)

Checkout uses the [Razorpay Orders API](https://razorpay.com/docs/payments/server-integration/nodejs/) and Checkout.js:

1. `startCheckout` validates the address, recomputes totals from the DB, atomically reserves stock, creates a `PENDING` order and a Razorpay order, and returns its id.
2. The browser opens Razorpay Checkout (UPI, cards, netbanking, wallets). Card data never touches this server.
3. `confirmPayment` verifies `HMAC_SHA256(order_id|payment_id, key_secret)` before marking the order `PAID`.
4. `/api/webhooks/razorpay` verifies `X-Razorpay-Signature` and is the source of truth if the buyer closes the tab before step 3. Capture is idempotent.
5. Closing the payment window or a failed payment cancels the order and returns the stock.

**Placeholder mode:** with no keys set, a built-in test sheet stands in for Razorpay, so you can run the full flow with no account. `npm start` refuses this unless `ALLOW_MOCK_PAYMENTS="true"` (set in the local `.env` only). To go live, add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` (see `.env.example`), then remove `ALLOW_MOCK_PAYMENTS`. `rzp_test_` keys run real test-mode payments.

## Content policy

`src/lib/content-policy.ts` decides which listings are kept off the storefront. By default it hides women’s and girls’ lingerie, innerwear, shapewear, hosiery and swimwear, plus intimate-care products. Matching products are stored with status `HIDDEN`: they never appear in browse, search, recommendations or demo orders, and admins can still see them under **Admin → Products**.

- The seed applies the policy automatically.
- `npm run catalog:moderate -- --dry` lists what the policy would hide in the live database; without `--dry` it hides those products, removes them from carts and wishlists and rebuilds recommendations.
- Edit the word lists in that file to fit your client’s catalogue.

## Data model

Users (with phone and last sign-in), sessions, saved addresses, persistent carts (signed-in carts live in the DB and follow you across devices; guest carts sit in a cookie and merge on sign-in), wishlists, verified-buyer reviews, orders with GST breakdown, payment attempts, product events and precomputed similarities. See `prisma/schema.prisma`.

## Security

| Concern | How it's handled |
|---|---|
| Passwords | bcrypt (cost 12); password policy enforced server-side |
| Sessions | Random 256-bit tokens in `httpOnly`, `SameSite=Lax`, `Secure` (`__Host-` prefixed in prod) cookies; only a SHA-256 hash is stored in the DB; server-side revocation, "sign out everywhere", sessions killed on role change / suspension |
| Authorization | Every page **and** every server action calls `requireUser / requireSeller / requireAdmin` (`src/lib/auth.ts`). Middleware only does an optimistic redirect. Seller queries are scoped by `storeId` in the `WHERE` clause (no IDOR); buyers can only read their own orders |
| Privilege escalation | Users can self-register only as BUYER or SELLER; admins can't demote/suspend themselves; sellers can't un-hide moderated products |
| User enumeration | Generic login errors + constant-time bcrypt even for unknown emails |
| Brute force | Rate limiting on login (per IP **and** per account), sign-up, cart, reviews and checkout (`src/lib/rate-limit.ts`). The client IP comes from `X-Real-IP` or the right-most `X-Forwarded-For` hop, so a spoofed header can’t reset the limit |
| CSRF | Server Actions only accept POST with Origin/Host checks; `SameSite=Lax` cookies; `form-action 'self'` |
| XSS | React escaping, per-request **nonce-based CSP** with `strict-dynamic` (`src/middleware.ts`), JSON-LD escaped |
| Clickjacking & headers | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, HSTS, `nosniff`, Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` removed |
| Input validation | Zod on every action; query params parsed with safe fallbacks; open-redirects blocked (`safeRedirectPath` also rejects control characters and backslashes) |
| Price tampering | Carts store only IDs + quantities; prices, stock and totals are always recomputed from the DB |
| Payments | Razorpay signatures verified with constant-time comparison; webhook body verified before parsing; amounts come from the server-side order, never the client |
| Overselling | Stock is decremented with an atomic conditional `updateMany` inside the checkout transaction. Checkouts left unpaid for 30 minutes are cancelled and their stock released; a payment that arrives after cancellation is recorded and flagged for refund, never silently revived |
| Fulfilment | Sellers can only update items of paid orders; unpaid or cancelled orders are locked |
| SSRF / open proxy | Image optimizer and product image URLs restricted to an allow-list of hosts |
| Data exposure | Explicit Prisma `select`s (password hashes never leave the auth layer); sellers see only shipping name/city, not buyer emails; error pages show only a digest |
| Auditability | Append-only `AuditLog` for admin and seller mutations, viewable at `/admin/audit` |

## Performance

- Server Components + streaming (`Suspense`, `loading.tsx` skeletons) for fast TTFB and minimal hydration.
- `next/image` with AVIF/WebP, responsive `sizes`, and `priority` for above-the-fold images.
- Indexed queries (`status, createdAt`, `storeId`, `categoryId`, …), pagination, `Promise.all` for parallel data fetching, `React.cache` for per-request de-duplication of the session lookup.
- Zero-dependency charts rendered on the server; no UI component library or icon package shipped to the client.

## Before going live — checklist

1. **Database**: switch to Postgres (the schema is portable). Make search case-insensitive with `mode: "insensitive"` (or add full-text search); replace the order-number `max+1` with a sequence.
2. **Payments**: add Razorpay keys and the webhook secret, and remove `ALLOW_MOCK_PAYMENTS`. Stale unpaid orders are released whenever a new checkout starts; on a quiet store also run `releaseStaleOrders()` (`src/lib/orders.ts`) from a cron job. Handle payments flagged “refund required” from the Razorpay dashboard.
3. **Rate limiting**: swap the in-memory limiter for Redis (e.g. Upstash) when running more than one instance. Make sure your proxy/CDN sets `X-Real-IP` or appends to `X-Forwarded-For`.
4. **Uploads**: replace image URLs with signed direct uploads to S3/R2, and add the bucket host to `next.config.ts`, `src/lib/constants.ts` and the CSP.
5. **Email**: order confirmations, email verification and password reset (e.g. Resend + React Email).
6. **Auth hardening** (optional): 2FA/passkeys for admins, or move to Auth.js / Clerk if you need OAuth providers.
7. **Ops**: error monitoring (Sentry), uptime checks, DB backups, `npm audit` in CI.
8. **Dependencies**: `npm audit` currently reports advisories in Prisma 6’s config tooling (`effect`, `deepmerge-ts`) and in the PostCSS copy bundled with Next 15. Both run at build time on your own files, not on user input; they clear with the Prisma 7 and Next 16 upgrades.
9. **Catalogue**: replace the demo data with your client’s own products (see Catalogue).

## Project layout

```
prisma/                schema + seed (prisma/data/ is generated by the catalog scripts)
scripts/               catalogue import/crawl, moderation, recommender build and evaluation
src/middleware.ts      CSP nonce + optimistic auth redirect
src/lib/               db, auth/sessions, cart, validators, rate-limit, audit, payments, content policy
src/lib/recommender/   content, collaborative and co-visitation models, ranking, simulation
src/app/actions/       server actions (auth, cart, checkout, seller, admin)
src/app/(shop)/        storefront pages
src/app/(auth)/        sign-in / sign-up
src/app/seller/        seller dashboard
src/app/admin/         admin panel
src/components/        UI primitives, header/footer, dashboard shell, product card
```

## Known issues

- On some product pages the **Add to cart** button can stay in its loading state after the item has been added (the cart is updated on the server; reloading the page shows it). Under investigation.

## Licence and data

The code is provided as a template for your own projects. The demo catalogue is **not** included in this repository: `npm run catalog:import` downloads product metadata from the [Amazon Reviews 2023](https://amazon-reviews-2023.github.io) dataset (McAuley Lab, UCSD), which is for research use. Product names and images belong to their owners. Use the demo data for local development only and replace it with your client’s catalogue before launch.
