"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Closes header <details> menus on outside click, Escape, and navigation. */
export function MenuDismiss() {
  const pathname = usePathname();
  useEffect(() => {
    document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]").forEach((d) => d.removeAttribute("open"));
  }, [pathname]);
  useEffect(() => {
    const close = (except?: Node | null) =>
      document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]").forEach((d) => {
        if (!except || !d.contains(except)) d.removeAttribute("open");
      });
    const onClick = (e: MouseEvent) => close(e.target as Node);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const open = document.querySelector<HTMLDetailsElement>("details[data-menu][open]");
      if (open) {
        open.removeAttribute("open");
        open.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}
