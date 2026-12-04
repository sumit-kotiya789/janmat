"use client";

import { useRouter } from "next/navigation";
import { Countdown } from "@/components/election/countdown";
import type { ElectionStatus } from "@/lib/rbac";

/** Counts to opening (upcoming) or closing (live), then refreshes so the page flips state. */
export function ElectionCountdown({
  status,
  startAt,
  endAt,
}: {
  status: ElectionStatus;
  startAt: string;
  endAt: string;
}) {
  const router = useRouter();
  if (status !== "LIVE" && status !== "APPROVED") return null;
  return (
    <Countdown
      target={status === "LIVE" ? endAt : startAt}
      label={status === "LIVE" ? "Voting closes in" : "Voting opens in"}
      onDone={() => setTimeout(() => router.refresh(), 1200)}
      className="text-white [&_.text-muted-foreground]:text-white/60"
    />
  );
}
