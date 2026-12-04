import { db } from "@/lib/db";
import { handler, ok, readJson } from "@/lib/http";
import { forgotPasswordSchema } from "@/lib/validators";
import { createPasswordToken } from "@/lib/auth/tokens";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { appUrl, sendTemplate } from "@/lib/mail";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`forgot:ip:${ip}`, 5, 15 * 60 * 1000, "Too many reset requests from this network.");
  const { email } = await readJson(req, forgotPasswordSchema);
  await enforceRateLimit(`forgot:${email}`, 3, 60 * 60 * 1000, "Several reset emails were already sent.");

  const user = await db.user.findUnique({ where: { email } });
  if (user?.isActive) {
    const token = await createPasswordToken(user.id, "RESET");
    await sendTemplate("password_reset", user.email, {
      name: user.name,
      resetUrl: appUrl(`/reset-password?token=${token}`),
    });
  }
  return ok({ message: "If an account exists for that email, a reset link is on its way." });
});
