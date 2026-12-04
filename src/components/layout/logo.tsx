import Link from "next/link";
import { cn } from "@/lib/utils";
import { SITE_NAME } from "@/lib/constants";

export function InkDrop({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-7", className)}>
      <path d="M12 1.8c0 0-7.4 8.3-7.4 13.4a7.4 7.4 0 0 0 14.8 0C19.4 10.1 12 1.8 12 1.8Z" fill="var(--primary)" />
      <path
        d="M8.6 15.2l2.4 2.4 4.6-4.8"
        fill="none"
        stroke="var(--marigold)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ href = "/", className, suffix }: { href?: string; className?: string; suffix?: string }) {
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-2 rounded-md", className)}
      aria-label={`${SITE_NAME} home`}
    >
      <InkDrop className="transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12" />
      <span className="font-stencil text-[1.65rem] leading-none tracking-wide">{SITE_NAME}</span>
      {suffix ? (
        <span className="bg-secondary text-secondary-foreground rounded-md px-1.5 py-0.5 text-xs font-semibold">
          {suffix}
        </span>
      ) : null}
    </Link>
  );
}
