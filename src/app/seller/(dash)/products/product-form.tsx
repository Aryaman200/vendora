"use client";
import { useActionState, useState } from "react";
import Image from "next/image";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/validators";
import { ALLOWED_IMAGE_HOSTS } from "@/lib/constants";

type Product = {
  id: string; title: string; description: string; priceCents: number; compareAtCents: number | null;
  stock: number; categoryId: string | null; imageUrl: string; status: string; brand: string | null; highlights: string;
};

export function ProductForm({
  action,
  categories,
  product,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  categories: { id: string; name: string }[];
  product?: Product;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [image, setImage] = useState(product?.imageUrl ?? "");
  const e = state?.errors;
  const v = state?.values;
  const validPreview = (() => {
    try { const u = new URL(image); return u.protocol === "https:" && ALLOWED_IMAGE_HOSTS.includes(u.hostname); } catch { return false; }
  })();

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="space-y-6">
        {state?.message && <Alert tone={state.ok ? "green" : "red"}>{state.message}</Alert>}
        {product?.status === "HIDDEN" && <Alert>This product was hidden by a moderator and can’t be edited. Contact support.</Alert>}
        <Card pad={6} className="space-y-5">
          <Field label="Title" htmlFor="title" error={e?.title}>
            <Input id="title" name="title" defaultValue={v?.title ?? product?.title} required maxLength={120} />
          </Field>
          <Field label="Brand" htmlFor="brand" error={e?.brand} optional>
            <Input id="brand" name="brand" defaultValue={v?.brand ?? product?.brand ?? ""} maxLength={60} />
          </Field>
          <Field label="Highlights" htmlFor="highlights" error={e?.highlights} hint="One per line, up to 8. Shown as “About this item”.">
            <Textarea id="highlights" name="highlights" rows={4} defaultValue={v?.highlights ?? (product ? (JSON.parse(product.highlights) as string[]).join("\n") : "")} />
          </Field>
          <Field label="Description" htmlFor="description" error={e?.description}>
            <Textarea id="description" name="description" defaultValue={v?.description ?? product?.description} required rows={6} maxLength={5000} />
          </Field>
        </Card>
        <Card pad={6} className="grid gap-5 sm:grid-cols-3">
          <Field label="Price (₹, incl. GST)" htmlFor="price" error={e?.price}>
            <Input id="price" name="price" type="number" step="1" min="1" defaultValue={v?.price ?? (product ? product.priceCents / 100 : "")} required />
          </Field>
          <Field label="M.R.P. (₹)" htmlFor="compareAt" error={e?.compareAt} hint="Optional, shows the discount">
            <Input id="compareAt" name="compareAt" type="number" step="0.01" min="0" defaultValue={v?.compareAt ?? (product?.compareAtCents ? product.compareAtCents / 100 : "")} />
          </Field>
          <Field label="Stock" htmlFor="stock" error={e?.stock}>
            <Input id="stock" name="stock" type="number" min="0" step="1" defaultValue={v?.stock ?? product?.stock ?? 10} required />
          </Field>
        </Card>
        <Card pad={6} className="space-y-5">
          <Field label="Image URL" htmlFor="imageUrl" error={e?.imageUrl} hint={`HTTPS image from: ${ALLOWED_IMAGE_HOSTS.join(", ")}. Swap for S3/R2 signed uploads in production.`}>
            <Input id="imageUrl" name="imageUrl" type="url" value={image} onChange={(ev) => setImage(ev.target.value)} required placeholder="https://m.media-amazon.com/images/I/…" />
          </Field>
        </Card>
      </div>
      <div className="space-y-6">
        <Card pad={6} className="space-y-5">
          <Field label="Status" htmlFor="status">
            <Select id="status" name="status" defaultValue={v?.status ?? (product?.status === "DRAFT" ? "DRAFT" : "ACTIVE")}>
              <option value="ACTIVE">Active — visible in store</option>
              <option value="DRAFT">Draft — hidden</option>
            </Select>
          </Field>
          <Field label="Category" htmlFor="categoryId" error={e?.categoryId}>
            <Select id="categoryId" name="categoryId" defaultValue={v?.categoryId ?? product?.categoryId ?? ""}>
              <option value="">Uncategorized</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </Card>
        <Card flush className="overflow-hidden">
          <div className="relative aspect-square bg-sunk">
            {validPreview ? (
              <Image src={image} alt="Preview" fill sizes="320px" className="object-cover" />
            ) : (
              <div className="grid h-full place-items-center text-sm text-muted">Image preview</div>
            )}
          </div>
        </Card>
        <SubmitButton size="lg" className="w-full" pendingText="Saving…" disabled={product?.status === "HIDDEN"}>
          {product ? "Save changes" : "Create product"}
        </SubmitButton>
      </div>
    </form>
  );
}
