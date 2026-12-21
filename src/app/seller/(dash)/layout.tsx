import { requireSeller } from "@/lib/auth";
import { db } from "@/lib/db";
import { DashboardShell } from "@/components/dashboard-shell";
import { BoxIcon, GridIcon, ReceiptIcon, SettingsIcon } from "@/components/icons";

export const metadata = { title: { default: "Seller", template: "%s · Seller · Vendora" }, robots: { index: false } };

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSeller();
  const store = await db.store.findUnique({ where: { id: user.storeId }, select: { name: true, slug: true } });
  return (
    <DashboardShell
      label="Seller"
      user={user}
      nav={[
        { href: "/seller", label: "Overview", icon: <GridIcon />, exact: true },
        { href: "/seller/products", label: "Products", icon: <BoxIcon /> },
        { href: "/seller/orders", label: "Orders", icon: <ReceiptIcon /> },
        { href: "/seller/settings", label: "Store settings", icon: <SettingsIcon /> },
      ]}
      footer={store && <p className="px-3 pb-1 text-xs text-muted">Store: <a className="font-medium text-ink hover:underline" href={`/stores/${store.slug}`}>{store.name}</a></p>}
    >
      {children}
    </DashboardShell>
  );
}
