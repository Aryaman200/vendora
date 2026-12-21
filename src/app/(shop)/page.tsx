import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getPopularProducts, getRecentlyViewed, getRecommendedForYou } from "@/lib/recommendations";
import { ProductRail } from "@/components/product-card";
import { SectionHeader, Skeleton, Stars, buttonClass } from "@/components/ui";
import { formatPrice } from "@/lib/utils";
import { ArrowRightIcon, LockIcon, RefreshIcon, TruckIcon } from "@/components/icons";

export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <div className="container-x space-y-14 pt-6">
      <div className="space-y-4">
        <Hero name={user?.name.split(" ")[0]} />
        <CategoryStrip />
      </div>
      <Suspense fallback={<RailSkeleton />}>
        <ForYou />
      </Suspense>
      <Suspense fallback={<RailSkeleton />}>
        <CategoryRails />
      </Suspense>
      <Suspense fallback={null}>
        <RecentlyViewed />
      </Suspense>
      <TrustStrip />
    </div>
  );
}

async function Hero({ name }: { name?: string }) {
  // The stage shows the current No. 1 best seller from three departments; the chips jump to the biggest sub-categories.
  const [leaders, subs, categories] = await Promise.all([
    db.product.findMany({
      where: { status: "ACTIVE", salesRank: { not: null }, stock: { gt: 0 } },
      orderBy: [{ salesRank: "asc" }, { ratingCount: "desc" }],
      take: 40,
      select: { id: true, slug: true, title: true, imageUrl: true, priceCents: true, compareAtCents: true, rating: true, ratingCount: true, category: { select: { name: true, slug: true } } },
    }),
    db.product.groupBy({
      by: ["categoryId", "subcategory"],
      where: { status: "ACTIVE", subcategory: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { subcategory: "desc" } },
      take: 7,
    }),
    db.category.findMany({ select: { id: true, slug: true } }),
  ]);
  const seen = new Set<string>();
  const stage = leaders.filter((p) => (p.category && !seen.has(p.category.slug) ? seen.add(p.category.slug) : false)).slice(0, 3);
  const slugOf = new Map(categories.map((c) => [c.id, c.slug]));
  const chips = subs.filter((s) => s.subcategory && s.categoryId && slugOf.has(s.categoryId)).map((s) => ({
    label: subLabel(s.subcategory!),
    href: `/products?category=${slugOf.get(s.categoryId!)}&sub=${encodeURIComponent(s.subcategory!)}`,
  }));

  return (
    <section className="surface pad-4 grid grid-cols-[minmax(0,1fr)] gap-4 overflow-hidden border-transparent bg-ink text-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col justify-between gap-10 px-4 pb-4 pt-6 sm:px-6 sm:pt-8 lg:pb-6">
        <div>
          <h1 className="font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.02em] text-balance sm:text-[56px]">
            {name ? `Good to see you, ${name}.` : "Shop what India is buying."}
          </h1>
          <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-white/75">
            {name
              ? "Your picks below update as you browse. Today’s best sellers are right here."
              : "Today’s best sellers across electronics, home, beauty and fashion, with picks that learn what you like."}
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            <Link href="/products?sort=popular" className={buttonClass("brand", "lg")}>
              Browse best sellers <ArrowRightIcon width={16} height={16} />
            </Link>
            <Link href="/register?type=seller" className={buttonClass("ghost", "lg", "text-white hover:bg-white/10 hover:text-white")}>
              Sell on Vendora
            </Link>
          </div>
        </div>
        {chips.length > 0 && (
          <nav aria-label="Popular departments" className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 text-sm [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            <span className="mr-1 shrink-0 text-white/60">Jump to</span>
            {chips.map((c) => (
              <Link key={c.href} href={c.href} className="shrink-0 whitespace-nowrap rounded-full bg-white/[0.08] px-3 py-1.5 font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white">
                {c.label}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {stage.length === 3 && (
        <ul aria-label="Number one best sellers today" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 lg:grid-rows-2">
          {stage.map((p, i) => (
            <li key={p.id} className={`animate-rise ${i === 0 ? "col-span-2 sm:col-span-1 lg:row-span-2" : ""}`} style={{ animationDelay: `${120 + i * 90}ms` }}>
              <Link href={`/products/${p.slug}`} className="r-inner group flex h-full flex-col bg-white p-3 text-ink transition-shadow hover:shadow-pop">
                <span className="text-xs font-semibold text-ink-2">No. 1 in {p.category?.name}</span>
                <span className={`relative my-2 block flex-1 ${i === 0 ? "min-h-40 sm:min-h-32 lg:min-h-64" : "min-h-28 sm:min-h-32"}`}>
                  <Image
                    src={p.imageUrl}
                    alt=""
                    fill
                    priority={i === 0}
                    sizes={i === 0 ? "(min-width: 1024px) 24vw, 90vw" : "(min-width: 1024px) 12vw, 45vw"}
                    className="object-contain transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                  />
                </span>
                <span className={`line-clamp-2 font-medium leading-snug ${i === 0 ? "text-[13px] lg:text-[15px]" : "text-[13px]"}`}>{p.title}</span>
                <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="tabular text-[15px] font-semibold">{formatPrice(p.priceCents)}</span>
                  {i === 0 && p.ratingCount > 0 && <Stars rating={p.rating} count={p.ratingCount} size={12} />}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Women · Clothing" → "Women’s clothing"; other sub-categories keep their own name. */
function subLabel(sub: string) {
  const [who, kind] = sub.split(" · ");
  if (!kind) return sub;
  return /^(women|men|girls|boys)$/i.test(who!) ? `${who}’s ${kind.toLowerCase()}` : kind;
}

async function CategoryStrip() {
  // Each department's tile uses its current No. 1 best seller as its picture.
  const categories = await db.category.findMany({
    orderBy: { name: "asc" },
    select: {
      name: true,
      slug: true,
      _count: { select: { products: { where: { status: "ACTIVE" } } } },
      products: { where: { status: "ACTIVE" }, orderBy: [{ salesRank: { sort: "asc", nulls: "last" } }], take: 1, select: { imageUrl: true } },
    },
  });
  return (
    <nav aria-label="Shop by category" className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-5">
      {categories.map((c) => (
        <Link key={c.slug} href={`/products?category=${c.slug}`} className="surface pad-2 group flex min-w-[220px] shrink-0 snap-start items-center gap-3 pr-4 hover:border-line-strong sm:min-w-0">
          <span className="r-inner relative size-16 shrink-0 overflow-hidden bg-white">
            {c.products[0] && <Image src={c.products[0].imageUrl} alt="" fill sizes="64px" className="object-contain p-1.5 transition-transform duration-500 group-hover:scale-[1.06]" />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold leading-tight">{c.name}</span>
            <span className="tabular mt-0.5 block text-xs text-muted">{c._count.products.toLocaleString("en-IN")} items</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}

async function ForYou() {
  const { personal, products } = await getRecommendedForYou(12);
  return (
    <section>
      <SectionHeader
        title={personal ? "Recommended for you" : "Popular right now"}
        description={personal ? "Based on what you’ve viewed and bought." : "Browse a few products and this row becomes yours."}
      />
      <ProductRail products={products} label={personal ? "Recommended for you" : "Popular right now"} />
    </section>
  );
}

async function CategoryRails() {
  const categories = await db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, slug: true } });
  const rails = await Promise.all(categories.map(async (c) => ({ c, products: await getPopularProducts(12, c.id) })));
  return (
    <>
      {rails
        .filter((r) => r.products.length)
        .map(({ c, products }) => (
          <section key={c.id}>
            <SectionHeader
              title={`Best sellers in ${c.name}`}
              action={
                <Link href={`/products?category=${c.slug}&sort=popular`} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink hover:underline">
                  See all <ArrowRightIcon width={14} height={14} />
                </Link>
              }
            />
            <ProductRail products={products} label={`Best sellers in ${c.name}`} />
          </section>
        ))}
    </>
  );
}

async function RecentlyViewed() {
  const products = await getRecentlyViewed(12);
  if (products.length < 2) return null;
  return (
    <section>
      <SectionHeader title="Recently viewed" />
      <ProductRail products={products} label="Recently viewed" />
    </section>
  );
}

function TrustStrip() {
  const items = [
    [TruckIcon, "Free delivery over ₹499", "Flat ₹49 below that"],
    [RefreshIcon, "Easy returns", "Request from your orders page"],
    [LockIcon, "Secure payments", "UPI, cards and netbanking via Razorpay"],
  ] as const;
  return (
    <section className="grid gap-3 sm:grid-cols-3" aria-label="Shopping with Vendora">
      {items.map(([Icon, t, d]) => (
        <div key={t} className="surface pad-4 flex items-center gap-4">
          <span className="r-inner grid size-11 shrink-0 place-items-center bg-brand-50 text-brand-600"><Icon /></span>
          <div>
            <p className="text-sm font-semibold">{t}</p>
            <p className="text-[13px] text-muted">{d}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

function RailSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-7 w-56" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[3/5]" />)}
      </div>
    </div>
  );
}

