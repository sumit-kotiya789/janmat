"use client";

import { useEffect } from "react";
import Link from "next/link";
import { InkDrop } from "@/components/layout/logo";

/** Unexpected errors in any page. Server errors only expose a digest to match against server logs. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  useEffect(() => console.error(error), [error]);

  return (
    <main
      id="main"
      className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-24 text-center"
    >
      <div className="mesh-bg grain absolute inset-0 -z-10 opacity-40" />
      <InkDrop className="size-14" />
      <p className="font-stencil text-primary mt-6 text-lg tracking-[0.25em]">ERROR</p>
      <h1 className="font-display mt-2 text-6xl leading-[0.85] font-extrabold sm:text-7xl">Ink smudge.</h1>
      <p className="text-muted-foreground mt-4 max-w-md text-lg">
        Something went wrong on our side. Your vote or changes weren&apos;t lost if you saw a confirmation. Try again in
        a moment.
      </p>
      {digest ? <p className="text-muted-foreground mt-2 font-mono text-xs">Reference: {digest}</p> : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="bg-primary text-primary-foreground inline-flex h-12 items-center rounded-xl px-6 font-bold transition hover:-translate-y-0.5"
        >
          Try again
        </button>
        <Link
          href="/"
          className="border-border bg-card inline-flex h-12 items-center rounded-xl border px-6 font-bold transition hover:-translate-y-0.5"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
