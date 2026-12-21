import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { cartCount } from "@/lib/cart";
import { db } from "@/lib/db";
import { logout } from "@/app/actions/auth";
import { Logo } from "./logo";
import { MenuDismiss } from "./menu-dismiss";
import { BagIcon, ChevronDownIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from "./icons";

const menuItem = "block rounded-[var(--r-inner)] px-3 py-2 text-sm text-ink-2 hover:bg-sunk hover:text-ink";

/** One row: brand · categories · search · account · wishlist · cart. Search drops to its own row on phones. */
export async function SiteHeader() {
  const [user, count, categories] = await Promise.all([
    getCurrentUser(),
    cartCount(),
    db.category.findMany({ orderBy: { name: "asc" }, select: { name: true, slug: true } }),
  ]);

  const search = (
    <form action="/products" role="search" className="relative w-full">
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width={17} height={17} />
      <input
        name="q"
        type="search"
        placeholder="Search products, brands and more"
        aria-label="Search products"
        className="h-11 w-full rounded-[var(--r-inner)] border border-field bg-surface pl-10 pr-4 text-[15px] placeholder:text-muted transition-[border-color,box-shadow] hover:border-ink-2 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15"
      />
    </form>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-md">
      <div className="container-x flex h-16 items-center gap-3 sm:gap-5">
        <Logo />

        <details data-menu className="group relative hidden md:block">
          <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-[var(--r-inner)] px-3 text-sm font-semibold text-ink-2 hover:bg-sunk hover:text-ink [&::-webkit-details-marker]:hidden">
            <MenuIcon width={17} height={17} /> Categories
            <ChevronDownIcon width={15} height={15} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="surface pad-2 absolute left-0 top-12 w-64 shadow-pop">
            <Link href="/products" className={`${menuItem} font-semibold text-ink`}>All products</Link>
            {categories.map((c) => (
              <Link key={c.slug} href={`/products?category=${c.slug}`} className={menuItem}>{c.name}</Link>
            ))}
          </div>
        </details>

        <div className="hidden flex-1 sm:block">{search}</div>

        <nav className="ml-auto flex items-center gap-0.5 sm:ml-0" aria-label="Account">
          {user ? (
            <details data-menu className="group relative">
              <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-[var(--r-inner)] px-2 hover:bg-sunk [&::-webkit-details-marker]:hidden" aria-label="Account menu">
                <span className="grid size-7 place-items-center rounded-full bg-ink text-xs font-bold text-white">{user.name.charAt(0).toUpperCase()}</span>
                <span className="hidden max-w-24 truncate text-sm font-semibold lg:inline">{user.name.split(" ")[0]}</span>
              </summary>
              <div className="surface pad-2 absolute right-0 top-12 w-60 shadow-pop">
                <div className="px-3 py-2">
                  <p className="text-sm font-semibold">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                </div>
                <div className="my-1 h-px bg-line" />
                <Link className={menuItem} href="/account">Your account</Link>
                <Link className={menuItem} href="/orders">Orders</Link>
                <Link className={menuItem} href="/wishlist">Wishlist</Link>
                <Link className={menuItem} href="/account/addresses">Addresses</Link>
                <Link className={menuItem} href="/account/security">Login & security</Link>
                {(user.role === "SELLER" || user.role === "ADMIN") && <Link className={menuItem} href="/seller">Seller dashboard</Link>}
                {user.role === "BUYER" && <Link className={menuItem} href="/seller/onboarding">Start selling</Link>}
                {user.role === "ADMIN" && <Link className={menuItem} href="/admin">Admin panel</Link>}
                <div className="my-1 h-px bg-line" />
                <form action={logout}>
                  <button className={`${menuItem} w-full cursor-pointer text-left`}>Sign out</button>
                </form>
              </div>
            </details>
          ) : (
            <Link href="/login" className="flex h-10 items-center gap-2 rounded-[var(--r-inner)] px-3 text-sm font-semibold text-ink-2 hover:bg-sunk hover:text-ink">
              <UserIcon width={18} height={18} /> <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
          {user && (
            <Link href="/wishlist" className="hidden h-10 w-10 place-items-center rounded-[var(--r-inner)] text-ink-2 hover:bg-sunk hover:text-ink sm:grid" aria-label="Wishlist">
              <HeartIcon />
            </Link>
          )}
          <Link href="/cart" className="relative flex h-10 items-center gap-2.5 rounded-[var(--r-inner)] px-2.5 text-sm font-semibold hover:bg-sunk" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
            <BagIcon />
            <span className="hidden lg:inline">Cart</span>
            {count > 0 && (
              <span className="tabular absolute left-[22px] top-0.5 grid min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold leading-[18px] text-white ring-2 ring-paper">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>
        </nav>
      </div>
      <div className="container-x pb-3 sm:hidden">{search}</div>
      <MenuDismiss />
    </header>
  );
}
