"use client";

import { useState } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2, UserRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, fieldProps } from "@/components/forms/field";
import { ImageUpload } from "@/components/creator/image-upload";
import { MarkdownEditor } from "@/components/creator/markdown-editor";
import { blankCandidate, type WizardValues } from "@/components/creator/wizard-model";
import { MAX_CANDIDATES, MIN_CANDIDATES, PARTY_COLORS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const LINKS = [
  { key: "website", label: "Website" },
  { key: "x", label: "X / Twitter" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "linkedin", label: "LinkedIn" },
] as const;

function CandidateEditor({
  index,
  total,
  open,
  onToggle,
  onRemove,
  onMove,
  value,
}: {
  index: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onMove: (to: number) => void;
  value: string;
}) {
  const controls = useDragControls();
  const { register, control, formState } = useFormContext<WizardValues>();
  const err = formState.errors.candidates?.[index];
  const c = useWatch({ control, name: `candidates.${index}` });
  const base = `candidates.${index}` as const;
  const id = (f: string) => `cand-${value}-${f}`;

  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={controls}
      layout="position"
      className="list-none"
      whileDrag={{ scale: 1.02, boxShadow: "0 24px 60px -24px rgba(22,18,58,.45)", zIndex: 20 }}
    >
      <div
        className={cn(
          "bg-card overflow-hidden rounded-2xl border transition-colors",
          err ? "border-destructive/60" : "border-border",
        )}
        style={{ borderLeft: `6px solid ${c?.partyColor ?? "var(--primary)"}` }}
      >
        <div className="flex items-center gap-2 p-2.5 pr-3">
          <button
            type="button"
            aria-label={`Drag to reorder ${c?.name || "candidate"}`}
            onPointerDown={(e) => controls.start(e)}
            className="text-muted-foreground hover:bg-muted cursor-grab touch-none rounded-lg p-2 active:cursor-grabbing"
          >
            <GripVertical className="size-4" />
          </button>
          <span className="bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl">
            {c?.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.photoUrl} alt="" className="size-full object-cover" />
            ) : (
              <UserRound className="text-muted-foreground size-5" />
            )}
          </span>
          <button type="button" onClick={onToggle} aria-expanded={open} className="min-w-0 flex-1 text-left">
            <span className="block truncate font-semibold">{c?.name || `Candidate ${index + 1}`}</span>
            <span className="text-muted-foreground block truncate text-xs">
              {[c?.partyName, c?.photoUrl ? null : "needs a photo"].filter(Boolean).join(" · ") || "Independent"}
            </span>
          </button>
          <div className="flex items-center">
            <button
              type="button"
              aria-label="Move up"
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
              className="text-muted-foreground hover:bg-muted rounded-md p-1.5 disabled:opacity-30"
            >
              <ChevronUp className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Move down"
              disabled={index === total - 1}
              onClick={() => onMove(index + 1)}
              className="text-muted-foreground hover:bg-muted rounded-md p-1.5 disabled:opacity-30"
            >
              <ChevronDown className="size-4" />
            </button>
            <button
              type="button"
              aria-label={`Remove ${c?.name || "candidate"}`}
              onClick={onRemove}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive rounded-md p-1.5"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="border-border grid gap-5 border-t p-4 sm:grid-cols-[180px_1fr]">
                <div className="space-y-4">
                  <Controller
                    control={control}
                    name={`${base}.photoUrl`}
                    render={({ field }) => (
                      <ImageUpload
                        id={id("photo")}
                        kind="photo"
                        label="Candidate photo"
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        className="aspect-[3/4] w-full"
                        invalid={Boolean(err?.photoUrl)}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`${base}.partyLogoUrl`}
                    render={({ field }) => (
                      <div className="flex items-center gap-3">
                        <ImageUpload
                          id={id("logo")}
                          kind="logo"
                          label="Logo"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          className="size-16 shrink-0"
                          round
                        />
                        <span className="text-muted-foreground text-xs">Party logo (optional)</span>
                      </div>
                    )}
                  />
                </div>
                <div className="grid content-start gap-4 sm:grid-cols-2">
                  <Field label="Name" htmlFor={id("name")} error={err?.name?.message}>
                    <Input
                      {...register(`${base}.name`)}
                      {...fieldProps(id("name"), err?.name?.message)}
                      className="h-10"
                    />
                  </Field>
                  <Field label="Party or group" htmlFor={id("party")} error={err?.partyName?.message}>
                    <Input
                      {...register(`${base}.partyName`)}
                      {...fieldProps(id("party"), err?.partyName?.message)}
                      placeholder="Independent"
                      className="h-10"
                    />
                  </Field>
                  <Field label="Colour" htmlFor={id("color")} error={err?.partyColor?.message}>
                    <Controller
                      control={control}
                      name={`${base}.partyColor`}
                      render={({ field }) => (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {PARTY_COLORS.map((col) => (
                            <button
                              key={col}
                              type="button"
                              aria-label={`Use colour ${col}`}
                              aria-pressed={field.value === col}
                              onClick={() => field.onChange(col)}
                              className={cn(
                                "ring-offset-card size-7 rounded-full ring-offset-2 transition-transform hover:scale-110",
                                field.value === col && "ring-foreground ring-2",
                              )}
                              style={{ background: col }}
                            />
                          ))}
                          <input
                            id={id("color")}
                            type="color"
                            value={field.value}
                            onChange={(e) => field.onChange(e.target.value)}
                            aria-label="Custom colour"
                            className="border-border size-7 cursor-pointer rounded-full border bg-transparent p-0"
                          />
                        </div>
                      )}
                    />
                  </Field>
                  <Field label="Tagline" htmlFor={id("tagline")} error={err?.tagline?.message}>
                    <Input
                      {...register(`${base}.tagline`)}
                      {...fieldProps(id("tagline"), err?.tagline?.message)}
                      maxLength={140}
                      placeholder="A short, memorable line"
                      className="h-10"
                    />
                  </Field>
                  <Field label="Bio" htmlFor={id("bio")} error={err?.bio?.message} className="sm:col-span-2">
                    <Textarea
                      {...register(`${base}.bio`)}
                      {...fieldProps(id("bio"), err?.bio?.message)}
                      rows={3}
                      maxLength={2000}
                    />
                  </Field>
                  <Field
                    label="Manifesto"
                    htmlFor={id("manifesto")}
                    error={err?.manifesto?.message}
                    className="sm:col-span-2"
                  >
                    <Controller
                      control={control}
                      name={`${base}.manifesto`}
                      render={({ field }) => (
                        <MarkdownEditor
                          id={id("manifesto")}
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          placeholder="What will this candidate do if elected?"
                        />
                      )}
                    />
                  </Field>
                  <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                    <legend className="mb-1 text-sm font-medium">Links (optional)</legend>
                    {LINKS.map((l) => (
                      <Field key={l.key} label={l.label} htmlFor={id(l.key)} error={err?.links?.[l.key]?.message}>
                        <Input
                          {...register(`${base}.links.${l.key}`)}
                          {...fieldProps(id(l.key), err?.links?.[l.key]?.message)}
                          type="url"
                          inputMode="url"
                          placeholder="https://"
                          className="h-9"
                        />
                      </Field>
                    ))}
                  </fieldset>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </Reorder.Item>
  );
}

export function StepCandidates() {
  const { control, formState, getValues } = useFormContext<WizardValues>();
  const arrayError = formState.errors.candidates?.root?.message ?? formState.errors.candidates?.message;
  const { fields, append, remove, move, replace } = useFieldArray({ control, name: "candidates", keyName: "_rhf" });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const order = fields.map((f) => f.key);

  function add() {
    const c = blankCandidate(fields.length);
    append(c, { shouldFocus: false });
    setOpenKey(c.key);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Add {MIN_CANDIDATES}–{MAX_CANDIDATES} candidates. Drag the handle (or use the arrows) to set the ballot order.
        </p>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-xs font-bold tabular-nums",
            fields.length >= MIN_CANDIDATES ? "bg-live/12 text-live" : "bg-upcoming/15 text-upcoming",
          )}
        >
          {fields.length} / {MAX_CANDIDATES}
        </span>
      </div>

      {arrayError ? (
        <p role="alert" className="text-destructive text-sm font-medium">
          {arrayError}
        </p>
      ) : null}

      <Reorder.Group
        axis="y"
        values={order}
        onReorder={(next: string[]) => {
          const byKey = new Map(getValues("candidates").map((c) => [c.key, c]));
          replace(next.map((k) => byKey.get(k)!));
        }}
        className="space-y-3"
      >
        {fields.map((f, i) => (
          <CandidateEditor
            key={f.key}
            value={f.key}
            index={i}
            total={fields.length}
            open={openKey === f.key}
            onToggle={() => setOpenKey((k) => (k === f.key ? null : f.key))}
            onRemove={() => remove(i)}
            onMove={(to) => move(i, to)}
          />
        ))}
      </Reorder.Group>

      {fields.length === 0 ? (
        <div className="border-border rounded-2xl border-2 border-dashed p-10 text-center">
          <p className="font-display text-2xl font-bold">No candidates yet</p>
          <p className="text-muted-foreground mt-1 text-sm">Add the people (or options) voters will choose between.</p>
        </div>
      ) : null}

      <motion.button
        type="button"
        onClick={add}
        disabled={fields.length >= MAX_CANDIDATES}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.98 }}
        className="border-primary/40 bg-primary/5 text-primary hover:border-primary hover:bg-primary/10 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed py-4 font-semibold transition-colors disabled:opacity-40"
      >
        <Plus className="size-5" /> Add candidate
      </motion.button>
    </div>
  );
}
