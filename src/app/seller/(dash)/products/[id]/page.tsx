import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireSeller } from "@/lib/auth";
import { updateProduct } from "@/app/actions/seller";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { storeId } = await requireSeller();
  const { id } = await params;
  const [product, categories] = await Promise.all([
    db.product.findFirst({ where: { id, storeId } }),
    db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) notFound();
  return (
    <>
      <PageHeader title="Edit product" description={product.title} />
      <ProductForm action={updateProduct} categories={categories} product={product} />
    </>
  );
}
