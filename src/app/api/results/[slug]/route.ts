import { NextResponse } from "next/server";
import { handler } from "@/lib/http";
import { notFound } from "@/lib/http-error";
import { getPublicResults } from "@/lib/elections/results";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";

export const GET = handler<{ slug: string }>(async (req, { params }) => {
  await enforceRateLimit(`results:${clientIp(req.headers)}`, 240, 60_000, "Slow down a little.");
  const results = await getPublicResults((await params).slug);
  if (!results) throw notFound("That election");
  return NextResponse.json(results, { headers: { "Cache-Control": "no-store" } });
});
