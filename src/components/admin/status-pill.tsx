import { cn } from "@/lib/utils";

const TONES = {
  ok: "bg-live/12 text-live",
  warn: "bg-upcoming/15 text-upcoming",
  danger: "bg-destructive/12 text-destructive",
  info: "bg-primary/12 text-primary",
  muted: "bg-muted text-muted-foreground",
} as const;

export type Tone = keyof typeof TONES;

export function StatusPill({ tone, label, className }: { tone: Tone; label: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
