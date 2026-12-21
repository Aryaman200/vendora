import Image from "next/image";
import { Logo } from "@/components/logo";
import { db } from "@/lib/db";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const picks = await db.product.findMany({
    where: { status: "ACTIVE", salesRank: { lte: 2 } },
    orderBy: { salesRank: "asc" },
    take: 6,
    select: { id: true, imageUrl: true },
  });
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm animate-rise">{children}</div>
        </div>
      </div>
      <div className="hidden flex-col justify-between bg-ink p-10 text-white lg:flex">
        <div className="grid grid-cols-3 gap-3">
          {picks.map((p) => (
            <div key={p.id} className="relative aspect-square overflow-hidden rounded-[var(--r-inner)] bg-white">
              <Image src={p.imageUrl} alt="" fill sizes="15vw" className="object-contain p-4" />
            </div>
          ))}
        </div>
        <div>
          <p className="font-display text-[34px] font-semibold leading-tight">One account for shopping, selling and tracking every order.</p>
          <p className="mt-3 text-white/70">Your cart, wishlist and recommendations follow you across devices.</p>
        </div>
      </div>
    </div>
  );
}
