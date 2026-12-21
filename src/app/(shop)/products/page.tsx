import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { productQuerySchema } from "@/lib/validators";
import { ProductGrid, productCardSelect } from "@/components/product-card";
import { Pagination } from "@/components/pagination";
import { EmptyState, buttonClass } from "@/components/ui";
import { ChevronDownIcon, SearchIcon } from "@/components/icons";
import { SortSelect } from "./sort-select";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Shop" };
const PAGE_SIZE = 30; // divisible by 2, 3, 5 and 6 columns, so full pages always end on a full row

const sorts = {
  popular: [{ salesRank: { sort: "asc", nulls: "last" } }, { ratingCount: "desc" }],
  new: [{ createdAt: "desc" }],
  "price-asc": [{ priceCents: "asc" }],
  "price-desc": [{ priceCents: "desc" }],
  rating: [{ rating: "desc" }, { ratingCount: "desc" }],
  discount: [{ compareAtCents: { sort: "desc", nulls: "last" } }],
} satisfies Record<string, Prisma.ProductOrderByWithRelationInput[]>;

const SORT_LABELS: Record<keyof typeof sorts, string> = {
  popular: "Best sellers",
  new: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  rating: "Top rated",
  discount: "Biggest discount",
};

const PRICE_BANDS = [
  { label: "Under ₹500", max: 500 },
  { label: "₹500 – ₹2,000", min: 500, max: 2000 },
  { label: "₹2,000 – ₹10,000", min: 2000, max: 10000 },
  { label: "Over ₹10,000", min: 10000 },
];

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = productQuerySchema.parse(await searchParams);
  const page = query.page ?? 1;
  const sort = query.sort ?? (query.q ? "rating" : "popular");

  const base: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    ...(query.q && {
      OR: [{ title: { contains: query.q } }, { brand: { contains: query.q } }, { description: { contains: query.q } }],
    }),
    ...(query.category && { category: { slug: query.category } }),
  };
  const where: Prisma.ProductWhereInput = {
    ...base,
    ...(query.brand && { brand: query.brand }),
    ...(query.sub && { subcategory: query.sub }),
    ...(query.rating && { rating: { gte: query.rating } }),
    ...((query.min !== undefined || query.max !== undefined) && {
      priceCents: {
        ...(query.min !== undefined && { gte: Math.round(query.min * 100) }),
        ...(query.max !== undefined && { lte: Math.round(query.max * 100) }),
      },
    }),
  };

  const [products, total, categories, brands, subs] = await Promise.all([
    db.product.findMany({ where, orderBy: sorts[sort], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, select: productCardSelect }),
    db.product.count({ where }),
    db.category.findMany({ orderBy: { name: "asc" }, select: { name: true, slug: true } }),
    db.product.groupBy({ by: ["brand"], where: { ...base, brand: { not: null } }, _count: true, orderBy: { _count: { brand: "desc" } }, take: 12 }),
    query.category
      ? db.product.groupBy({ by: ["subcategory"], where: { ...base, subcategory: { not: null } }, _count: true, orderBy: { _count: { subcategory: "desc" } }, take: 30 })
      : Promise.resolve([] as { subcategory: string | null; _count: number }[]),
  ]);

  const params = {
    q: query.q, category: query.category, sub: query.sub, sort: query.sort, brand: query.brand,
    rating: query.rating?.toString(), min: query.min?.toString(), max: query.max?.toString(),
  };
  const link = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...patch, page: undefined })) if (v) sp.set(k, v);
    const s = sp.toString();
    return `/products${s ? `?${s}` : ""}`;
  };
  const activeCategory = categories.find((c) => c.slug === query.category);
  const heading = query.q ? `Results for “${query.q}”` : query.sub ?? activeCategory?.name ?? "All products";
  const filtersActive = Boolean(query.brand || query.sub || query.rating || query.min || query.max);

  const facet = (active: boolean) =>
    cn("flex items-center justify-between gap-2 whitespace-nowrap rounded-[var(--r-inner)] px-3 py-1.5 text-sm lg:w-full", active ? "bg-ink font-semibold text-white" : "text-ink-2 hover:bg-sunk hover:text-ink");

  const activeFilterCount = [query.sub, query.brand, query.rating, query.min ?? query.max].filter((x) => x !== undefined).length;
  const facetGroups = (
    <>
      {subs.length > 1 && (
        <div className="space-y-0.5">
          <p className="px-3 pb-1 text-xs font-semibold text-muted">Type</p>
          {subs.map((sc) => (
            <Link key={sc.subcategory} aria-current={query.sub === sc.subcategory || undefined} href={link({ sub: query.sub === sc.subcategory ? undefined : sc.subcategory!, brand: undefined })} className={facet(query.sub === sc.subcategory)}>
              <span className="truncate">{sc.subcategory}</span>
              <span className="tabular text-xs opacity-70">{sc._count.toLocaleString("en-IN")}</span>
            </Link>
          ))}
        </div>
      )}
      <div className="space-y-0.5">
        <p className="px-3 pb-1 text-xs font-semibold text-muted">Price</p>
        {PRICE_BANDS.map((b) => {
          const active = query.min === b.min && query.max === b.max;
          return (
            <Link key={b.label} aria-current={active || undefined} href={active ? link({ min: undefined, max: undefined }) : link({ min: b.min?.toString(), max: b.max?.toString() })} className={facet(active)}>
              {b.label}
            </Link>
          );
        })}
      </div>
      <div className="space-y-0.5">
        <p className="px-3 pb-1 text-xs font-semibold text-muted">Customer rating</p>
        {[4, 3].map((r) => (
          <Link key={r} aria-current={query.rating === r || undefined} href={link({ rating: query.rating === r ? undefined : String(r) })} className={facet(query.rating === r)}>
            {r} stars & up
          </Link>
        ))}
      </div>
      {brands.length > 1 && (
        <div className="space-y-0.5">
          <p className="px-3 pb-1 text-xs font-semibold text-muted">Brand</p>
          {brands.map((b) => (
            <Link key={b.brand} aria-current={query.brand === b.brand || undefined} href={link({ brand: query.brand === b.brand ? undefined : b.brand! })} className={facet(query.brand === b.brand)}>
              <span className="truncate">{b.brand}</span>
              <span className="tabular text-xs opacity-70">{b._count}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="container-x pt-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[30px] font-semibold leading-tight">{heading}</h1>
          <p className="tabular mt-1 text-sm text-muted">
            {total.toLocaleString("en-IN")} {total === 1 ? "product" : "products"}
            {filtersActive && (
              <>
                {" · "}
                <Link href={link({ brand: undefined, sub: undefined, rating: undefined, min: undefined, max: undefined })} className="font-medium text-ink underline">Clear filters</Link>
              </>
            )}
          </p>
        </div>
        <form action="/products" className="flex items-center gap-2">
          {Object.entries(params).filter(([k, v]) => v && k !== "sort").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <label htmlFor="sort" className="text-sm text-muted">Sort</label>
          <SortSelect defaultValue={sort} options={Object.entries(SORT_LABELS)} />
          <noscript><button className={buttonClass("secondary", "md")}>Apply</button></noscript>
        </form>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
        <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start" aria-label="Filters">
          <nav className="-mx-1 flex gap-2 overflow-x-auto pb-1 lg:mx-0 lg:block lg:space-y-0.5 lg:overflow-visible scrollbar-none" aria-label="Categories">
            <p className="hidden px-3 pb-1 text-xs font-semibold text-muted lg:block">Category</p>
            <Link href={link({ category: undefined, sub: undefined, brand: undefined })} aria-current={!query.category || undefined} className={cn(facet(!query.category), "shrink-0 border lg:border-0", query.category ? "border-line" : "border-ink")}>All</Link>
            {categories.map((c) => (
              <Link key={c.slug} href={link({ category: c.slug, sub: undefined, brand: undefined })} aria-current={query.category === c.slug || undefined} className={cn(facet(query.category === c.slug), "shrink-0 border lg:border-0", query.category === c.slug ? "border-ink" : "border-line")}>{c.name}</Link>
            ))}
          </nav>
          <div className="hidden space-y-6 lg:block">{facetGroups}</div>
          <details className="group surface pad-3 lg:hidden" open={filtersActive}>
            <summary className="flex cursor-pointer list-none items-center justify-between px-1 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <span>Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}</span>
              <ChevronDownIcon width={16} height={16} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 grid gap-5 sm:grid-cols-3">{facetGroups}</div>
          </details>
        </aside>

        <div className="min-w-0">
          {products.length ? (
            <ProductGrid products={products} priorityCount={4} />
          ) : (
            <EmptyState
              icon={<SearchIcon />}
              title="No products match"
              description="Try a shorter search, another category, or clear the filters."
              action={<Link href="/products" className={buttonClass("secondary")}>Show all products</Link>}
            />
          )}
          <Pagination page={page} totalPages={Math.ceil(total / PAGE_SIZE)} params={params} />
        </div>
      </div>
    </div>
  );
}
