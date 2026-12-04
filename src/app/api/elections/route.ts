import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { electionSchema } from "@/lib/validators";
import { createElection } from "@/lib/elections/service";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";

export const POST = handler(async (req) => {
  const user = await requireRole("CREATOR", { verified: true });
  await enforceRateLimit(`create-election:${user.id}`, 30, 60 * 60 * 1000, "You've created a lot of campaigns.");
  const input = await readJson(req, electionSchema);
  const election = await createElection(user, input, clientIp(req.headers));
  return ok(
    { id: election.id, slug: election.slug, candidateIds: election.candidates.map((c) => c.id) },
    { status: 201 },
  );
});
