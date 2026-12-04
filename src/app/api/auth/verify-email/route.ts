import { handler, ok, readJson } from "@/lib/http";
import { verifyEmailSchema } from "@/lib/validators";
import { verifyEmailByOtp, verifyEmailByToken } from "@/lib/auth/tokens";
import { getCreatorUser } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { audit } from "@/lib/audit";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`verify:${ip}`, 15, 15 * 60 * 1000, "Too many verification attempts.");
  const input = await readJson(req, verifyEmailSchema);
  const user =
    "token" in input ? await verifyEmailByToken(input.token) : await verifyEmailByOtp(input.email, input.otp);
  await audit({ actor: user, action: "user.verify_email", entityType: "User", entityId: user.id, ip });
  const signedIn = (await getCreatorUser())?.id === user.id;
  return ok({ signedIn, redirect: signedIn ? "/dashboard" : "/login" });
});
