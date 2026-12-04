"use client";

import { useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Eye, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, fieldProps } from "@/components/forms/field";
import { ImageUpload } from "@/components/creator/image-upload";
import { SeatPicker } from "@/components/creator/seat-picker";
import type { WizardValues } from "@/components/creator/wizard-model";
import { slugify, cn } from "@/lib/utils";

export function StepDetails({ slugLocked }: { slugLocked?: boolean }) {
  const { register, control, setValue, formState } = useFormContext<WizardValues>();
  const e = formState.errors;
  const [slugTouched, setSlugTouched] = useState(Boolean(useWatch({ control, name: "slug" })));
  const description = useWatch({ control, name: "description" }) ?? "";

  const titleReg = register("title", {
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched && !slugLocked) setValue("slug", slugify(ev.target.value), { shouldDirty: true });
    },
  });

  return (
    <div className="space-y-6">
      <Field
        label="Vidhan Sabha seat"
        htmlFor="seat"
        error={e.seat?.message}
        hint="Each seat can have one upcoming or live election at a time."
      >
        <Controller
          control={control}
          name="seat"
          render={({ field }) => (
            <SeatPicker id="seat" value={field.value ?? null} onChange={field.onChange} invalid={Boolean(e.seat)} />
          )}
        />
      </Field>

      <Field label="Election title" htmlFor="title" error={e.title?.message}>
        <Input
          {...titleReg}
          {...fieldProps("title", e.title?.message)}
          placeholder="Lucknow Central Janmat 2027"
          className="font-display h-12 rounded-xl text-2xl font-bold"
        />
      </Field>

      <Field
        label="Public link"
        htmlFor="slug"
        error={e.slug?.message}
        hint={
          slugLocked
            ? "The link can't change after approval."
            : "Letters, numbers and dashes. Leave blank to use the title."
        }
      >
        <div className="border-input focus-within:ring-ring/50 flex h-11 items-center overflow-hidden rounded-xl border focus-within:ring-3">
          <span className="bg-muted text-muted-foreground flex h-full items-center px-3 text-xs">/elections/</span>
          <input
            {...register("slug", { onChange: () => setSlugTouched(true) })}
            {...fieldProps("slug", e.slug?.message, true)}
            disabled={slugLocked}
            className="h-full flex-1 bg-transparent px-2 text-sm outline-none disabled:opacity-60"
            placeholder="lucknow-central-2027"
          />
        </div>
      </Field>

      <Field
        label="Description"
        htmlFor="description"
        error={e.description?.message}
        aside={<span className="text-muted-foreground text-xs tabular-nums">{description.length}/4000</span>}
      >
        <Textarea
          {...register("description")}
          {...fieldProps("description", e.description?.message)}
          rows={5}
          maxLength={4000}
          placeholder="Who are the likely candidates, and what does this seat care about this time?"
          className="rounded-xl"
        />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Voting opens (IST)" htmlFor="startLocal" error={e.startLocal?.message}>
          <Input
            {...register("startLocal")}
            {...fieldProps("startLocal", e.startLocal?.message)}
            type="datetime-local"
            className="h-11 rounded-xl"
          />
        </Field>
        <Field label="Voting closes (IST)" htmlFor="endLocal" error={e.endLocal?.message}>
          <Input
            {...register("endLocal")}
            {...fieldProps("endLocal", e.endLocal?.message)}
            type="datetime-local"
            className="h-11 rounded-xl"
          />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">When can voters see results?</legend>
        <Controller
          control={control}
          name="resultsVisibility"
          render={({ field }) => (
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
              {(
                [
                  { value: "LIVE", icon: Eye, title: "Live", body: "Running totals are public while voting is open." },
                  {
                    value: "AFTER_CLOSE",
                    icon: Lock,
                    title: "After voting closes",
                    body: "Totals stay hidden until the end.",
                  },
                ] as const
              ).map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "has-[:focus-visible]:ring-ring/50 flex cursor-pointer gap-3 rounded-2xl border-2 p-4 transition-colors has-[:focus-visible]:ring-3",
                    field.value === o.value ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={field.name}
                    value={o.value}
                    checked={field.value === o.value}
                    onChange={() => field.onChange(o.value)}
                  />
                  <o.icon className="text-primary mt-0.5 size-5 shrink-0" />
                  <span>
                    <span className="block font-semibold">{o.title}</span>
                    <span className="text-muted-foreground block text-sm">{o.body}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        />
      </fieldset>

      <Field label="Banner image (optional)" htmlFor="bannerUrl" hint="Wide images work best, e.g. 1600 × 900.">
        <Controller
          control={control}
          name="bannerUrl"
          render={({ field }) => (
            <ImageUpload
              id="bannerUrl"
              kind="banner"
              label="Upload banner"
              value={field.value ?? ""}
              onChange={(url) => field.onChange(url)}
              className="aspect-[16/6] w-full"
            />
          )}
        />
      </Field>

      <Field label="Rules (optional)" htmlFor="rules" error={e.rules?.message}>
        <Textarea
          {...register("rules")}
          {...fieldProps("rules", e.rules?.message)}
          rows={4}
          maxLength={4000}
          placeholder="Who should vote here, how to report a problem…"
          className="rounded-xl"
        />
      </Field>
    </div>
  );
}
