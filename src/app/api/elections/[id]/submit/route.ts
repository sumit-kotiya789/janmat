import { handler, ok } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { submitElection } from "@/lib/elections/service";
import { clientIp } from "@/lib/request";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireRole("CREATOR", { verified: true });
  await submitElection(user, (await params).id, clientIp(req.headers));
  return ok();
});
