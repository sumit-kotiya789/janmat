"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { passwordStrength } from "@/lib/validators";
import { cn } from "@/lib/utils";

export function PasswordInput({ className, ...props }: React.ComponentProps<"input">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={cn("h-11 pr-11", className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-2"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

const LABELS = ["Too short", "Weak", "Okay", "Strong", "Excellent"];
const COLORS = ["var(--destructive)", "var(--destructive)", "var(--upcoming)", "var(--live)", "var(--live)"];

export function PasswordMeter({ value }: { value: string }) {
  const score = value ? passwordStrength(value) : 0;
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
            <motion.div
              className="h-full rounded-full"
              initial={false}
              animate={{ width: value && i < score ? "100%" : "0%", backgroundColor: COLORS[score] }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            />
          </div>
        ))}
      </div>
      <span className="text-muted-foreground w-16 text-right text-xs">{value ? LABELS[score] : ""}</span>
    </div>
  );
}
