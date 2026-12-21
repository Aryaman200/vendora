import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  const cols = [
    { title: "Shop", links: [["All products", "/products"], ["Best sellers", "/products?sort=popular"], ["Top rated", "/products?sort=rating"]] },
    { title: "Sell", links: [["Start selling", "/register?type=seller"], ["Seller dashboard", "/seller"]] },
    { title: "Account", links: [["Orders", "/orders"], ["Wishlist", "/wishlist"], ["Addresses", "/account/addresses"], ["Login & security", "/account/security"]] },
  ];
  return (
    <footer className="mt-20 border-t border-line bg-surface">
      <div className="container-x grid gap-10 py-12 md:grid-cols-[1.6fr_repeat(3,1fr)]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted">Fast, calm shopping from independent sellers. Payments secured by Razorpay.</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-semibold">{c.title}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {c.links.map(([label, href]) => (
                <li key={href}><Link href={href!} className="hover:text-ink hover:underline">{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container-x flex flex-wrap justify-between gap-2 border-t border-line py-5 text-xs text-muted">
        <p>© {new Date().getFullYear()} Vendora template. Demo catalogue for development only.</p>
        <p>Prices include GST.</p>
      </div>
    </footer>
  );
}
