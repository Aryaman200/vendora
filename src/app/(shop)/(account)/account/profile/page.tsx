import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { ProfileForm } from "../account-forms";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser(undefined, "/account/profile");
  const profile = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { phone: true } });
  return (
    <>
      <PageHeader title="Profile" description="How sellers and delivery partners see you." />
      <Card pad={6}>
        <ProfileForm name={user.name} email={user.email} phone={profile.phone ?? ""} />
      </Card>
    </>
  );
}
