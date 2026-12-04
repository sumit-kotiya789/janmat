import { db } from "@/lib/db";
import { handler, HttpError, ok, readJson } from "@/lib/http";
import { registerSchema } from "@/lib/validators";
import { hashPassword } from "@/lib/auth/password";
import { createEmailVerification } from "@/lib/auth/tokens";
import { startSession } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { getSettings } from "@/lib/settings";
import { appUrl, sendTemplate } from "@/lib/mail";
import { audit } from "@/lib/audit";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`register:${ip}`, 5, 60 * 60 * 1000, "Too many sign-ups from this network.");
  if (!(await getSettings()).registrationsOpen) {
    throw new HttpError(403, "New registrations are paused right now. Please check back later.");
  }
  const input = await readJson(req, registerSchema);

  const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    const msg = "An account with this email already exists. Sign in instead.";
    throw new HttpError(409, msg, { fieldErrors: { email: [msg] } });
  }

  const user = await db.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: "CREATOR",
    },
  });
  const { token, otp } = await createEmailVerification(user.id);
  await sendTemplate("verify_email", user.email, {
    name: user.name,
    otp,
    verifyUrl: appUrl(`/verify-email?token=${token}`),
  });
  await startSession("creator", user);
  await audit({ actor: user, action: "user.register", entityType: "User", entityId: user.id, ip });
  return ok({ redirect: "/verify-email" }, { status: 201 });
});
