import { timingSafeEqual } from "node:crypto";

type CsrfInput = {
  cookieToken: string | undefined;
  headerToken: string | null;
  origin: string | null;
  host: string | null;
  appUrl: string | undefined;
};

/**
 * Double-submit cookie check plus an Origin check.
 * A cross-site attacker can neither read our cookie nor set a custom header without CORS approval.
 */
export function checkCsrf({ cookieToken, headerToken, origin, host, appUrl }: CsrfInput): {
  ok: boolean;
  reason?: string;
} {
  if (!cookieToken || !headerToken) return { ok: false, reason: "missing token" };
  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "token mismatch" };

  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return { ok: false, reason: "bad origin" };
    }
    const allowed = new Set<string>();
    if (host) allowed.add(host);
    if (appUrl) {
      try {
        allowed.add(new URL(appUrl).host);
      } catch {
        /* ignore malformed APP_URL */
      }
    }
    if (!allowed.has(originHost)) return { ok: false, reason: "cross-origin" };
  }
  return { ok: true };
}
