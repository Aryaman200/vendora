import { db } from "@/lib/db";
import { requireSeller } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { StoreForm } from "./store-form";

export const metadata = { title: "Store settings" };

export default async function StoreSettings() {
  const { storeId } = await requireSeller();
  const store = await db.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true, description: true } });
  return (
    <>
      <PageHeader title="Store settings" description="How your store appears to customers." />
      <StoreForm store={store} />
    </>
  );
}
