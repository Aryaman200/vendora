import { SearchIcon } from "@/components/icons";

export function AdminSearch({ q, placeholder, extra }: { q?: string; placeholder: string; extra?: React.ReactNode }) {
  return (
    <form className="mb-4 flex flex-wrap gap-2" role="search">
      <div className="relative w-full max-w-sm">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width={16} height={16} />
        <input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} className="h-10 w-full rounded-[var(--r-inner)] border border-field bg-surface pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none" />
      </div>
      {extra}
    </form>
  );
}
