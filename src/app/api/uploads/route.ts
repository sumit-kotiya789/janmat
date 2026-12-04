import { z } from "zod";
import { handler, HttpError, ok } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { enforceRateLimit } from "@/lib/rate-limit";
import { processImage } from "@/lib/storage/images";
import { storage } from "@/lib/storage";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";

const kindSchema = z.enum(["banner", "photo", "logo"]);

export const POST = handler(async (req) => {
  const user = await requireRole(["CREATOR", "ADMIN"], { verified: true });
  await enforceRateLimit(`upload:${user.id}`, 120, 60 * 60 * 1000, "Upload limit reached.");

  // Reject oversized bodies before buffering them.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) throw new HttpError(413, "Images must be 3 MB or smaller.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Send the image as multipart/form-data.");
  }
  const file = form.get("file");
  const kind = kindSchema.parse(form.get("kind") ?? "photo");
  if (!(file instanceof File)) throw new HttpError(400, "Choose an image to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Images must be 3 MB or smaller.");

  const image = await processImage(Buffer.from(await file.arrayBuffer()), kind);
  const { url } = await storage().put(image.key, image.data, "image/webp");
  return ok({ url, width: image.width, height: image.height }, { status: 201 });
});
