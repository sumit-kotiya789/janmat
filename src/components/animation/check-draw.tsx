"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Circle + tick that draw themselves (pathLength). Static when reduced motion is on (MotionConfig). */
export function CheckDraw({ className, color = "var(--live)" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 52 52" className={cn("size-16", className)} aria-hidden="true">
      <motion.circle
        cx="26"
        cy="26"
        r="23"
        fill="none"
        stroke={color}
        strokeWidth="3"
        initial={{ pathLength: 0, opacity: 0.3 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.6, ease: "easeInOut" }}
      />
      <motion.path
        d="M15 27l7.5 7.5L38 19"
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.45, delay: 0.5, ease: "easeOut" }}
      />
    </svg>
  );
}
