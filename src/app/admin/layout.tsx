import { requireAdmin } from "@/lib/auth";
import { DashboardShell } from "@/components/dashboard-shell";
import { BoxIcon, GridIcon, ReceiptIcon, ShieldIcon, TagIcon, UsersIcon } from "@/components/icons";

export const metadata = { title: { default: "Admin", template: "%s · Admin · Vendora" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <DashboardShell
      label="Admin"
      user={user}
      nav={[
        { href: "/admin", label: "Overview", icon: <GridIcon />, exact: true },
        { href: "/admin/users", label: "Users", icon: <UsersIcon /> },
        { href: "/admin/products", label: "Products", icon: <BoxIcon /> },
        { href: "/admin/orders", label: "Orders", icon: <ReceiptIcon /> },
        { href: "/admin/categories", label: "Categories", icon: <TagIcon /> },
        { href: "/admin/audit", label: "Audit log", icon: <ShieldIcon /> },
      ]}
    >
      {children}
    </DashboardShell>
  );
}
