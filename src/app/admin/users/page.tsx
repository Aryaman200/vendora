import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ROLES, formatDate } from "@/lib/utils";
import { setUserRole, setUserStatus } from "@/app/actions/admin";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { AdminSearch } from "../search";
import { Pagination } from "@/components/pagination";

export const metadata = { title: "Users" };

const PER_PAGE = 50;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; page?: string }> }) {
  const admin = await requireAdmin();
  const { q, role, page: pageParam } = await searchParams;
  const roleFilter = ROLES.find((r) => r === role);
  const where = {
    ...(q && { OR: [{ email: { contains: q.slice(0, 100) } }, { name: { contains: q.slice(0, 100) } }] }),
    ...(roleFilter && { role: roleFilter }),
  };
  const total = await db.user.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam) || 1));
  const users = await db.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE,
    // Explicit select: never send password hashes anywhere near the UI.
    select: { id: true, name: true, email: true, role: true, status: true, createdAt: true, store: { select: { name: true } }, _count: { select: { orders: true } } },
  });

  return (
    <>
      <PageHeader title="Users" description="Manage roles and access. Role changes sign the user out of all sessions." />
      <AdminSearch
        q={q}
        placeholder="Search name or email"
        extra={
          <select name="role" defaultValue={roleFilter ?? ""} aria-label="Filter by role" className="h-10 rounded-[var(--r-inner)] border border-field bg-surface px-3 text-sm">
            <option value="">All roles</option>
            {ROLES.map((r) => <option key={r} value={r}>{r.charAt(0) + r.slice(1).toLowerCase()}</option>)}
          </select>
        }
      />
      <Card flush className="overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Orders</th><th>Joined</th><th className="text-right">Actions</th></tr></thead>
          <tbody>
            {users.map((u) => {
              const self = u.id === admin.id;
              return (
                <tr key={u.id}>
                  <td>
                    <p className="font-medium">{u.name} {self && <span className="text-xs text-muted">(you)</span>}</p>
                    <p className="text-xs text-muted">{u.email}{u.store && ` · ${u.store.name}`}</p>
                  </td>
                  <td><StatusBadge status={u.role} /></td>
                  <td><StatusBadge status={u.status} /></td>
                  <td>{u._count.orders}</td>
                  <td className="text-muted">{formatDate(u.createdAt)}</td>
                  <td>
                    {!self && (
                      <div className="flex justify-end gap-2">
                        <form action={setUserRole} className="flex gap-1">
                          <input type="hidden" name="id" value={u.id} />
                          <select name="role" defaultValue={u.role} aria-label="Role" className="h-8 rounded-[7px] border border-field bg-surface px-2 text-xs">
                            {ROLES.map((r) => <option key={r} value={r}>{r.charAt(0) + r.slice(1).toLowerCase()}</option>)}
                          </select>
                          <SubmitButton size="sm" variant="secondary">Set</SubmitButton>
                        </form>
                        <form action={setUserStatus}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="status" value={u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
                          <SubmitButton size="sm" variant={u.status === "ACTIVE" ? "danger" : "secondary"}>
                            {u.status === "ACTIVE" ? "Suspend" : "Restore"}
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <Pagination page={page} totalPages={totalPages} params={{ q, role: roleFilter }} />
    </>
  );
}
