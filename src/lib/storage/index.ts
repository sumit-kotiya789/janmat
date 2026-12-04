import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/**
 * Where uploaded files live. Keys look like `2026/12/<uuid>.webp` and are served at `/uploads/<key>`.
 * To move to S3/Cloudinary, implement this interface and return it from `storage()`.
 */
export interface StorageProvider {
  put(key: string, data: Buffer, contentType: string): Promise<{ url: string }>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

const KEY_RE = /^[a-z0-9][a-z0-9/_-]*\.(webp)$/i;

export function isSafeKey(key: string) {
  return KEY_RE.test(key) && !key.includes("..") && !key.includes("//");
}

export class LocalDiskStorage implements StorageProvider {
  constructor(private root: string) {}

  private resolve(key: string) {
    if (!isSafeKey(key)) throw new Error("Invalid storage key");
    const full = path.resolve(this.root, key);
    // belt and braces: never escape the upload root
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid storage key");
    return full;
  }

  async put(key: string, data: Buffer) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
    return { url: `/uploads/${key}` };
  }

  async get(key: string) {
    try {
      return { data: await readFile(this.resolve(key)), contentType: "image/webp" };
    } catch {
      return null;
    }
  }

  async delete(key: string) {
    await rm(this.resolve(key), { force: true });
  }
}

let instance: StorageProvider | undefined;
export function storage(): StorageProvider {
  return (instance ??= new LocalDiskStorage(path.resolve(env().UPLOAD_DIR)));
}
