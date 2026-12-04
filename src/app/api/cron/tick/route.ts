import { NextResponse, type NextRequest } from "next/server";
import { handler } from "@/lib/http";
import { HttpError } from "@/lib/http-error";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { runScheduler } from "@/lib/scheduler";

/** External trigger for hosts without a long-running process: `Authorization: Bearer <CRON_SECRET>`. */
async function tick(req: NextRequest) {
  const secret = env().CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || secret.length < 16 || !safeEqual(given, secret)) throw new HttpError(401, "Unauthorized");
  return NextResponse.json({ ok: true, ...(await runScheduler()) });
}

export const GET = handler(tick);
export const POST = handler(tick);
