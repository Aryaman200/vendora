"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function NavLink({ href, exact, children }: { href: string; exact?: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-[var(--r-inner)] px-3 py-2 text-sm transition-colors",
        active ? "bg-surface font-semibold text-ink shadow-pill ring-1 ring-line" : "text-ink-2 hover:bg-line/50 hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}
