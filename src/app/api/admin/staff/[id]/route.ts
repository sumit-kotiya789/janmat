import { db } from "@/lib/db";
import { handler, HttpError, notFound, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { staffActionSchema } from "@/lib/validators";
import { createPasswordToken } from "@/lib/auth/tokens";
import { appUrl, sendTemplate } from "@/lib/mail";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireRole("ADMIN");
  const { id } = await params;
  const { action } = await readJson(req, staffActionSchema);
  const staff = await db.user.findUnique({ where: { id } });
  if (!staff || staff.role !== "STAFF") throw notFound("That staff member");

  if (action === "resend-invite") {
    if (staff.passwordHash) throw new HttpError(400, "This person has already set a password.");
    const token = await createPasswordToken(staff.id, "INVITE");
    await sendTemplate("staff_invite", staff.email, {
      name: staff.name,
      invitedBy: admin.name,
      inviteUrl: appUrl(`/reset-password?token=${token}&invite=1`),
    });
  } else {
    const isActive = action === "enable";
    await db.user.update({
      where: { id },
      // disabling also invalidates any open session
      data: { isActive, ...(isActive ? {} : { sessionVersion: { increment: 1 } }) },
    });
  }

  await audit({
    actor: admin,
    action: `staff.${action}`,
    entityType: "User",
    entityId: id,
    metadata:
      action === "resend-invite"
        ? {}
        : { before: { isActive: staff.isActive }, after: { isActive: action === "enable" } },
    ip: clientIp(req.headers),
  });
  return ok();
});
