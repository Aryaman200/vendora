import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="container-x pt-10">
      <Skeleton className="h-9 w-64" />
      <div className="mt-14 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5]" />)}
      </div>
    </div>
  );
}
