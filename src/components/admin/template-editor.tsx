"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { api, ApiError } from "@/lib/api-client";

type Draft = { subject: string; bodyHtml: string };

/** Subject + HTML body editor with a live, sandboxed preview rendered by the server with sample data. */
export function TemplateEditor({
  templateKey,
  initial,
  customised,
  variables,
}: {
  templateKey: string;
  initial: Draft;
  customised: boolean;
  variables: string[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | "reset" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const url = `/api/admin/email-templates/${templateKey}`;
  const dirty = draft.subject !== saved.subject || draft.bodyHtml !== saved.bodyHtml;

  useEffect(() => {
    const t = setTimeout(async () => {
      setPreviewing(true);
      try {
        setPreview(await api<{ subject: string; html: string }>(url, { body: { action: "preview", ...draft } }));
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Preview failed.");
      } finally {
        setPreviewing(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [draft, url]);

  function insert(v: string) {
    const el = body.current;
    const token = `{{${v}}}`;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const next = draft.bodyHtml.slice(0, s) + token + draft.bodyHtml.slice(e);
    setDraft((d) => ({ ...d, bodyHtml: next }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  }

  async function save() {
    setBusy("save");
    try {
      const res = await api<{ bodyHtml: string }>(url, { method: "PUT", body: draft });
      const next = { ...draft, bodyHtml: res.bodyHtml };
      setDraft(next);
      setSaved(next);
      toast.success(res.bodyHtml === draft.bodyHtml ? "Template saved" : "Saved. Unsafe markup was removed.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(null);
    }
  }

  async function test() {
    setBusy("test");
    try {
      const res = await api<{ to: string }>(url, { body: { action: "test", ...draft } });
      toast.success(`Test email sent to ${res.to}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send.");
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setBusy("reset");
    try {
      const res = await api<Draft>(url, { method: "DELETE" });
      setDraft(res);
      setSaved(res);
      toast.success("Reset to the default");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't reset.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-3">
        <label className="block text-sm font-medium">
          Subject
          <Input
            value={draft.subject}
            onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
            maxLength={200}
            className="mt-1 h-10"
          />
        </label>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="tpl-body" className="text-sm font-medium">
              Body (HTML)
            </label>
            <span className="text-muted-foreground text-xs">Scripts and event handlers are stripped on save</span>
          </div>
          <Textarea
            id="tpl-body"
            ref={body}
            value={draft.bodyHtml}
            onChange={(e) => setDraft((d) => ({ ...d, bodyHtml: e.target.value }))}
            rows={18}
            spellCheck={false}
            className="font-mono text-xs leading-relaxed"
          />
        </div>
        <div>
          <p className="text-muted-foreground mb-1.5 text-xs">Insert a variable (values are HTML-escaped):</p>
          <div className="flex flex-wrap gap-1.5">
            {["siteName", "appUrl", ...variables].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => insert(v)}
                className="border-border hover:bg-muted rounded-md border px-2 py-0.5 font-mono text-xs"
              >
                {`{{${v}}}`}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button onClick={save} disabled={!dirty || busy !== null}>
            {busy === "save" ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
          <Button variant="outline" onClick={test} disabled={busy !== null}>
            {busy === "test" ? <Loader2 className="animate-spin" /> : <Send />} Send me a test
          </Button>
          {customised || dirty ? (
            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="ghost" disabled={busy !== null} />}>
                <RotateCcw /> Reset to default
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset this template?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Your changes are discarded and the built-in wording is used again.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={reset}>Reset</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
        </div>
      </div>

      <div className="border-border bg-card flex min-h-[560px] flex-col overflow-hidden rounded-xl border">
        <div className="border-border flex items-center gap-2 border-b px-3 py-2 text-sm">
          <span className="text-muted-foreground">Subject:</span>
          <span className="truncate font-medium">{preview?.subject ?? "…"}</span>
          {previewing ? <Loader2 className="text-muted-foreground ml-auto size-4 animate-spin" /> : null}
        </div>
        {error ? <p className="text-destructive p-3 text-sm">{error}</p> : null}
        {/* sandbox without allow-scripts: preview HTML can never run code in the admin panel */}
        <iframe title="Email preview" sandbox="" srcDoc={preview?.html ?? ""} className="w-full flex-1 bg-white" />
        <p className="text-muted-foreground border-border border-t px-3 py-1.5 text-xs">Preview uses sample data.</p>
      </div>
    </div>
  );
}
