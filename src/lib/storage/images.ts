import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES } from "@/lib/constants";
import { HttpError } from "@/lib/http-error";

export const IMAGE_KINDS = {
  banner: { width: 1920, height: 1080, fit: "inside" as const },
  photo: { width: 900, height: 900, fit: "cover" as const },
  logo: { width: 400, height: 400, fit: "inside" as const },
};
export type ImageKind = keyof typeof IMAGE_KINDS;

const ALLOWED = new Set(["jpeg", "png", "webp"]);

/**
 * Validates by decoding (not by trusting the filename or MIME type), then re-encodes to WebP.
 * Re-encoding drops EXIF/GPS and any other metadata, and neutralises polyglot files.
 */
export async function processImage(input: Buffer, kind: ImageKind) {
  if (input.byteLength === 0) throw new HttpError(400, "That file is empty.");
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new HttpError(413, "Images must be 3 MB or smaller.");

  const meta = await sharp(input, { limitInputPixels: 40_000_000 })
    .metadata()
    .catch(() => {
      throw new HttpError(400, "That file isn't a readable image. Use a JPG, PNG or WebP.");
    });
  if (!meta.format || !ALLOWED.has(meta.format)) {
    throw new HttpError(400, "Only JPG, PNG and WebP images are allowed.");
  }

  const { width, height, fit } = IMAGE_KINDS[kind];
  const { data, info } = await sharp(input, { limitInputPixels: 40_000_000 })
    .rotate() // apply EXIF orientation before it is stripped
    .resize({ width, height, fit, withoutEnlargement: true, position: "attention" })
    .webp({ quality: 82, effort: 4 })
    .toBuffer({ resolveWithObject: true }); // sharp omits all metadata unless .keepMetadata() is called

  const now = new Date();
  const key = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.webp`;
  return { key, data, width: info.width, height: info.height };
}
