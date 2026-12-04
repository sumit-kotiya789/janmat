"use client";

import { useSyncExternalStore } from "react";
import { ElectionWizard } from "@/components/creator/election-wizard";
import { emptyWizard } from "@/components/creator/wizard-model";
import { browserTimeZone } from "@/lib/time";

const noop = () => () => {};

/** Defaults depend on the browser's time zone, so render the wizard on the client only. */
export function NewElectionWizard() {
  const tz = useSyncExternalStore(noop, browserTimeZone, () => null);
  if (!tz) return <div className="bg-muted/50 h-[60vh] animate-pulse rounded-3xl" aria-busy="true" />;
  return <ElectionWizard mode="creator" initial={emptyWizard(tz)} />;
}
