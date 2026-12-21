import { db } from "@/lib/db";
import { createProduct } from "@/app/actions/seller";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export const metadata = { title: "New product" };

export default async function NewProduct() {
  const categories = await db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader title="New product" description="Add a product to your catalog." />
      <ProductForm action={createProduct} categories={categories} />
    </>
  );
}
