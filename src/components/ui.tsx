import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "brand";
type Size = "sm" | "md" | "lg";

/**
 * Buttons change colour on hover — never size, position or border width — so nothing shifts.
 * Radius = --r-inner, which makes any button placed at a surface's padding inset concentric with it.
 */
export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[var(--r-inner)] font-semibold cursor-pointer",
    "transition-[background-color,color,border-color,box-shadow] duration-150 ease-out",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress",
    {
      primary: "bg-ink text-white hover:bg-ink-2 active:bg-black",
      brand: "bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700",
      secondary: "border border-line-strong bg-surface text-ink hover:bg-sunk active:bg-line/60",
      ghost: "text-ink-2 hover:bg-sunk hover:text-ink active:bg-line/60",
      danger: "border border-red-200 bg-surface text-red-700 hover:bg-red-50 active:bg-red-100",
    }[variant],
    { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-[15px]" }[size],
    className,
  );
}

export function Button({ variant, size, className, ...props }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

const fieldBase =
  "block w-full rounded-[var(--r-inner)] border border-field bg-surface px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted transition-[border-color,box-shadow] duration-150 hover:border-ink-2 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/15 aria-[invalid=true]:border-red-500";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldBase, className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(fieldBase, "min-h-28 leading-relaxed", className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(fieldBase, "cursor-pointer pr-9", className)} {...props} />;
}

export function Field({ label, htmlFor, error, hint, children, optional }: { label: string; htmlFor: string; error?: string[]; hint?: string; optional?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-baseline justify-between text-sm font-medium text-ink">
        {label}
        {optional && <span className="text-xs font-normal text-muted">Optional</span>}
      </label>
      {children}
      {error?.length ? (
        <p id={`${htmlFor}-error`} className="text-[13px] text-red-700">{error[0]}</p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Padded surface. Outer radius is derived from padding so nested controls are concentric. */
export function Card({ pad = 5, flush, className, ...props }: ComponentProps<"div"> & { pad?: 2 | 3 | 4 | 5 | 6 | 8; flush?: boolean }) {
  return <div className={cn(flush ? "surface-flush" : ["surface", `pad-${pad}`], className)} {...props} />;
}

const tones = {
  neutral: "bg-sunk text-ink-2",
  green: "bg-emerald-50 text-emerald-800",
  amber: "bg-amber-50 text-amber-800",
  red: "bg-red-50 text-red-800",
  blue: "bg-sky-50 text-sky-800",
  brand: "bg-brand-50 text-brand-700",
  ink: "bg-ink text-white",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold", tones[tone], className)} {...props} />;
}

const statusTone: Record<string, Tone> = {
  ACTIVE: "green", PAID: "blue", DELIVERED: "green", SHIPPED: "ink", PROCESSING: "amber", PENDING: "amber",
  DRAFT: "neutral", HIDDEN: "red", CANCELLED: "red", SUSPENDED: "red", ADMIN: "brand", SELLER: "blue", BUYER: "neutral",
  CAPTURED: "green", FAILED: "red", CREATED: "amber",
};
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone[status] ?? "neutral"}>{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-semibold leading-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-[22px] font-semibold leading-tight">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, description, action, icon, as: Heading = "p" }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode; as?: "h1" | "h2" | "p" }) {
  return (
    <div className="surface pad-8 flex flex-col items-center text-center">
      {icon && <div className="mb-4 grid size-12 place-items-center rounded-full bg-sunk text-muted">{icon}</div>}
      <Heading className="font-display text-lg font-semibold">{title}</Heading>
      {description && <p className="mt-1 max-w-sm text-[15px] text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "red", children }: { tone?: "red" | "green" | "neutral"; children: ReactNode }) {
  return (
    <div
      role={tone === "red" ? "alert" : "status"}
      className={cn(
        "rounded-[var(--r-inner)] border px-4 py-3 text-sm",
        tone === "red" && "border-red-200 bg-red-50 text-red-800",
        tone === "green" && "border-emerald-200 bg-emerald-50 text-emerald-900",
        tone === "neutral" && "border-line bg-sunk text-ink-2",
      )}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[var(--r-inner)] bg-line/60", className)} />;
}

const STAR_PATH = "m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.6Z";

/** Five filled stars as one SVG row, so partial ratings clip cleanly (no font glyphs). */
function StarRow({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size * 5} height={size} viewBox="0 0 120 24" className={className} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={STAR_PATH} transform={`translate(${i * 24} 0)`} fill="currentColor" />)}
    </svg>
  );
}

export function Stars({ rating, count, size = 13 }: { rating: number; count?: number; size?: number }) {
  const pct = Math.max(0, Math.min(100, (rating / 5) * 100));
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted" aria-label={`Rated ${rating.toFixed(1)} out of 5${count ? ` from ${count.toLocaleString("en-IN")} ratings` : ""}`}>
      <span className="relative inline-block shrink-0" style={{ width: size * 5, height: size }} aria-hidden>
        <StarRow size={size} className="absolute inset-0 text-line-strong" />
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${pct}%` }}>
          <StarRow size={size} className="text-star" />
        </span>
      </span>
      <span className="tabular font-medium text-ink-2">{rating.toFixed(1)}</span>
      {count !== undefined && <span className="tabular">({count.toLocaleString("en-IN")})</span>}
    </span>
  );
}

export function StarShape({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <path d={STAR_PATH} fill="currentColor" />
    </svg>
  );
}
