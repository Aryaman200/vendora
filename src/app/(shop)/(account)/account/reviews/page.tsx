import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { EmptyState, PageHeader, Stars, buttonClass } from "@/components/ui";
import { StarIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Your reviews" };

export default async function MyReviewsPage() {
  const user = await requireUser(undefined, "/account/reviews");
  const reviews = await db.review.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { product: { select: { title: true, slug: true, imageUrl: true } } },
  });
  return (
    <>
      <PageHeader title="Your reviews" description="Only items you bought can be reviewed. Edit or delete a review from its product page." />
      {reviews.length === 0 ? (
        <EmptyState
          icon={<StarIcon />}
          title="No reviews yet"
          description="After an order is paid, you can rate what you bought. Your reviews help other shoppers and improve your recommendations."
          action={<Link href="/orders" className={buttonClass("secondary")}>Go to orders</Link>}
        />
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="surface pad-5 flex gap-4">
              <Link href={`/products/${r.product.slug}`} className="relative size-16 shrink-0 overflow-hidden rounded-[var(--r-inner)] bg-white ring-1 ring-line">
                <Image src={r.product.imageUrl} alt="" fill sizes="64px" className="object-contain p-1" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/products/${r.product.slug}`} className="line-clamp-1 text-sm text-muted hover:text-ink hover:underline">{r.product.title}</Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Stars rating={r.rating} />
                  <p className="font-semibold">{r.title}</p>
                </div>
                <p className="mt-1 line-clamp-3 text-sm text-ink-2">{r.body}</p>
                <div className="mt-2 flex items-center gap-3 text-sm">
                  <span className="text-muted">{formatDate(r.createdAt)}</span>
                  <Link href={`/products/${r.product.slug}#reviews`} className="font-medium text-ink underline">Edit</Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
