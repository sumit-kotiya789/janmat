import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { getSettings, settingsUpdateSchema, updateSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";

export const PUT = handler(async (req) => {
  const admin = await requireRole("ADMIN");
  const patch = await readJson(req, settingsUpdateSchema);
  const before = await getSettings();
  await updateSettings(patch);
  const after = await getSettings();
  const changed = Object.keys(patch).filter(
    (k) => JSON.stringify(before[k as keyof typeof before]) !== JSON.stringify(after[k as keyof typeof after]),
  );
  if (changed.length) {
    await audit({
      actor: admin,
      action: "settings.update",
      entityType: "SiteSetting",
      metadata: {
        before: Object.fromEntries(changed.map((k) => [k, before[k as keyof typeof before]])),
        after: Object.fromEntries(changed.map((k) => [k, after[k as keyof typeof after]])),
      },
      ip: clientIp(req.headers),
    });
  }
  return ok({ settings: after });
});
