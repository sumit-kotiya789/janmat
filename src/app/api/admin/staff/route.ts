import { db } from "@/lib/db";
import { handler, HttpError, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { staffInviteSchema } from "@/lib/validators";
import { createPasswordToken } from "@/lib/auth/tokens";
import { appUrl, sendTemplate } from "@/lib/mail";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";

export const POST = handler(async (req) => {
  const admin = await requireRole("ADMIN");
  const input = await readJson(req, staffInviteSchema);

  const existing = await db.user.findUnique({ where: { email: input.email }, select: { role: true } });
  if (existing) {
    const msg =
      existing.role === "CREATOR"
        ? "That email belongs to an organiser account. Use a different address for staff access."
        : "That person is already on the staff list.";
    throw new HttpError(409, msg, { fieldErrors: { email: [msg] } });
  }

  const user = await db.user.create({ data: { name: input.name, email: input.email, role: "STAFF" } });
  const token = await createPasswordToken(user.id, "INVITE");
  await sendTemplate("staff_invite", user.email, {
    name: user.name,
    invitedBy: admin.name,
    inviteUrl: appUrl(`/reset-password?token=${token}&invite=1`),
  });
  await audit({
    actor: admin,
    action: "staff.invite",
    entityType: "User",
    entityId: user.id,
    metadata: { after: { name: user.name, email: user.email, role: user.role } },
    ip: clientIp(req.headers),
  });
  return ok({ id: user.id }, { status: 201 });
});
