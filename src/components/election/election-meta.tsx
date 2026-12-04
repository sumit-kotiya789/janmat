"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { formatDateTime } from "@/lib/utils";

/** Shows the schedule in the viewer's own time zone, falling back to the election's zone during SSR.
 * Node and browsers ship different ICU data ("GMT+0" vs "GMT"), hence suppressHydrationWarning. */
export function ElectionSchedule({ startAt, endAt, timezone }: { startAt: string; endAt: string; timezone: string }) {
  const [tz, setTz] = useState(timezone);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the viewer's zone is only known in the browser
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || timezone);
  }, [timezone]);
  return (
    <p className="text-muted-foreground inline-flex items-center gap-2 text-sm">
      <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
      <span>
        <time dateTime={startAt} suppressHydrationWarning>
          {formatDateTime(startAt, tz)}
        </time>{" "}
        →{" "}
        <time dateTime={endAt} suppressHydrationWarning>
          {formatDateTime(endAt, tz)}
        </time>
      </span>
    </p>
  );
}
