"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";

let instance: Lenis | null = null;
const listeners = new Set<(l: Lenis) => void>();

/** Subscribe to the Lenis instance (e.g. to drive GSAP ScrollTrigger). Returns an unsubscribe fn. */
export function onLenis(cb: (l: Lenis) => void) {
  if (instance) cb(instance);
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Lenis smooth scrolling, loaded lazily and skipped entirely for prefers-reduced-motion. */
export function SmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let lenis: Lenis | null = null;
    import("lenis").then(({ default: LenisCtor }) => {
      if (cancelled) return;
      lenis = new LenisCtor({ autoRaf: true, anchors: true, lerp: 0.11 });
      instance = lenis;
      listeners.forEach((cb) => cb(lenis!));
    });
    return () => {
      cancelled = true;
      lenis?.destroy();
      instance = null;
    };
  }, []);

  useEffect(() => {
    instance?.scrollTo(0, { immediate: true });
  }, [pathname]);

  return null;
}
