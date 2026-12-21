import Link from "next/link";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { Badge, StarShape, Stars, buttonClass } from "./ui";
import { ReviewComposer } from "./review-composer";

const PAID = ["PAID", "SHIPPED", "DELIVERED"];

/** First name + last initial: enough to feel human, not enough to identify. */
const displayName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first!;
};

export async function ReviewsSection({ productId, slug, rating, ratingCount, user }: { productId: string; slug: string; rating: number; ratingCount: number; user: SessionUser | null }) {
  const [reviews, total, breakdown, purchased, mine] = await Promise.all([
    db.review.findMany({
      where: { productId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, rating: true, title: true, body: true, createdAt: true, userId: true, user: { select: { name: true } } },
    }),
    db.review.count({ where: { productId } }),
    db.review.groupBy({ by: ["rating"], where: { productId }, _count: true }),
    user ? db.orderItem.findFirst({ where: { productId, order: { userId: user.id, status: { in: PAID } } }, select: { id: true } }) : null,
    user ? db.review.findUnique({ where: { userId_productId: { userId: user.id, productId } }, select: { rating: true, title: true, body: true } }) : null,
  ]);
  // Every review here is from a buyer: the action refuses anyone without a paid order.
  const counts = Object.fromEntries(breakdown.map((b) => [b.rating, b._count]));

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-16 scroll-mt-24">
      <h2 id="reviews-title" className="font-display text-[22px] font-semibold">Ratings & reviews</h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4 lg:sticky lg:top-24">
          <div className="surface pad-5">
            {ratingCount > 0 ? (
              <>
                <p className="flex items-baseline gap-2">
                  <span className="tabular font-display text-[40px] font-semibold leading-none">{rating.toFixed(1)}</span>
                  <span className="text-muted">out of 5</span>
                </p>
                <div className="mt-2"><Stars rating={rating} size={18} /></div>
                <p className="tabular mt-1 text-sm text-muted">{ratingCount.toLocaleString("en-IN")} ratings</p>
              </>
            ) : (
              <p className="text-sm text-muted">No ratings yet.</p>
            )}
            {total > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <p className="mb-2 text-xs font-semibold text-muted">{total} written {total === 1 ? "review" : "reviews"}</p>
                <ul className="space-y-1.5">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = counts[n] ?? 0;
                    return (
                      <li key={n} className="flex items-center gap-3 text-[13px]">
                        <span className="tabular flex w-8 items-center gap-1 text-ink-2">{n}<StarShape size={11} className="text-star" /></span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-sunk" aria-hidden>
                          <span className="block h-full rounded-full bg-star" style={{ width: `${(c / total) * 100}%` }} />
                        </span>
                        <span className="tabular w-6 text-right text-muted">{c}</span>
                        <span className="sr-only">{n}-star reviews</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          <div className="surface pad-5">
            {!user ? (
              <>
                <p className="font-semibold">Bought this item?</p>
                <p className="mt-1 text-sm text-muted">Sign in to share what you think.</p>
                <Link href={`/login?next=${encodeURIComponent(`/products/${slug}#reviews`)}`} className={buttonClass("secondary", "md", "mt-4 w-full")}>Sign in to review</Link>
              </>
            ) : purchased ? (
              <ReviewComposer productId={productId} existing={mine} />
            ) : (
              <>
                <p className="font-semibold">Reviews come from buyers</p>
                <p className="mt-1 text-sm text-muted">You can review this item once you’ve bought it, so every review here is from someone who owns it.</p>
              </>
            )}
          </div>
        </div>

        <div className="min-w-0">
          {reviews.length ? (
            <ul className="surface-flush divide-y divide-line">
              {reviews.map((r) => (
                <li key={r.id} className="p-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="grid size-8 place-items-center rounded-full bg-sunk text-xs font-bold text-ink-2" aria-hidden>{r.user.name.charAt(0).toUpperCase()}</span>
                    <span className="text-sm font-semibold">{displayName(r.user.name)}{user?.id === r.userId && <span className="font-normal text-muted"> (you)</span>}</span>
                    <Badge tone="green">Verified purchase</Badge>
                    <span className="ml-auto text-[13px] text-muted">{formatDate(r.createdAt)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars rating={r.rating} />
                    <p className="font-semibold">{r.title}</p>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{r.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="surface pad-6 text-center">
              <p className="font-semibold">No written reviews yet</p>
              <p className="mt-1 text-sm text-muted">The star rating above comes from the catalogue. Written reviews from Vendora buyers will appear here.</p>
            </div>
          )}
          {total > reviews.length && <p className="mt-3 text-sm text-muted">Showing the {reviews.length} most recent of {total} reviews.</p>}
        </div>
      </div>
    </section>
  );
}
