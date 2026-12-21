"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession, getCurrentUser, getDummyHash, hashPassword, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { fieldErrors, formValues, loginSchema, registerSchema, type FormState } from "@/lib/validators";
import { safeRedirectPath, slugify } from "@/lib/utils";
import { audit } from "@/lib/audit";
import { mergeGuestCart } from "@/lib/cart";
import { getVisitorId } from "@/lib/events";

const GENERIC_LOGIN_ERROR = "Incorrect email or password.";

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const limited = await rateLimit("login", 10, 15 * 60_000);
  if (!limited.ok) return { ok: false, message: `Too many attempts. Try again in ${Math.ceil(limited.retryAfter / 60)} min.` };

  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  // Per-account limit as well, so guessing one password from many IPs is slowed too.
  const perAccount = await rateLimit(`login-account:${parsed.data.email.toLowerCase()}`, 20, 15 * 60_000, { global: true });
  if (!perAccount.ok) return { ok: false, message: `Too many attempts on this account. Try again in ${Math.ceil(perAccount.retryAfter / 60)} min.` };

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  // Always run bcrypt so response time doesn't reveal whether the account exists.
  const valid = await verifyPassword(parsed.data.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) return { ok: false, message: GENERIC_LOGIN_ERROR, values: formValues(formData) };
  if (user.status !== "ACTIVE") return { ok: false, message: "This account has been suspended. Contact support." };

  await destroySession(); // drop any earlier session on this browser before issuing a new one
  await createSession(user.id);
  await mergeGuestCart(user.id);
  await claimVisitorHistory(user.id);
  const fallback = user.role === "ADMIN" ? "/admin" : user.role === "SELLER" ? "/seller" : "/";
  redirect(safeRedirectPath(formData.get("next"), fallback));
}

export async function register(_: FormState, formData: FormData): Promise<FormState> {
  const limited = await rateLimit("register", 5, 60 * 60_000);
  if (!limited.ok) return { ok: false, message: "Too many sign-ups from this network. Try again later." };

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error, formData);
  const { name, email, password, accountType, storeName } = parsed.data;

  const exists = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) return { ok: false, errors: { email: ["An account with this email already exists"] }, values: formValues(formData) };

  const passwordHash = await hashPassword(password);
  const user = await db.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: accountType, // only BUYER or SELLER can be self-assigned; ADMIN is granted by an admin
      store:
        accountType === "SELLER" && storeName
          ? { create: { name: storeName, slug: `${slugify(storeName)}-${Math.random().toString(36).slice(2, 6)}` } }
          : undefined,
    },
  });
  await audit(user.id, "user.register", user.id, { role: accountType });
  await createSession(user.id);
  await mergeGuestCart(user.id);
  await claimVisitorHistory(user.id);
  redirect(accountType === "SELLER" ? "/seller" : safeRedirectPath(formData.get("next"), "/"));
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function logoutEverywhere() {
  const user = await getCurrentUser();
  if (user) {
    await db.session.deleteMany({ where: { userId: user.id } });
    await audit(user.id, "user.logout_all", user.id);
  }
  await destroySession();
  redirect("/login");
}

/** Attach anonymous browsing history to the account so recommendations carry over. */
async function claimVisitorHistory(userId: string) {
  const visitorId = await getVisitorId();
  if (visitorId) await db.productEvent.updateMany({ where: { visitorId, userId: null }, data: { userId, visitorId: null } });
}
