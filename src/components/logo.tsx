import Link from "next/link";

export function Logo({ href = "/", suffix }: { href?: string; suffix?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2 rounded-md" aria-label="Vendora home">
      <span className="grid size-8 place-items-center rounded-[9px] bg-ink text-white">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
          <path d="M4.5 5.5 12 19l7.5-13.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="font-display text-[19px] font-semibold">vendora</span>
      {suffix && <span className="rounded-md bg-sunk px-1.5 py-0.5 text-[11px] font-semibold text-muted">{suffix}</span>}
    </Link>
  );
}
