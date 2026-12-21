import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Audit log" };
const fmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export default async function AuditLog() {
  await requireAdmin();
  const logs = await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { actor: { select: { email: true } } } });
  return (
    <>
      <PageHeader title="Audit log" description="Append-only record of privileged actions. Latest 200 entries." />
      <Card flush className="overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap text-muted">{fmt.format(l.createdAt)}</td>
                <td>{l.actor?.email ?? "system"}</td>
                <td><code className="rounded bg-sunk px-1.5 py-0.5 text-xs">{l.action}</code></td>
                <td className="max-w-32 truncate font-mono text-xs text-muted">{l.target}</td>
                <td className="max-w-48 truncate font-mono text-xs text-muted">{l.meta}</td>
                <td className="font-mono text-xs text-muted">{l.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
