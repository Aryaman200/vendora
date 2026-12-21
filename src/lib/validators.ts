import { z } from "zod";

import { ALLOWED_IMAGE_HOSTS } from "./constants";
export { ALLOWED_IMAGE_HOSTS };

const email = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
const password = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Too long")
  .regex(/[a-zA-Z]/, "Include a letter")
  .regex(/[0-9]/, "Include a number");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(128),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(80),
    email,
    password,
    accountType: z.enum(["BUYER", "SELLER"]),
    storeName: z.string().trim().max(60).optional(),
  })
  .refine((v) => v.accountType === "BUYER" || (v.storeName && v.storeName.length >= 2), {
    message: "Store name is required for seller accounts",
    path: ["storeName"],
  });

const money = z.coerce
  .number({ error: "Enter a number" })
  .nonnegative()
  .max(1_000_000)
  .transform((v) => Math.round(v * 100));

export const productSchema = z.object({
  title: z.string().trim().min(3, "Title is too short").max(120),
  description: z.string().trim().min(10, "Add a longer description").max(5000),
  price: money.refine((c) => c >= 100, "Minimum price is ₹1"),
  compareAt: z
    .union([z.literal(""), money])
    .optional()
    .transform((v) => (v === "" || v === undefined || v === 0 ? null : v)),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  categoryId: z.string().cuid("Choose a category from the list").or(z.literal("")).optional().transform((v) => v || null),
  brand: z.string().trim().max(60).optional().transform((v) => v || null),
  highlights: z
    .string()
    .max(3000)
    .optional()
    .transform((v) => JSON.stringify((v ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8))),
  imageUrl: z
    .string()
    .trim()
    .url("Enter a valid URL")
    .refine((u) => {
      try {
        const url = new URL(u);
        return url.protocol === "https:" && ALLOWED_IMAGE_HOSTS.includes(url.hostname);
      } catch {
        return false;
      }
    }, `Image must be https and hosted on: ${ALLOWED_IMAGE_HOSTS.join(", ")}`),
  status: z.enum(["DRAFT", "ACTIVE"]),
});

const indianPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a 10-digit mobile number");

export const checkoutSchema = z.object({
  shipName: z.string().trim().min(2, "Enter the recipient’s name").max(80),
  shipPhone: indianPhone,
  shipLine1: z.string().trim().min(5, "Enter house number and street").max(160),
  shipCity: z.string().trim().min(2, "Enter a city").max(60),
  shipState: z.string().trim().min(2, "Choose a state").max(60),
  shipPostal: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code"),
});

export const storeSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500),
});

export const categorySchema = z.object({ name: z.string().trim().min(2).max(40) });

export const productQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: z.string().max(60).optional().catch(undefined),
  sort: z.enum(["popular", "new", "price-asc", "price-desc", "rating", "discount"]).optional().catch(undefined),
  rating: z.coerce.number().min(1).max(5).optional().catch(undefined),
  brand: z.string().trim().max(60).optional().catch(undefined),
  sub: z.string().trim().max(60).optional().catch(undefined),
  min: z.coerce.number().nonnegative().optional().catch(undefined),
  max: z.coerce.number().nonnegative().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
});

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[] | undefined>;
  /** Echoed (non-secret) input so forms keep their values after a failed submit. */
  values?: Record<string, string>;
} | undefined;

export function formValues(formData: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of formData) if (typeof v === "string" && !/password|^\$ACTION/i.test(k)) out[k] = v.slice(0, 5000);
  return out;
}

export function fieldErrors(error: z.ZodError, formData?: FormData): FormState {
  return { ok: false, errors: error.flatten().fieldErrors as Record<string, string[]>, values: formData && formValues(formData) };
}

export const reviewSchema = z.object({
  productId: z.string().cuid(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(3, "Add a short title").max(80),
  body: z.string().trim().min(10, "Tell others a little more").max(2000),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.union([z.literal(""), indianPhone]).optional().transform((v) => v || null),
});

export const addressSchema = z.object({
  id: z.string().cuid().optional().or(z.literal("").transform(() => undefined)),
  label: z.enum(["Home", "Work", "Other"]).catch("Home"),
  shipName: z.string().trim().min(2, "Enter the recipient’s name").max(80),
  shipPhone: indianPhone,
  shipLine1: z.string().trim().min(5, "Enter house number and street").max(160),
  shipLine2: z.string().trim().max(160).optional().transform((v) => v || null),
  shipCity: z.string().trim().min(2, "Enter a city").max(60),
  shipState: z.string().trim().min(2, "Choose a state").max(60),
  shipPostal: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code"),
  makeDefault: z.literal("on").optional(),
});

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "Enter your current password").max(128),
    next: password,
    confirm: z.string().max(128),
  })
  .refine((v) => v.next === v.confirm, { message: "Passwords don’t match", path: ["confirm"] })
  .refine((v) => v.next !== v.current, { message: "Choose a password you haven’t used here", path: ["next"] });
