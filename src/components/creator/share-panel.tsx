"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Code2, Copy, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      toast.success(`${what} copied`);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error("Copy failed — select the text and copy it manually.");
    }
  }
  return { copied, copy };
}

/** Public link, client-side QR code, native share and an embeddable widget snippet. */
export function SharePanel({ url, embedUrl, title }: { url: string; embedUrl: string; title: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const { copied, copy } = useCopy();
  const embed = `<iframe src="${embedUrl}" title="${title.replaceAll('"', "&quot;")}" width="100%" height="460" style="border:0;border-radius:20px;max-width:560px" loading="lazy"></iframe>`;

  useEffect(() => {
    let alive = true;
    import("qrcode").then((QR) =>
      QR.toDataURL(url, {
        margin: 1,
        width: 640,
        errorCorrectionLevel: "M",
        color: { dark: "#16123a", light: "#ffffff" },
      }).then((data) => alive && setQr(data)),
    );
    return () => {
      alive = false;
    };
  }, [url]);

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `Vote in “${title}”`, url });
      } catch {
        /* user cancelled */
      }
    } else void copy(url, "Link");
  }

  const btn =
    "inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold transition hover:-translate-y-0.5 hover:border-primary/50 active:translate-y-0";

  return (
    <section
      aria-labelledby="share-title"
      className="border-border bg-card grid gap-6 rounded-[1.75rem] border p-6 md:grid-cols-[1fr_auto]"
    >
      <div className="min-w-0 space-y-4">
        <h2 id="share-title" className="font-display text-3xl font-extrabold">
          Share with your voters
        </h2>
        <div className="border-border bg-muted/50 flex items-center gap-2 rounded-xl border p-1.5 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-sm">{url}</span>
          <button
            type="button"
            onClick={() => copy(url, "Link")}
            className={cn(btn, "bg-primary text-primary-foreground h-9 border-0")}
          >
            {copied === "Link" ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied === "Link" ? "Copied" : "Copy"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={share} className={btn}>
            <Share2 className="size-4" /> Share…
          </button>
          <button type="button" onClick={() => copy(embed, "Embed code")} className={btn}>
            {copied === "Embed code" ? <Check className="size-4" /> : <Code2 className="size-4" />} Copy embed code
          </button>
          {qr ? (
            <a href={qr} download={`${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-qr.png`} className={btn}>
              <Download className="size-4" /> Download QR
            </a>
          ) : null}
        </div>
        <details className="text-sm">
          <summary className="text-muted-foreground cursor-pointer">Embed code</summary>
          <pre className="bg-muted mt-2 overflow-x-auto rounded-xl p-3 text-xs whitespace-pre-wrap">{embed}</pre>
        </details>
      </div>
      <motion.div
        initial={{ opacity: 0, rotate: -4, scale: 0.9 }}
        animate={{ opacity: qr ? 1 : 0.4, rotate: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 18 }}
        className="mx-auto w-44 rounded-2xl bg-white p-3 shadow-lg"
      >
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`QR code linking to ${url}`} className="size-full" />
        ) : (
          <div className="bg-muted aspect-square animate-pulse rounded-lg" />
        )}
        <p className="mt-2 text-center text-[11px] font-semibold text-[#16123a]">Scan to vote</p>
      </motion.div>
    </section>
  );
}
