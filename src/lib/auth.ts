import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { isSecureRequest } from "./http";
import type { Role } from "./utils";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const SESSION_REFRESH_MS = 1000 * 60 * 60 * 24; // extend at most once per day
export const SESSION_COOKIE = "vendora_session";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
// Used to equalise timing when the user does not exist (prevents user enumeration).
let dummyHash: string | undefined;
export const getDummyHash = async () => (dummyHash ??= await bcrypt.hash("timing-equaliser", 12));

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await db.$transaction([
    db.session.create({ data: { id: hashToken(token), userId, expiresAt, userAgent: ua } }),
    db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } }),
  ]);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: await isSecureRequest(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

export type SessionUser = { id: string; email: string; name: string; role: Role; storeId: string | null };

export const sessionIdFromToken = hashToken;

/** Resolves the current user once per request (React cache). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const id = hashToken(token);
  const session = await db.session.findUnique({
    where: { id },
    include: { user: { select: { id: true, email: true, name: true, role: true, status: true, store: { select: { id: true } } } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now() || session.user.status !== "ACTIVE") {
    await db.session.delete({ where: { id } }).catch(() => {});
    return null;
  }
  // Sliding expiration (DB side; cookie is refreshed on next login).
  if (session.expiresAt.getTime() - Date.now() < SESSION_TTL_MS - SESSION_REFRESH_MS) {
    await db.session.update({ where: { id }, data: { expiresAt: new Date(Date.now() + SESSION_TTL_MS) } }).catch(() => {});
  }
  const u = session.user;
  return { id: u.id, email: u.email, name: u.name, role: u.role as Role, storeId: u.store?.id ?? null };
});

/** Authorization guard for pages and server actions. Never trust the client or middleware alone. */
export async function requireUser(roles?: Role[], nextPath?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""}`);
  if (roles && !roles.includes(user.role)) redirect("/?denied=1");
  return user;
}

export async function requireSeller() {
  const user = await requireUser(["SELLER", "ADMIN"], "/seller");
  if (!user.storeId) redirect("/seller/onboarding");
  return user as SessionUser & { storeId: string };
}

export const requireAdmin = () => requireUser(["ADMIN"], "/admin");
