import { isIPv6 } from "node:net";

/**
 * Client IP for rate limiting and vote de-duplication.
 * server.mjs strips forwarding headers unless TRUST_PROXY=true, so X-Forwarded-For is either the
 * socket address (set by Next.js) or the chain from our own reverse proxy, whose right-most entry
 * is the address that proxy actually saw.
 */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (!xff) return "unknown";
  const parts = xff
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const raw = (process.env.TRUST_PROXY === "true" ? parts.at(-1) : parts[0]) ?? "unknown";
  return normalizeIp(raw);
}

/** Strips IPv4-mapped prefixes and buckets IPv6 to its /64 (one household/device typically owns a whole /64). */
export function normalizeIp(ip: string): string {
  let v = ip.trim();
  if (v.startsWith("::ffff:") && v.includes(".")) v = v.slice(7);
  if (isIPv6(v)) {
    const expanded = expandIPv6(v);
    return `${expanded.slice(0, 4).join(":")}::/64`;
  }
  return v;
}

function expandIPv6(ip: string): string[] {
  const [head, tail] = ip.split("::") as [string, string | undefined];
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const fill = tail === undefined ? [] : Array(8 - h.length - t.length).fill("0");
  return [...h, ...fill, ...t].map((p) => p.toLowerCase().padStart(4, "0"));
}
