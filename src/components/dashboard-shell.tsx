import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/actions/auth";
import { Logo } from "./logo";
import { NavLink } from "./nav-link";
import { LogOutIcon, StoreIcon } from "./icons";

export type NavItem = { href: string; label: string; icon: ReactNode; exact?: boolean };

export function DashboardShell({
  label,
  nav,
  user,
  children,
  footer,
}: {
  label: string;
  nav: NavItem[];
  user: { name: string; email: string };
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-sunk lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="border-b border-line bg-sunk lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center px-5">
          <Logo suffix={label} />
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:pb-0" aria-label={`${label} navigation`}>
          {nav.map((n) => (
            <NavLink key={n.href} href={n.href} exact={n.exact}>
              {n.icon}
              <span className="whitespace-nowrap">{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="hidden space-y-1 border-t border-line p-3 lg:block">
          {footer}
          <Link href="/" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-ink-2 hover:bg-line/50 hover:text-ink">
            <StoreIcon /> View storefront
          </Link>
          <div className="flex items-center gap-3 rounded-xl px-3 py-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">{user.name.charAt(0)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
            <form action={logout}>
              <button className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-line hover:text-ink" aria-label="Sign out">
                <LogOutIcon width={16} height={16} />
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}

export function StatCard({ label, value, hint, icon }: { label: string; value: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="surface pad-5">
      <div className="flex items-center justify-between text-muted">
        <p className="text-sm">{label}</p>
        {icon}
      </div>
      <p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Dependency-free bar chart rendered on the server (zero client JS). */
export function BarChart({ data, format }: { data: { label: string; value: number }[]; format: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex h-48 items-end gap-1.5" role="img" aria-label="Revenue by day">
      {data.map((d) => (
        <div key={d.label} className="group relative flex h-full flex-1 flex-col justify-end">
          <div
            className="rounded-md bg-ink/85 transition-colors group-hover:bg-brand-500"
            style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
          />
          <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[10px] text-white group-hover:block">
            {d.label}: {format(d.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
