import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { electionSchema } from "@/lib/validators";
import { deleteElection, updateElection } from "@/lib/elections/service";
import { clientIp } from "@/lib/request";

/** Save the whole campaign (details + ordered candidates). Creators: own editable drafts. Admins: anything without votes. */
export const PUT = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireRole(["CREATOR", "ADMIN"], { verified: true });
  const { id } = await params;
  const input = await readJson(req, electionSchema);
  const election = await updateElection(user, id, input, clientIp(req.headers));
  return ok({
    id: election.id,
    slug: election.slug,
    candidateIds: election.candidates.sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.id),
  });
});

export const DELETE = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireRole(["CREATOR", "ADMIN"]);
  await deleteElection(user, (await params).id, clientIp(req.headers));
  return ok();
});
