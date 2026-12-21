import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, cache } from "react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { discountPct, formatPrice, parseJsonArray } from "@/lib/utils";
import { getBoughtTogether, getSimilarProducts } from "@/lib/recommendations";
import { AddToCart } from "@/components/add-to-cart";
import { WishlistButton } from "@/components/wishlist-button";
import { ProductGallery } from "@/components/product-gallery";
import { ViewTracker } from "@/components/view-tracker";
import { ReviewsSection } from "@/components/reviews-section";
import { ProductRail } from "@/components/product-card";
import { SectionHeader, Skeleton, Stars } from "@/components/ui";
import { ChevronRightIcon, LockIcon, RefreshIcon, TruckIcon } from "@/components/icons";
import { CURRENCY } from "@/lib/constants";

const getProduct = cache((slug: string) =>
  db.product.findFirst({
    where: { slug, status: "ACTIVE" },
    include: { store: { select: { name: true, slug: true } }, category: { select: { name: true, slug: true } } },
  }),
);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return {};
  return { title: product.title, description: product.description.slice(0, 155), openGraph: { images: [product.imageUrl] } };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const user = await getCurrentUser();
  const saved = user ? !!(await db.wishlistItem.findUnique({ where: { userId_productId: { userId: user.id, productId: product.id } } })) : false;

  const off = discountPct(product.priceCents, product.compareAtCents);
  const highlights = parseJsonArray(product.highlights);
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    image: product.imageUrl,
    description: product.description,
    brand: product.brand ?? product.store.name,
    aggregateRating: product.ratingCount ? { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.ratingCount } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: CURRENCY,
      price: (product.priceCents / 100).toFixed(2),
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  }).replace(/</g, "\\u003c");

  return (
    <div className="container-x pt-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <ViewTracker productId={product.id} />
      <nav className="flex items-center gap-1 text-sm text-muted" aria-label="Breadcrumb">
        <Link href="/products" className="hover:text-ink hover:underline">Shop</Link>
        {product.category && (
          <>
            <ChevronRightIcon width={14} height={14} />
            <Link href={`/products?category=${product.category.slug}`} className="hover:text-ink hover:underline">{product.category.name}</Link>
            {product.subcategory && (
              <>
                <ChevronRightIcon width={14} height={14} />
                <Link href={`/products?category=${product.category.slug}&sub=${encodeURIComponent(product.subcategory)}`} className="truncate hover:text-ink hover:underline">{product.subcategory}</Link>
              </>
            )}
          </>
        )}
      </nav>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <ProductGallery
          images={[product.imageUrl, ...parseJsonArray(product.gallery)]}
          title={product.title}
          badge={off >= 5 ? <span className="absolute left-3 top-3 rounded-md bg-brand-600 px-2 py-1 text-xs font-bold text-white">{off}% off</span> : undefined}
        />

        <div className="min-w-0">
          {product.brand && (
            <Link href={`/products?q=${encodeURIComponent(product.brand)}`} className="text-sm font-semibold text-brand-700 hover:underline">
              {product.brand}
            </Link>
          )}
          <h1 className="mt-1 font-display text-[26px] font-semibold leading-tight sm:text-[30px]">{product.title}</h1>
          {product.ratingCount > 0 && <a href="#reviews" className="mt-2 inline-block rounded-md hover:underline"><Stars rating={product.rating} count={product.ratingCount} size={15} /></a>}

          <div className="mt-5 border-t border-line pt-5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              {off > 0 && <span className="text-xl font-semibold text-brand-700">−{off}%</span>}
              <span className="tabular text-[32px] font-bold leading-none">{formatPrice(product.priceCents)}</span>
            </p>
            {off > 0 && <p className="tabular mt-1 text-sm text-muted">M.R.P. <span className="line-through">{formatPrice(product.compareAtCents!)}</span></p>}
            <p className="mt-1 text-sm text-muted">Inclusive of all taxes</p>
          </div>

          <div className="surface pad-4 mt-6">
            <p className={product.stock > 10 ? "text-sm font-semibold text-good" : product.stock > 0 ? "text-sm font-semibold text-brand-700" : "text-sm font-semibold text-red-700"}>
              {product.stock > 10 ? "In stock" : product.stock > 0 ? `Only ${product.stock} left` : "Currently unavailable"}
            </p>
            <p className="mt-0.5 text-[13px] text-muted">
              Sold by <Link href={`/stores/${product.store.slug}`} className="font-medium text-ink hover:underline">{product.store.name}</Link>
            </p>
            <div className="mt-4 flex gap-2">
              <AddToCart productId={product.id} soldOut={product.stock === 0} size="lg" variant="brand" showViewCart>
                <label className="sr-only" htmlFor="qty">Quantity</label>
                <select id="qty" name="qty" disabled={product.stock === 0} className="h-12 cursor-pointer rounded-[var(--r-inner)] border border-field bg-surface px-3 text-[15px] font-semibold focus:border-brand-500 focus:outline-none">
                  {Array.from({ length: Math.max(1, Math.min(10, product.stock)) }, (_, i) => <option key={i + 1} value={i + 1}>Qty {i + 1}</option>)}
                </select>
              </AddToCart>
              <WishlistButton productId={product.id} saved={saved} signedIn={!!user} className="h-12 w-12 shrink-0 rounded-[var(--r-inner)] border border-line-strong hover:bg-sunk" />
            </div>
            <ul className="mt-4 space-y-2 border-t border-line pt-4 text-[13px] text-ink-2">
              <li className="flex items-center gap-2.5"><TruckIcon width={16} height={16} className="text-muted" /> {product.priceCents >= 49900 ? "Free delivery" : "Free delivery on orders over ₹499"}</li>
              <li className="flex items-center gap-2.5"><RefreshIcon width={16} height={16} className="text-muted" /> 7-day replacement</li>
              <li className="flex items-center gap-2.5"><LockIcon width={16} height={16} className="text-muted" /> Secure payment via Razorpay</li>
            </ul>
          </div>

          {highlights.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-lg font-semibold">About this item</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink-2 marker:text-line-strong">
                {highlights.map((h, i) => <li key={i}>{h}</li>)}
              </ul>
            </section>
          )}
          {product.description && !highlights.length && (
            <p className="mt-8 whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{product.description}</p>
          )}
        </div>
      </div>

      <Suspense fallback={<Skeleton className="mt-16 h-80" />}>
        <ReviewsSection productId={product.id} slug={product.slug} rating={product.rating} ratingCount={product.ratingCount} user={user} />
      </Suspense>
      <Suspense fallback={<Skeleton className="mt-16 h-80" />}>
        <Recommendations productId={product.id} />
      </Suspense>
    </div>
  );
}

async function Recommendations({ productId }: { productId: string }) {
  const [together, similar] = await Promise.all([getBoughtTogether(productId, 6), getSimilarProducts(productId, 12)]);
  const togetherIds = new Set(together.map((p) => p.id));
  const rest = similar.filter((p) => !togetherIds.has(p.id));
  return (
    <div className="mt-16 space-y-14">
      {together.length >= 2 && (
        <section>
          <SectionHeader title="Frequently bought together" description="Shoppers who bought this also bought these." />
          <ProductRail products={together} label="Frequently bought together" />
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <SectionHeader title="Similar products" />
          <ProductRail products={rest} label="Similar products" />
        </section>
      )}
    </div>
  );
}
