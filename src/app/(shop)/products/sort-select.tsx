"use client";

/** Applies the sort as soon as it changes; the surrounding GET form still works without JS. */
export function SortSelect({ defaultValue, options }: { defaultValue: string; options: [string, string][] }) {
  return (
    <select
      id="sort"
      name="sort"
      defaultValue={defaultValue}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="h-10 cursor-pointer rounded-[var(--r-inner)] border border-field bg-surface px-3 text-sm font-medium hover:border-ink-2 focus:border-brand-500 focus:outline-none"
    >
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
