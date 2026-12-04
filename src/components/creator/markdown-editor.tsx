"use client";

import { useRef, useState } from "react";
import { Bold, Heading2, Italic, Link2, List, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type Tool = { icon: typeof Bold; label: string } & ({ wrap: [string, string, string] } | { prefix: string });

const TOOLS: Tool[] = [
  { icon: Bold, label: "Bold", wrap: ["**", "**", "bold"] },
  { icon: Italic, label: "Italic", wrap: ["_", "_", "italic"] },
  { icon: Heading2, label: "Heading", prefix: "## " },
  { icon: List, label: "Bulleted list", prefix: "- " },
  { icon: Link2, label: "Link", wrap: ["[", "](https://)", "link text"] },
];

/** Markdown textarea with a small formatting toolbar and a server-rendered (sanitised) preview tab. */
export function MarkdownEditor({
  id,
  value,
  onChange,
  placeholder,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function wrap(before: string, after = before, fallback = "text") {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = value.slice(s, e) || fallback;
    const next = value.slice(0, s) + before + selected + after + value.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + selected.length);
    });
  }

  function linePrefix(prefix: string) {
    const el = ref.current;
    if (!el) return;
    const start = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    onChange(value.slice(0, start) + prefix + value.slice(start));
    requestAnimationFrame(() => el.focus());
  }

  async function showPreview() {
    setTab("preview");
    setLoading(true);
    try {
      const res = await api<{ html: string }>("/api/markdown", { body: { markdown: value } });
      setHtml(res.html);
    } catch {
      setHtml("<p>Preview unavailable.</p>");
    } finally {
      setLoading(false);
    }
  }

  function apply(tool: Tool) {
    if ("prefix" in tool) linePrefix(tool.prefix);
    else wrap(tool.wrap[0], tool.wrap[1], tool.wrap[2]);
  }

  return (
    <div className={cn("border-input bg-card overflow-hidden rounded-xl border", invalid && "border-destructive")}>
      <div className="border-border bg-muted/40 flex items-center gap-1 border-b px-1.5 py-1">
        <div role="tablist" aria-label="Manifesto editor" className="mr-2 flex gap-1">
          {(["write", "preview"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => (t === "preview" ? showPreview() : setTab("write"))}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-semibold capitalize",
                tab === t ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === "write"
          ? TOOLS.map((tool) => (
              <button
                key={tool.label}
                type="button"
                onClick={() => apply(tool)}
                aria-label={tool.label}
                title={tool.label}
                className="text-muted-foreground hover:bg-card hover:text-foreground rounded-md p-1.5"
              >
                <tool.icon className="size-3.5" />
              </button>
            ))
          : null}
        <span className="text-muted-foreground ml-auto pr-1 text-[11px] whitespace-nowrap tabular-nums">
          <span className="hidden 2xl:inline">Markdown · </span>
          {value.length}/10000
        </span>
      </div>
      {tab === "write" ? (
        <Textarea
          ref={ref}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={8}
          maxLength={10000}
          data-lenis-prevent
          className="min-h-40 rounded-none border-0 shadow-none focus-visible:ring-0"
        />
      ) : (
        <div className="prose-ink min-h-40 px-3 py-2 text-sm" aria-live="polite">
          {loading ? (
            <Loader2 className="text-muted-foreground size-4 animate-spin" />
          ) : html ? (
            <div dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="text-muted-foreground">Nothing to preview yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
