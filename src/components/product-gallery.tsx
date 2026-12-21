"use client";
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Main image with a thumbnail strip. Thumbnails are buttons (keyboard reachable) that swap the main image. */
export function ProductGallery({ images, title, badge }: { images: string[]; title: string; badge?: React.ReactNode }) {
  const [active, setActive] = useState(0);
  const main = images[active] ?? images[0]!;
  return (
    <div className="surface pad-3 lg:sticky lg:top-24 lg:self-start">
      <div className="r-inner relative aspect-square overflow-hidden bg-white">
        <Image key={main} src={main} alt={title} fill priority={active === 0} sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain p-8" />
        {badge}
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto scrollbar-none" aria-label="Product images">
          {images.map((src, i) => (
            <li key={src} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                aria-current={i === active || undefined}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-[calc(var(--r-inner)-2px)] border bg-white transition-colors",
                  i === active ? "border-ink ring-1 ring-ink" : "border-line hover:border-ink-2",
                )}
              >
                <Image src={src} alt="" fill sizes="64px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
