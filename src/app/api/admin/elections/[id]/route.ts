import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { moderateElection } from "@/lib/elections/moderation";
import { clientIp } from "@/lib/request";
import { adminElectionActionSchema } from "@/lib/validators";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const admin = await requireRole("ADMIN");
  const input = await readJson(req, adminElectionActionSchema);
  return ok(await moderateElection(admin, (await params).id, input, clientIp(req.headers)));
});
