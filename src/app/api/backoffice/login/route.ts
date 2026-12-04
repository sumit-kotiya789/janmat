import { handler, HttpError, ok, readJson } from "@/lib/http";
import { backofficeLoginSchema } from "@/lib/validators";
import { authenticate } from "@/lib/auth/login";
import { startSession } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { audit } from "@/lib/audit";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`bo-login:${ip}`, 10, 15 * 60 * 1000, "Too many sign-in attempts from this network.");
  const { email, password, panel } = await readJson(req, backofficeLoginSchema);
  const allowed = panel === "admin" ? (["ADMIN"] as const) : (["STAFF", "ADMIN"] as const);
  try {
    const user = await authenticate(
      email,
      password,
      allowed,
      panel === "admin" ? "This account can't open the admin panel." : "Organisers sign in at /login.",
    );
    await startSession("staff", user);
    await audit({ actor: user, action: `auth.${panel}_login`, entityType: "User", entityId: user.id, ip });
    return ok({ redirect: panel === "admin" ? "/admin" : "/staff/queue" });
  } catch (err) {
    if (err instanceof HttpError) {
      await audit({ action: `auth.${panel}_login_failed`, entityType: "User", metadata: { status: err.status }, ip });
    }
    throw err;
  }
});
