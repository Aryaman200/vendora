import type { Metadata } from "next";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { requireUser, SESSION_COOKIE, sessionIdFromToken } from "@/lib/auth";
import { describeDevice, formatDate } from "@/lib/utils";
import { logoutEverywhere } from "@/app/actions/auth";
import { revokeSession } from "@/app/actions/account";
import { Badge, Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { PasswordForm } from "../account-forms";

export const metadata: Metadata = { title: "Login & security" };

export default async function SecurityPage() {
  const user = await requireUser(undefined, "/account/security");
  const currentId = sessionIdFromToken((await cookies()).get(SESSION_COOKIE)?.value ?? "");
  const [row, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordChangedAt: true, lastLoginAt: true, createdAt: true } }),
    db.session.findMany({ where: { userId: user.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
  ]);
  const ordered = [...sessions.filter((s) => s.id === currentId), ...sessions.filter((s) => s.id !== currentId)];
  return (
    <>
      <PageHeader title="Login & security" description="Keep your account yours." />
      <div className="space-y-5">
        <Card pad={6}>
          <h2 className="font-display text-lg font-semibold">Password</h2>
          <p className="mb-5 mt-1 text-sm text-muted">
            {row.passwordChangedAt ? `Last changed ${formatDate(row.passwordChangedAt)}.` : `Set when you joined on ${formatDate(row.createdAt)}.`} Changing it signs out every other device.
          </p>
          <PasswordForm />
        </Card>

        <Card pad={6}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Where you’re signed in</h2>
              <p className="mt-1 text-sm text-muted">Sign out any device you don’t recognise, then change your password.</p>
            </div>
            {sessions.length > 1 && (
              <form action={logoutEverywhere}>
                <SubmitButton variant="danger" size="sm">Sign out everywhere</SubmitButton>
              </form>
            )}
          </div>
          <ul className="mt-4 divide-y divide-line text-sm">
            {ordered.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    {describeDevice(s.userAgent)}
                    {s.id === currentId && <Badge tone="green">This device</Badge>}
                  </span>
                  <span className="block text-muted">Signed in {formatDate(s.createdAt)} · expires {formatDate(s.expiresAt)}</span>
                </span>
                {s.id !== currentId && (
                  <form action={revokeSession}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton variant="secondary" size="sm">Sign out</SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
