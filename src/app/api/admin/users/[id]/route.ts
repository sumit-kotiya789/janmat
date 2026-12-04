import { db } from "@/lib/db";
import { handler, HttpError, notFound, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { userActionSchema } from "@/lib/validators";
import { createEmailVerification } from "@/lib/auth/tokens";
import { appUrl, sendTemplate } from "@/lib/mail";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";

/** Creator accounts: ban (signs them out everywhere), unban, resend the verification email. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireRole("ADMIN");
  const { id } = await params;
  const { action } = await readJson(req, userActionSchema);
  const user = await db.user.findUnique({ where: { id } });
  if (!user || user.role !== "CREATOR") throw notFound("That user");

  if (action === "resend-verification") {
    if (user.emailVerifiedAt) throw new HttpError(400, "This email address is already verified.");
    const { token, otp } = await createEmailVerification(user.id);
    await sendTemplate("verify_email", user.email, {
      name: user.name,
      otp,
      verifyUrl: appUrl(`/verify-email?token=${token}`),
    });
  } else {
    const isActive = action === "unban";
    if (user.isActive === isActive) throw new HttpError(409, isActive ? "Not banned." : "Already banned.");
    await db.user.update({
      where: { id },
      data: { isActive, ...(isActive ? {} : { sessionVersion: { increment: 1 } }) },
    });
  }

  await audit({
    actor: admin,
    action: `user.${action}`,
    entityType: "User",
    entityId: id,
    metadata:
      action === "resend-verification"
        ? {}
        : { before: { isActive: user.isActive }, after: { isActive: action === "unban" } },
    ip: clientIp(req.headers),
  });
  return ok();
});
