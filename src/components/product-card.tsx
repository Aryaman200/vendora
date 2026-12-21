import Image from "next/image";
import Link from "next/link";
import { discountPct, formatPrice } from "@/lib/utils";
import { Stars } from "./ui";
import { AddToCart } from "./add-to-cart";

export type ProductCardData = {
  id: string;
  slug: string;
  title: string;
  brand: string | null;
  priceCents: number;
  compareAtCents: number | null;
  imageUrl: string;
  rating: number;
  ratingCount: number;
  stock: number;
};

export const productCardSelect = {
  id: true, slug: true, title: true, brand: true, priceCents: true, compareAtCents: true, imageUrl: true, rating: true, ratingCount: true, stock: true,
} as const;

/**
 * Card = surface with 8px padding → outer radius 18px; the image and the button sit at the 8px inset
 * with the 10px inner radius, so all corners are concentric.
 */
export function ProductCard({ product, priority, reason, headingLevel = 3 }: { product: ProductCardData; priority?: boolean; reason?: string; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const off = discountPct(product.priceCents, product.compareAtCents);
  const href = `/products/${product.slug}`;
  return (
    <article className="surface pad-2 group flex h-full flex-col transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-lift">
      <Link href={href} prefetch={false} className="r-inner relative block aspect-square overflow-hidden bg-white" tabIndex={-1} aria-hidden>
        <Image
          src={product.imageUrl}
          alt=""
          fill
          priority={priority}
          sizes="(min-width: 1320px) 16vw, (min-width: 1100px) 20vw, (min-width: 860px) 25vw, (min-width: 620px) 33vw, 50vw"
          className="object-contain p-3 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        {off >= 5 && (
          <span className="absolute left-2 top-2 rounded-md bg-brand-600 px-1.5 py-0.5 text-[11px] font-bold text-white">{off}% off</span>
        )}
      </Link>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        {product.brand && <p className="truncate text-xs font-medium text-muted">{product.brand}</p>}
        <Heading className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug text-ink">
          <Link href={href} prefetch={false} className="hover:underline">{product.title}</Link>
        </Heading>
        {product.ratingCount > 0 && <div className="mt-1.5"><Stars rating={product.rating} count={product.ratingCount} size={12} /></div>}
        <p className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-2">
          <span className="tabular text-[17px] font-bold">{formatPrice(product.priceCents)}</span>
          {off > 0 && <span className="tabular text-[13px] text-muted line-through">{formatPrice(product.compareAtCents!)}</span>}
        </p>
        {reason && <p className="mt-1 truncate text-xs text-muted">{reason}</p>}
      </div>
      <AddToCart productId={product.id} soldOut={product.stock === 0} size="sm" variant="secondary" className="mt-2" />
    </article>
  );
}

/** Grids sit directly under a page h1, so card titles are h2; rails sit under section h2s and use h3. */
export function ProductGrid({ products, priorityCount = 0 }: { products: ProductCardData[]; priorityCount?: number }) {
  return (
    <div className="product-grid">
      <ul>
        {products.map((p, i) => (
          <li key={p.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}>
            <ProductCard product={p} priority={i < priorityCount} headingLevel={2} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ProductRail({ products, label }: { products: ProductCardData[]; label: string }) {
  if (!products.length) return null;
  return (
    <div className="product-rail" role="region" aria-label={label}>
      <ul tabIndex={0} className="focus-visible:outline-offset-4">
        {products.map((p) => (
          <li key={p.id}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
