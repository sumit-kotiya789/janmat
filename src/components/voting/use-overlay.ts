"use client";

import { useEffect, useRef } from "react";
import { onLenis } from "@/components/animation/smooth-scroll";

/**
 * Modal behaviour for custom (animated) overlays: Esc closes, Tab stays inside, page scroll is locked,
 * focus moves in on open and returns to the opener on close.
 */
export function useOverlay<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const root = ref.current;
    const focusables = () =>
      Array.from(
        root?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]):not([tabindex="-1"]),textarea,select,[tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    requestAnimationFrame(() => (root?.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0])?.focus());

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      } else if (e.key === "Tab") {
        const list = focusables();
        if (!list.length) return;
        const first = list[0]!;
        const last = list.at(-1)!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    let lenis: { stop(): void; start(): void } | null = null;
    const off = onLenis((l) => {
      lenis = l;
      l.stop();
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prevOverflow;
      off();
      (lenis as { start(): void } | null)?.start();
      opener?.focus?.();
    };
  }, [open]);

  return ref;
}
