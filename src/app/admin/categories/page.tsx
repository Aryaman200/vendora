import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { createCategory, deleteCategory } from "@/app/actions/admin";
import { Card, Input, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export const metadata = { title: "Categories" };

export default async function AdminCategories() {
  await requireAdmin();
  const categories = await db.category.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } });
  return (
    <>
      <PageHeader title="Categories" description="Organise the catalog. Deleting a category leaves its products uncategorized." />
      <form action={createCategory} className="mb-6 flex max-w-md gap-2">
        <Input name="name" placeholder="New category name" aria-label="New category name" required minLength={2} maxLength={40} />
        <SubmitButton>Add</SubmitButton>
      </form>
      <Card flush className="max-w-2xl overflow-hidden">
        <table className="table-base">
          <thead><tr><th>Name</th><th>Slug</th><th>Products</th><th /></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td className="font-medium">{c.name}</td>
                <td className="font-mono text-xs text-muted">{c.slug}</td>
                <td>{c._count.products}</td>
                <td className="text-right">
                  <form action={deleteCategory}>
                    <input type="hidden" name="id" value={c.id} />
                    <SubmitButton size="sm" variant="ghost" className="text-red-600 hover:bg-red-50">Delete</SubmitButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
