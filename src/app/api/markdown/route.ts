import { z } from "zod";
import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { renderMarkdown } from "@/lib/markdown";
import { enforceRateLimit } from "@/lib/rate-limit";

/** Server-side preview so the editor shows exactly what the sanitiser will publish. */
export const POST = handler(async (req) => {
  const user = await requireRole(["CREATOR", "STAFF", "ADMIN"]);
  await enforceRateLimit(`md:${user.id}`, 240, 60 * 1000);
  const { markdown } = await readJson(req, z.object({ markdown: z.string().max(10000) }));
  return ok({ html: renderMarkdown(markdown) });
});
