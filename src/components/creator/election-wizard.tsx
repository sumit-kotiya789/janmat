"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Eye, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { StepDetails } from "@/components/creator/step-details";
import { StepCandidates } from "@/components/creator/step-candidates";
import { ElectionPreview } from "@/components/election/election-preview";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { buttonVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  DETAIL_FIELDS,
  toPayload,
  toPreview,
  wizardSchema,
  type WizardValues,
} from "@/components/creator/wizard-model";
import { api, ApiError } from "@/lib/api-client";
import { zonedLocalToUtc } from "@/lib/time";
import { MIN_CANDIDATES } from "@/lib/constants";
import type { ElectionStatus } from "@/lib/rbac";
import { cn, formatDateTime } from "@/lib/utils";

const STEPS = ["Election details", "Candidates", "Review", "Submit"] as const;

type Props = {
  mode: "creator" | "admin";
  electionId?: string;
  status?: ElectionStatus;
  initial: WizardValues;
  slugLocked?: boolean;
};

function problemsFor(v: WizardValues): string[] {
  const p: string[] = [];
  if (v.candidates.length < MIN_CANDIDATES) p.push(`Add at least ${MIN_CANDIDATES} candidates.`);
  const missing = v.candidates.filter((c) => !c.photoUrl).map((c) => c.name || "Unnamed candidate");
  if (missing.length) p.push(`Add a photo for ${missing.join(", ")}.`);
  const end = zonedLocalToUtc(v.endLocal, v.timezone).getTime();
  if (end <= Date.now() + 10 * 60_000) p.push("Set the closing time at least 10 minutes in the future.");
  return p;
}

export function ElectionWizard({ mode, electionId: initialId, status = "DRAFT", initial, slugLocked }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [electionId, setElectionId] = useState(initialId);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<WizardValues>({
    resolver: zodResolver(wizardSchema),
    defaultValues: initial,
    mode: "onTouched",
  });
  const values = useWatch({ control: form.control }) as WizardValues;
  const preview = useDeferredValue(toPreview(values, status === "DRAFT" ? "APPROVED" : status, electionId));
  const { isDirty } = form.formState;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function go(to: number) {
    setDir(to > step ? 1 : -1);
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function validateStep(s: number) {
    if (s === 0) {
      const ok = await form.trigger([...DETAIL_FIELDS]);
      if (!ok) toast.error("Some details need attention.");
      return ok;
    }
    if (s === 1) {
      const ok = await form.trigger("candidates");
      if (!ok) {
        toast.error("Check the highlighted candidates.");
        return false;
      }
      if (form.getValues("candidates").length < MIN_CANDIDATES) {
        form.setError("candidates", { message: `Add at least ${MIN_CANDIDATES} candidates to continue.` });
        return false;
      }
    }
    return true;
  }

  /** Creates or updates the election. Returns its id, or null when validation/saving failed. */
  async function save(quiet = false): Promise<string | null> {
    if (!(await form.trigger([...DETAIL_FIELDS]))) {
      go(0);
      toast.error("Fill in the election details before saving.");
      return null;
    }
    if (!(await form.trigger("candidates"))) {
      go(1);
      toast.error("Check the highlighted candidates before saving.");
      return null;
    }
    setSaving(true);
    const current = form.getValues();
    try {
      const payload = toPayload(current);
      const res = electionId
        ? await api<{ id: string; candidateIds: string[] }>(`/api/elections/${electionId}`, {
            method: "PUT",
            body: payload,
          })
        : await api<{ id: string; candidateIds: string[] }>("/api/elections", { body: payload });
      if (!electionId) {
        setElectionId(res.id);
        window.history.replaceState(null, "", `/dashboard/elections/${res.id}/edit`);
      }
      // keep server ids so the next save updates rather than recreates candidates
      form.reset({ ...current, candidates: current.candidates.map((c, i) => ({ ...c, id: res.candidateIds[i] })) });
      if (!quiet) toast.success("Draft saved");
      return res.id;
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors?.slug) {
        form.setError("slug", { message: err.fieldErrors.slug[0] });
        go(0);
      }
      toast.error(err instanceof Error ? err.message : "Couldn't save. Try again.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function next() {
    if (!(await validateStep(step))) return;
    if (step === 1 && mode === "creator") await save(true);
    go(Math.min(step + 1, 2));
  }

  async function submit() {
    const problems = problemsFor(form.getValues());
    if (problems.length) return toast.error(problems[0]);
    setSubmitting(true);
    try {
      const id = await save(true);
      if (!id) return;
      await api(`/api/elections/${id}/submit`, { body: {} });
      setStep(3);
      toast.success("Submitted for review — we'll email you when it's checked");
      form.reset(form.getValues());
      setTimeout(() => router.push(`/dashboard/elections/${id}`), 900);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't submit. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function adminSave() {
    const id = await save();
    if (id) router.push(`/admin/elections/${id}`);
  }

  const progress = (step / (STEPS.length - 1)) * 100;
  const problems = problemsFor(values);

  return (
    <FormProvider {...form}>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div className="min-w-0">
          {/* progress */}
          <nav aria-label="Progress" className="mb-8">
            <div className="bg-muted relative mb-4 h-2 overflow-hidden rounded-full">
              <motion.div
                className="from-primary absolute inset-y-0 left-0 rounded-full bg-gradient-to-r to-[var(--marigold)]"
                animate={{ width: `${Math.max(progress, 4)}%` }}
                transition={{ type: "spring", stiffness: 140, damping: 22 }}
              />
            </div>
            <ol className="grid grid-cols-4 gap-2">
              {STEPS.map((label, i) => {
                const done = i < step;
                const current = i === step;
                return (
                  <li key={label}>
                    <button
                      type="button"
                      disabled={i > step || i === 3}
                      onClick={() => go(i)}
                      aria-current={current ? "step" : undefined}
                      className="flex w-full items-center gap-2 text-left disabled:cursor-default"
                    >
                      <motion.span
                        animate={{ scale: current ? 1.12 : 1 }}
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          done && "bg-primary text-primary-foreground",
                          current && "bg-foreground text-background",
                          !done && !current && "bg-muted text-muted-foreground",
                        )}
                      >
                        {done ? <Check className="size-3.5" /> : i + 1}
                      </motion.span>
                      <span
                        className={cn(
                          "hidden text-sm font-semibold sm:block",
                          current ? "text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (step < 2) void next();
            }}
          >
            <AnimatePresence mode="wait" custom={dir} initial={false}>
              <motion.div
                key={step}
                custom={dir}
                initial={{ opacity: 0, x: dir * 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -40 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              >
                <h2 className="font-display mb-6 text-4xl font-extrabold">{STEPS[step]}</h2>
                {step === 0 ? <StepDetails slugLocked={slugLocked} /> : null}
                {step === 1 ? <StepCandidates /> : null}
                {step === 2 ? <ReviewStep values={values} problems={problems} mode={mode} /> : null}
                {step === 3 ? (
                  <div className="border-border bg-card rounded-3xl border p-10 text-center" role="status">
                    <p className="font-display text-4xl font-extrabold">Sent to the reviewers</p>
                    <p className="text-muted-foreground mt-2">Taking you to your campaign…</p>
                  </div>
                ) : null}
              </motion.div>
            </AnimatePresence>

            {step < 3 ? (
              <div className="border-border bg-background/90 sticky bottom-0 z-20 -mx-4 mt-10 flex flex-wrap items-center gap-2 border-t px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
                {step > 0 ? (
                  <button
                    type="button"
                    onClick={() => go(step - 1)}
                    className={cn(buttonVariants({ variant: "ghost" }), "h-11 rounded-xl")}
                  >
                    <ArrowLeft /> Back
                  </button>
                ) : (
                  <Link
                    href={mode === "admin" && electionId ? `/admin/elections/${electionId}` : "/dashboard"}
                    className={cn(buttonVariants({ variant: "ghost" }), "h-11 rounded-xl")}
                  >
                    Cancel
                  </Link>
                )}
                <Sheet>
                  <SheetTrigger className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl xl:hidden")}>
                    <Eye /> Preview
                  </SheetTrigger>
                  <SheetContent side="bottom" className="h-[88dvh] overflow-y-auto p-4" data-lenis-prevent>
                    <SheetTitle className="mb-4">Live preview</SheetTitle>
                    <ElectionPreview election={preview} compact />
                  </SheetContent>
                </Sheet>
                <div className="ml-auto flex items-center gap-2">
                  {mode === "creator" ? (
                    <SubmitButton
                      type="button"
                      variant="outline"
                      loading={saving && !submitting}
                      onClick={() => save()}
                    >
                      <Save className="size-4" /> Save draft
                    </SubmitButton>
                  ) : null}
                  {step < 2 ? (
                    <SubmitButton type="submit">
                      Next <ArrowRight className="size-4" />
                    </SubmitButton>
                  ) : mode === "creator" ? (
                    <SubmitButton type="button" loading={submitting} onClick={submit} disabled={problems.length > 0}>
                      <Send className="size-4" /> Submit for approval
                    </SubmitButton>
                  ) : (
                    <SubmitButton type="button" loading={saving} onClick={adminSave}>
                      <Save className="size-4" /> Save changes
                    </SubmitButton>
                  )}
                </div>
              </div>
            ) : null}
          </form>
        </div>

        <aside aria-label="Live preview" className="hidden xl:block">
          <div
            className="border-border bg-muted/30 sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-[2rem] border p-5"
            data-lenis-prevent
          >
            <p className="text-muted-foreground mb-4 flex items-center gap-2 text-sm font-semibold">
              <span className="relative flex size-2">
                <span className="bg-live absolute inline-flex size-full animate-ping rounded-full opacity-60" />
                <span className="bg-live relative inline-flex size-2 rounded-full" />
              </span>
              Live preview — what voters will see
            </p>
            <div className="origin-top scale-[0.92]">
              <ElectionPreview election={preview} compact />
            </div>
          </div>
        </aside>
      </div>
    </FormProvider>
  );
}

function ReviewStep({
  values,
  problems,
  mode,
}: {
  values: WizardValues;
  problems: string[];
  mode: "creator" | "admin";
}) {
  const start = zonedLocalToUtc(values.startLocal, values.timezone);
  const end = zonedLocalToUtc(values.endLocal, values.timezone);
  const rows: [string, React.ReactNode][] = [
    ["Title", values.title],
    ["Link", `/elections/${values.slug || "(from title)"}`],
    ["Seat", values.seat ? `${values.seat.name} (#${values.seat.number}), ${values.seat.stateName}` : "Not chosen"],
    ["Voting window", `${formatDateTime(start, values.timezone)} → ${formatDateTime(end, values.timezone)}`],
    ["Results", values.resultsVisibility === "LIVE" ? "Visible live" : "Hidden until voting closes"],
    ["Candidates", `${values.candidates.length}: ${values.candidates.map((c) => c.name || "Unnamed").join(", ")}`],
  ];
  return (
    <div className="space-y-6">
      <dl className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[160px_1fr]">
            <dt className="text-muted-foreground text-sm">{k}</dt>
            <dd className="text-sm font-medium break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {problems.length ? (
        <div role="alert" className="border-upcoming/40 bg-upcoming/10 rounded-2xl border p-4">
          <p className="mb-2 flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-4" /> Fix these before submitting
          </p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : mode === "creator" ? (
        <div className="border-live/30 bg-live/10 rounded-2xl border p-4 text-sm">
          <p className="font-semibold">Ready to submit</p>
          <p className="text-muted-foreground">
            A staff reviewer checks every campaign before it goes public. You can&apos;t edit it while it&apos;s in
            review; if they ask for changes you&apos;ll get an email and can resubmit.
          </p>
        </div>
      ) : null}
    </div>
  );
}
