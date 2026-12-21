"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BagIcon, GridIcon, HeartIcon, LockIcon, MapPinIcon, StarIcon, StoreIcon, ShieldIcon, UserIcon } from "@/components/icons";

const LINKS: { href: string; label: string; icon: ReactNode; exact?: boolean }[] = [
  { href: "/account", label: "Overview", icon: <GridIcon />, exact: true },
  { href: "/orders", label: "Orders", icon: <BagIcon /> },
  { href: "/wishlist", label: "Wishlist", icon: <HeartIcon /> },
  { href: "/account/reviews", label: "Reviews", icon: <StarIcon /> },
  { href: "/account/addresses", label: "Addresses", icon: <MapPinIcon /> },
  { href: "/account/profile", label: "Profile", icon: <UserIcon /> },
  { href: "/account/security", label: "Login & security", icon: <LockIcon /> },
];

export function AccountNav({ role }: { role: string }) {
  const pathname = usePathname();
  const links: typeof LINKS = [
    ...LINKS,
    ...(role === "SELLER" ? [{ href: "/seller", label: "Seller dashboard", icon: <StoreIcon /> }] : []),
    ...(role === "ADMIN" ? [{ href: "/admin", label: "Admin panel", icon: <ShieldIcon /> }] : []),
  ];
  return (
    <nav aria-label="Account" className="-mx-4 overflow-x-auto px-4 scrollbar-none lg:mx-0 lg:overflow-visible lg:px-0">
      <ul className="flex gap-1.5 lg:flex-col lg:gap-0.5">
        {links.map((l) => {
          const active = l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <li key={l.href} className="shrink-0">
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-[var(--r-inner)] px-3 py-2 text-sm transition-colors [&>svg]:size-[17px] [&>svg]:shrink-0",
                  "border lg:border-0",
                  active ? "border-ink bg-surface font-semibold text-ink lg:shadow-pill lg:ring-1 lg:ring-line" : "border-line text-ink-2 hover:bg-line/50 hover:text-ink",
                )}
              >
                {l.icon}
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
