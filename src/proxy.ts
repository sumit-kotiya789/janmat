import { NextResponse, type NextRequest } from "next/server";
import { CSRF_COOKIE, CSRF_HEADER, SATELLITE_TILES, VOTER_COOKIE } from "@/lib/constants";
import { issueVoterToken, verifyVoterToken } from "@/lib/voting/voter-token";
import { checkCsrf } from "@/lib/csrf";

const isDev = process.env.NODE_ENV !== "production";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// Endpoints authenticated by something other than a browser session.
const CSRF_EXEMPT = ["/api/cron/tick"];
// The seat map's imagery host (MapLibre fetches tiles, then draws them as images).
const TILES = URL.canParse(SATELLITE_TILES) ? ` ${new URL(SATELLITE_TILES).origin}` : "";

function buildCsp(nonce: string, embeddable: boolean) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes are required by the animation libraries (Framer Motion, GSAP, Recharts).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${TILES}`,
    "font-src 'self' data:",
    `connect-src 'self'${TILES}${isDev ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    embeddable ? "frame-ancestors *" : "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const csrfCookie = request.cookies.get(CSRF_COOKIE)?.value;

  if (isApi && MUTATING.has(request.method) && !CSRF_EXEMPT.includes(pathname)) {
    const result = checkCsrf({
      cookieToken: csrfCookie,
      headerToken: request.headers.get(CSRF_HEADER),
      origin: request.headers.get("origin"),
      host:
        (process.env.TRUST_PROXY === "true" ? request.headers.get("x-forwarded-host") : null) ??
        request.headers.get("host"),
      appUrl: process.env.APP_URL,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: "Your session security check failed. Refresh the page and try again." },
        { status: 403 },
      );
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-pathname", pathname);
  const csp = buildCsp(nonce, pathname.startsWith("/embed/"));
  if (!isApi) requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (!isApi) response.headers.set("Content-Security-Policy", csp);

  const secure = !isDev;
  if (!csrfCookie) {
    response.cookies.set(CSRF_COOKIE, crypto.randomUUID().replaceAll("-", ""), {
      httpOnly: false, // double-submit token: the client reads it and echoes it in a header
      sameSite: "lax",
      secure,
      path: "/",
    });
  }

  // Issue the anonymous voter cookie on first page visit (never on API calls).
  if (!isApi && !verifyVoterToken(request.cookies.get(VOTER_COOKIE)?.value)) {
    response.cookies.set(VOTER_COOKIE, issueVoterToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|uploads/|favicon.ico|icon|robots.txt).*)",
    },
  ],
};
