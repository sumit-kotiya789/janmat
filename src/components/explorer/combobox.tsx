"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, LoaderCircle, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ComboOption {
  value: string;
  label: string;
  hint?: string;
  /** Extra text that matches a search but isn't shown, e.g. the local-script name. */
  keywords?: string;
}

interface Props {
  label: string;
  placeholder: string;
  options: ComboOption[];
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  loading?: boolean;
}

/** Searchable select: type to filter, arrow keys to move, Enter to pick, Esc to close. */
export function Combobox({ label, placeholder, options, value, onChange, disabled, loading }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    // Label matches first, prefix matches ahead of mid-word ones, then hints and keywords.
    const rank = (o: ComboOption) => {
      const label = o.label.toLowerCase();
      const name = label.replace(/^\d+\s*-\s*/, ""); // "12 - Name" -> "name"
      if (label.startsWith(q) || name.startsWith(q)) return 0;
      if (label.includes(q)) return 1;
      if (o.hint?.toLowerCase().includes(q) || o.keywords?.toLowerCase().includes(q)) return 2;
      return -1;
    };
    return options
      .map((o, i) => ({ o, i, r: rank(o) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .map((x) => x.o);
  }, [options, query]);

  // Close when clicking elsewhere.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // Keep the active option in view.
  useEffect(() => {
    if (open) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const openList = () => {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(selected ? options.indexOf(selected) : 0, 0));
    setOpen(true);
  };

  const pick = (opt: ComboOption) => {
    onChange(opt.value);
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      e.preventDefault();
      return openList();
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[active]) pick(filtered[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
        {label}
      </label>
      <div
        className={cn(
          "flex items-center rounded-xl border bg-white/5 transition-colors",
          disabled
            ? "cursor-not-allowed border-white/5 opacity-50"
            : open
              ? "border-amber-400/70 ring-2 ring-amber-400/20"
              : "border-white/10 hover:border-white/25",
        )}
      >
        <Search className="ml-3 size-4 shrink-0 text-slate-400" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && filtered[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder={selected ? selected.label : placeholder}
          value={open ? query : (selected?.label ?? "")}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            if (!open) setOpen(true);
          }}
          onFocus={openList}
          onClick={() => !open && openList()}
          onKeyDown={onKeyDown}
          className="w-full min-w-0 truncate bg-transparent px-2.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
        />
        <span className="mr-3 flex shrink-0 items-center text-slate-400">
          {loading ? (
            <LoaderCircle className="size-4 animate-spin" aria-label="Loading" />
          ) : (
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
          )}
        </span>
      </div>

      {open ? (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          className="explorer-glass-strong animate-in fade-in slide-in-from-top-1 absolute z-30 mt-2 max-h-72 w-full overflow-y-auto overscroll-contain rounded-xl p-1 shadow-2xl shadow-black/50 duration-150 max-md:static max-md:max-h-56"
        >
          {filtered.length === 0 ? <li className="px-3 py-2.5 text-sm text-slate-400">No matches</li> : null}
          {filtered.map((opt, i) => (
            <li
              key={opt.value}
              id={`${id}-opt-${i}`}
              data-index={i}
              role="option"
              aria-selected={opt.value === value}
              onPointerDown={(e) => e.preventDefault() /* keep focus in the input */}
              onClick={() => pick(opt)}
              onPointerMove={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                i === active ? "bg-amber-400/15 text-white" : "text-slate-200",
              )}
            >
              <span className="truncate">{opt.label}</span>
              {opt.hint ? <span className="shrink-0 text-xs text-slate-400">{opt.hint}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
