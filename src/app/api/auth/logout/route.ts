import { handler, ok } from "@/lib/http";
import { endSession } from "@/lib/auth/session";

export const POST = handler(async () => {
  await endSession("creator");
  return ok();
});
