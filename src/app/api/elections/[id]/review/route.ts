import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { reviewElection } from "@/lib/elections/review";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { reviewSchema } from "@/lib/validators";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireRole(["STAFF", "ADMIN"]);
  await enforceRateLimit(`review:${user.id}`, 60, 60 * 60_000, "Too many review decisions. Take a short break.");
  const input = await readJson(req, reviewSchema);
  return ok(await reviewElection(user, (await params).id, input, clientIp(req.headers)));
});
