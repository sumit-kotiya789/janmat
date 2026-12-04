import { handler, ok, readJson } from "@/lib/http";
import { resetPasswordSchema } from "@/lib/validators";
import { hashPassword } from "@/lib/auth/password";
import { consumePasswordToken } from "@/lib/auth/tokens";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { audit } from "@/lib/audit";

export const POST = handler(async (req) => {
  const ip = clientIp(req.headers);
  await enforceRateLimit(`reset:${ip}`, 10, 15 * 60 * 1000);
  const { token, password } = await readJson(req, resetPasswordSchema);
  const { user, purpose } = await consumePasswordToken(token, await hashPassword(password));
  await audit({
    actor: user,
    action: purpose === "INVITE" ? "staff.invite_accepted" : "user.password_reset",
    entityType: "User",
    entityId: user.id,
    ip,
  });
  const login = user.role === "ADMIN" ? "/admin/login" : user.role === "STAFF" ? "/staff/login" : "/login";
  return ok({ redirect: `${login}?reset=1` });
});
