"use client";

import { useMemo, useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Eye, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, fieldProps } from "@/components/forms/field";
import { ImageUpload } from "@/components/creator/image-upload";
import type { WizardValues } from "@/components/creator/wizard-model";
import { CATEGORIES } from "@/lib/constants";
import { slugify, cn } from "@/lib/utils";

const selectCls =
  "h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function StepDetails({ slugLocked }: { slugLocked?: boolean }) {
  const { register, control, setValue, formState } = useFormContext<WizardValues>();
  const e = formState.errors;
  const [slugTouched, setSlugTouched] = useState(Boolean(useWatch({ control, name: "slug" })));
  const description = useWatch({ control, name: "description" }) ?? "";
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);

  const titleReg = register("title", {
    onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched && !slugLocked) setValue("slug", slugify(ev.target.value), { shouldDirty: true });
    },
  });

  return (
    <div className="space-y-6">
      <Field label="Election title" htmlFor="title" error={e.title?.message}>
        <Input
          {...titleReg}
          {...fieldProps("title", e.title?.message)}
          placeholder="Student Council 2026"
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
            placeholder="student-council-2026"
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
          placeholder="What are voters deciding? Who is eligible? Why does it matter?"
          className="rounded-xl"
        />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Category" htmlFor="category" error={e.category?.message}>
          <select {...register("category")} {...fieldProps("category", e.category?.message)} className={selectCls}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Time zone"
          htmlFor="timezone"
          error={e.timezone?.message}
          hint="Voters see times in their own zone."
        >
          <select
            {...register("timezone")}
            {...fieldProps("timezone", e.timezone?.message, true)}
            className={selectCls}
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Voting opens" htmlFor="startLocal" error={e.startLocal?.message}>
          <Input
            {...register("startLocal")}
            {...fieldProps("startLocal", e.startLocal?.message)}
            type="datetime-local"
            className="h-11 rounded-xl"
          />
        </Field>
        <Field label="Voting closes" htmlFor="endLocal" error={e.endLocal?.message}>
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
          placeholder="Eligibility, how ties are handled, who to contact…"
          className="rounded-xl"
        />
      </Field>
    </div>
  );
}
