import { db } from "@/lib/db";
import { handler, HttpError, ok, readJson } from "@/lib/http";
import { resendVerificationSchema } from "@/lib/validators";
import { createEmailVerification } from "@/lib/auth/tokens";
import { getCreatorUser } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { appUrl, sendTemplate } from "@/lib/mail";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`resend:ip:${ip}`, 10, 60 * 60 * 1000, "Too many requests from this network.");
  const { email } = await readJson(req, resendVerificationSchema);
  const sessionUser = await getCreatorUser();
  const lookup = sessionUser?.email ?? email;
  if (!lookup) throw new HttpError(400, "Enter the email address you registered with.");

  // one email per minute, three per half hour, per address
  await enforceRateLimit(`resend:cooldown:${lookup}`, 1, 60 * 1000, "We just sent a code. Check your inbox");
  await enforceRateLimit(`resend:${lookup}`, 3, 30 * 60 * 1000, "You've asked for several codes already.");

  const user = await db.user.findUnique({ where: { email: lookup } });
  if (user?.emailVerifiedAt) throw new HttpError(400, "This email is already verified. You can sign in.");
  if (user && user.isActive && user.role === "CREATOR") {
    const { token, otp } = await createEmailVerification(user.id);
    await sendTemplate("verify_email", user.email, {
      name: user.name,
      otp,
      verifyUrl: appUrl(`/verify-email?token=${token}`),
    });
  }
  // Same answer whether or not the address exists.
  return ok({ message: "If that address needs verifying, a new link and code are on their way." });
});
