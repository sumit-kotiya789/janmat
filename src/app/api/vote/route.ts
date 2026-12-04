import { cookies } from "next/headers";
import { handler, ok, readJson } from "@/lib/http";
import { castVote } from "@/lib/voting/service";
import { clientIp } from "@/lib/request";
import { voteSchema } from "@/lib/validators";
import { VOTER_COOKIE } from "@/lib/constants";

export const POST = handler(async (req) => {
  const input = await readJson(req, voteSchema);
  const voterToken = (await cookies()).get(VOTER_COOKIE)?.value;
  return ok(await castVote(input, { voterToken, ip: clientIp(req.headers) }), { status: 201 });
});
