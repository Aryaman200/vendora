# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: the developer or agency (and their team) who takes Vendora as a starter, rebrands it, and deploys it for a client's business. They judge it on how quickly it becomes a credible store and how little they must rip out.

End users of each deployed instance:
- **Buyers** browse, search, get recommendations, add to cart, check out and track orders.
- **Sellers** list products, manage stock, fulfil order items and run their store page.
- **Admins** oversee the marketplace: users and roles, product moderation, orders, categories and the audit log.

## Product Purpose

A reusable multi-vendor e-commerce template with three surfaces (storefront, seller dashboard, admin panel) that is production-shaped from day one: fast, secure and easy to rebrand. Success means a client deployment reaches a trustworthy, working store with minimal custom work.

## Positioning

Against large-marketplace-style storefronts, Vendora competes on three things:
- **Smarter recommendations:** personalised discovery from a hybrid recommender, not just "bestsellers".
- **Speed and simplicity:** less clutter and faster pages than Amazon/Flipkart-style shopping.
- **Trust and security:** honest, server-verified pricing, safe payments and visible account security.

## Operating Context

- Built on Next.js 15 (App Router, Server Components, Server Actions), TypeScript, Tailwind v4, Prisma and Zod; SQLite locally, Postgres in production.
- Roles: BUYER, SELLER, ADMIN. Sellers own one store; order items are fulfilled per store.
- Current demo deployment targets India: prices in INR, Razorpay as the payment provider (placeholder until real keys are added), catalogue seeded from amazon.in best sellers. Clients may change market, currency and provider.

## Capabilities and Constraints

- Storefront: catalogue browse/search/filter, product and store pages, cart, checkout, orders, account and session management.
- Seller: overview and revenue, product CRUD, fulfilment, store settings, onboarding.
- Admin: KPIs, user roles and suspension, product moderation and featuring, orders, categories, audit log.
- Security is a product feature: server-side authorization on every action, hashed sessions, rate limiting, nonce CSP, recomputed totals.
- Must stay rebrandable: name, palette and copy should be swappable without restructuring pages.
- Undecided: final payment provider per client, image upload/storage provider, email provider.

## Brand Commitments

None binding. "Vendora" is a working name for the template; clients rebrand.

## Evidence on Hand

- Demo data only (seeded users, stores, orders). No real customers, testimonials, press or metrics: do not fabricate any. The current auth-page quote is placeholder copy.
- Product imagery is placeholder stock / scraped demo data and must be replaced per client.

## Product Principles

1. **Trust is visible.** Prices, totals, stock and payment state are always truthful and server-verified; the UI never implies safety it does not deliver.
2. **Fast and calm over busy.** Every screen earns its elements; shopping should feel quicker and quieter than the big marketplaces.
3. **Discovery is personal.** Recommendations are a first-class surface, not a sidebar afterthought.
4. **Built to be rebranded.** Product truth lives in content and tokens, so a client deployment changes identity without rewriting flows.
5. **Each role gets the shortest path.** Buyers to checkout, sellers to fulfilment, admins to the decision.
