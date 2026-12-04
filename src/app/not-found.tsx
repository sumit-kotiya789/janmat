import Link from "next/link";
import { InkDrop } from "@/components/layout/logo";

export default function NotFound() {
  return (
    <main
      id="main"
      className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-24 text-center"
    >
      <div className="mesh-bg grain absolute inset-0 -z-10 opacity-40" />
      <InkDrop className="size-14" />
      <p className="font-stencil text-primary mt-6 text-lg tracking-[0.25em]">ERROR 404</p>
      <h1 className="font-display mt-2 text-7xl leading-[0.85] font-extrabold sm:text-8xl">Spoilt ballot.</h1>
      <p className="text-muted-foreground mt-4 max-w-md text-lg">
        This page doesn&apos;t exist, or the election isn&apos;t public. It may still be in review, or the link may be
        mistyped.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/elections"
          className="bg-primary text-primary-foreground inline-flex h-12 items-center rounded-xl px-6 font-bold transition hover:-translate-y-0.5"
        >
          Browse elections
        </Link>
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
