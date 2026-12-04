import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ArrowLeft, ArrowRight, SearchX } from "lucide-react";
import { listPublicElections } from "@/lib/elections/queries";
import { CATEGORIES } from "@/lib/constants";
import { ElectionCard } from "@/components/election/election-card";
import { ElectionFilters } from "@/components/election/election-filters";
import { Stagger, StaggerItem } from "@/components/animation/reveal";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Elections",
  description: "Live, upcoming and finished community elections. No account needed to vote.",
};

const querySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.enum(["live", "upcoming", "closed", ""]).catch(""),
  category: z.enum([...CATEGORIES, ""]).catch(""),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});

export default async function ElectionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const f = querySchema.parse(await searchParams);
  const data = await listPublicElections({ ...f, pageSize: 12 });
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const now = new Date().getTime();
  const pageHref = (p: number) => {
    const s = new URLSearchParams();
    if (f.q) s.set("q", f.q);
    if (f.status) s.set("status", f.status);
    if (f.category) s.set("category", f.category);
    if (p > 1) s.set("page", String(p));
    return `/elections${s.size ? `?${s}` : ""}`;
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-10 pb-24 sm:px-6">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-stencil text-primary text-lg tracking-[0.2em] uppercase">The ballot box</p>
          <h1 className="font-display text-7xl leading-[0.85] font-extrabold sm:text-8xl">Elections</h1>
        </div>
        <p className="text-muted-foreground max-w-sm">
          Pick a ballot, read the manifestos and make your mark. No account needed. One vote per person.
        </p>
      </div>

      <ElectionFilters />

      <p className="text-muted-foreground mt-6 mb-4 text-sm" aria-live="polite">
        {data.total === 0 ? "No elections found" : `${data.total} election${data.total === 1 ? "" : "s"}`}
      </p>

      {data.items.length === 0 ? (
        <div className="border-border flex flex-col items-center rounded-[2rem] border border-dashed px-6 py-20 text-center">
          <SearchX className="text-muted-foreground size-10" aria-hidden="true" />
          <p className="font-display mt-4 text-4xl font-extrabold">Nothing on the ballot</p>
          <p className="text-muted-foreground mt-2 max-w-sm">
            Try another search or status, or start an election of your own.
          </p>
          <Link href="/elections" className="text-primary mt-4 font-semibold hover:underline">
            Clear filters
          </Link>
        </div>
      ) : (
        <Stagger key={pageHref(data.page)} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((e) => (
            <StaggerItem key={e.id} className="h-full">
              <ElectionCard election={e} now={now} />
            </StaggerItem>
          ))}
        </Stagger>
      )}

      {pages > 1 ? (
        <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-3">
          <Link
            href={pageHref(data.page - 1)}
            aria-disabled={data.page <= 1}
            className={cn(
              "border-border bg-card inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition hover:-translate-x-0.5",
              data.page <= 1 && "pointer-events-none opacity-40",
            )}
          >
            <ArrowLeft className="size-4" /> Newer
          </Link>
          <span className="text-muted-foreground text-sm tabular-nums">
            Page {data.page} of {pages}
          </span>
          <Link
            href={pageHref(data.page + 1)}
            aria-disabled={data.page >= pages}
            className={cn(
              "border-border bg-card inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition hover:translate-x-0.5",
              data.page >= pages && "pointer-events-none opacity-40",
            )}
          >
            Older <ArrowRight className="size-4" />
          </Link>
        </nav>
      ) : null}
    </div>
  );
}
