import { getCurrentUser } from "@/lib/auth";
import { AccountNav } from "./account-nav";

/** Shared shell for everything a signed-in shopper owns: orders, wishlist, reviews, addresses, profile, security. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  // Each page calls requireUser() with its own path, so a signed-out visitor returns to the page they asked for.
  const user = await getCurrentUser();
  if (!user) return <>{children}</>;
  return (
    <div className="container-x grid grid-cols-[minmax(0,1fr)] gap-6 pt-8 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-10">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <div className="mb-4 hidden items-center gap-3 px-1 lg:flex">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink font-display text-base font-semibold text-white">
            {user.name.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{user.name}</span>
            <span className="block truncate text-xs text-muted">{user.email}</span>
          </span>
        </div>
        <AccountNav role={user.role} />
      </aside>
      <div className="min-w-0 max-w-4xl">{children}</div>
    </div>
  );
}
