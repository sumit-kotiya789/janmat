import { STATUS_LABEL } from "@/lib/elections/status";
import type { ElectionStatus } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const STYLES: Partial<Record<ElectionStatus, { dot: string; chip: string; pulse?: boolean }>> = {
  LIVE: { dot: "bg-live", chip: "bg-live/12 text-live ring-live/30", pulse: true },
  APPROVED: { dot: "bg-upcoming", chip: "bg-upcoming/12 text-upcoming ring-upcoming/30" },
  CLOSED: { dot: "bg-closed", chip: "bg-closed/12 text-closed ring-closed/25" },
  PENDING_REVIEW: { dot: "bg-primary", chip: "bg-primary/10 text-primary ring-primary/25", pulse: true },
  CHANGES_REQUESTED: { dot: "bg-upcoming", chip: "bg-upcoming/12 text-upcoming ring-upcoming/30" },
  REJECTED: { dot: "bg-destructive", chip: "bg-destructive/10 text-destructive ring-destructive/25" },
  SUSPENDED: { dot: "bg-destructive", chip: "bg-destructive/10 text-destructive ring-destructive/25" },
  DRAFT: { dot: "bg-muted-foreground", chip: "bg-muted text-muted-foreground ring-border" },
};

/** Status chip with a pulsing dot for live (and in-review) elections. */
export function StatusBadge({ status, className }: { status: ElectionStatus; className?: string }) {
  const s = STYLES[status] ?? STYLES.DRAFT!;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ring-1 backdrop-blur-md ring-inset",
        s.chip,
        className,
      )}
    >
      <span className="relative flex size-2" aria-hidden="true">
        {s.pulse ? (
          <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-70", s.dot)} />
        ) : null}
        <span className={cn("relative inline-flex size-2 rounded-full", s.dot)} />
      </span>
      {STATUS_LABEL[status]}
    </span>
  );
}
