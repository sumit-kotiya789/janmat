import { handler, ok, readJson } from "@/lib/http";
import { loginSchema } from "@/lib/validators";
import { authenticate } from "@/lib/auth/login";
import { startSession } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`login:${ip}`, 20, 15 * 60 * 1000, "Too many sign-in attempts from this network.");
  const { email, password } = await readJson(req, loginSchema);
  const user = await authenticate(email, password, ["CREATOR"], "Staff and admins sign in at /staff/login.");
  await startSession("creator", user);
  return ok({ redirect: user.emailVerifiedAt ? "/dashboard" : "/verify-email" });
});
