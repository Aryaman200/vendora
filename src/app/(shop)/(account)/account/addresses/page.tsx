import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AddressBook } from "./address-book";

export const metadata: Metadata = { title: "Addresses" };

export default async function AddressesPage() {
  const user = await requireUser(undefined, "/account/addresses");
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, label: true, name: true, phone: true, line1: true, line2: true, city: true, state: true, postal: true, isDefault: true },
  });
  return (
    <>
      <PageHeader title="Addresses" description={`Your default address is pre-selected at checkout. You can save up to 10 (${addresses.length} saved).`} />
      <AddressBook addresses={addresses} />
    </>
  );
}
