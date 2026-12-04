"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CSRF_HEADER, MAX_UPLOAD_BYTES } from "@/lib/constants";
import { csrfToken } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

function upload(file: File, kind: string, onProgress: (p: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    xhr.open("POST", "/api/uploads");
    xhr.setRequestHeader(CSRF_HEADER, csrfToken());
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: { url?: string; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON error page */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve(data.url);
      else reject(new Error(data.error ?? "Upload failed. Try another image."));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    xhr.send(body);
  });
}

/** Click-or-drop image field with real upload progress. Value is the stored /uploads URL. */
export function ImageUpload({
  id,
  value,
  onChange,
  kind,
  label,
  className,
  invalid,
  round,
}: {
  id: string;
  value: string;
  onChange: (url: string) => void;
  kind: "banner" | "photo" | "logo";
  label: string;
  className?: string;
  invalid?: boolean;
  round?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [over, setOver] = useState(false);

  async function handle(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type)) return toast.error("Use a JPG, PNG or WebP image.");
    if (file.size > MAX_UPLOAD_BYTES) return toast.error("Images must be 3 MB or smaller.");
    setProgress(0);
    try {
      onChange(await upload(file, kind, setProgress));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  const busy = progress !== null;
  return (
    <div className={cn("relative", className)}>
      <input
        ref={input}
        id={id}
        type="file"
        accept={TYPES.join(",")}
        className="sr-only"
        onChange={(e) => handle(e.target.files?.[0])}
        aria-label={label}
      />
      <motion.button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void handle(e.dataTransfer.files?.[0]);
        }}
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        disabled={busy}
        aria-describedby={`${id}-help`}
        className={cn(
          "group bg-muted/50 relative flex size-full items-center justify-center overflow-hidden border-2 border-dashed transition-colors",
          round ? "rounded-full" : "rounded-2xl",
          over ? "border-primary bg-primary/10" : "border-border hover:border-primary/60",
          invalid && "border-destructive",
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="text-muted-foreground flex flex-col items-center gap-1.5 p-3 text-center text-xs">
            <ImagePlus className="size-6" />
            <span className={round ? "sr-only" : "text-foreground font-semibold"}>{label}</span>
            <span id={`${id}-help`} className={round ? "sr-only" : undefined}>
              JPG, PNG or WebP · max 3 MB
            </span>
          </span>
        )}
        {value && !busy ? (
          <span className="absolute inset-0 flex items-center justify-center gap-1 bg-black/45 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <RefreshCw className="size-3.5" /> Replace
          </span>
        ) : null}
        <AnimatePresence>
          {busy ? (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-background/80 absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs font-semibold"
              role="status"
            >
              <Loader2 className="size-5 animate-spin" />
              {progress! < 1 ? `Uploading ${Math.round(progress! * 100)}%` : "Optimising…"}
              <span className="bg-muted h-1 w-2/3 overflow-hidden rounded-full">
                <motion.span
                  className="bg-primary block h-full"
                  animate={{ width: `${Math.round(progress! * 100)}%` }}
                />
              </span>
            </motion.span>
          ) : null}
        </AnimatePresence>
      </motion.button>
      {value && !busy ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={`Remove ${label.toLowerCase()}`}
          className="border-border bg-card text-muted-foreground hover:text-destructive absolute -top-2 -right-2 rounded-full border p-1.5 shadow-sm"
        >
          <Trash2 className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
