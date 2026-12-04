// Timezone helpers built on Intl only (no date library).

/** Offset (ms) of `timeZone` from UTC at the instant `ts`. */
export function tzOffsetMs(ts: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ts));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** "2026-03-14T09:30" wall-clock in `timeZone` → UTC Date. Handles DST transitions. */
export function zonedLocalToUtc(local: string, timeZone: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return new Date(NaN);
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = tzOffsetMs(guess, timeZone);
  let utc = guess - first;
  const second = tzOffsetMs(utc, timeZone);
  if (second !== first) utc = guess - second;
  return new Date(utc);
}

/** UTC Date → "YYYY-MM-DDTHH:mm" wall-clock in `timeZone` (for <input type="datetime-local">). */
export function utcToZonedLocal(date: Date | string, timeZone: string): string {
  const ts = new Date(date).getTime();
  if (Number.isNaN(ts)) return "";
  const shifted = new Date(ts + tzOffsetMs(ts, timeZone));
  return shifted.toISOString().slice(0, 16);
}

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}
