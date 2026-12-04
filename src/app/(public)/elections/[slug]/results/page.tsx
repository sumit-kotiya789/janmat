import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getPublicResults } from "@/lib/elections/results";
import { db } from "@/lib/db";
import { ResultsBoard } from "@/components/results/results-board";

type Props = { params: Promise<{ slug: string }> };

async function titleOf(slug: string) {
  const e = await db.election.findUnique({
    where: { slug },
    select: { title: true, status: true, constituency: { select: { name: true, state: { select: { name: true } } } } },
  });
  return e && ["APPROVED", "LIVE", "CLOSED"].includes(e.status) ? e : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await titleOf((await params).slug);
  return { title: e ? `Results · ${e.title}` : "Results" };
}

export default async function ResultsPage({ params }: Props) {
  const { slug } = await params;
  const [meta, results] = await Promise.all([titleOf(slug), getPublicResults(slug)]);
  if (!meta || !results) notFound();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 pb-24 sm:px-6">
      <Link
        href={`/elections/${slug}`}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-semibold"
      >
        <ArrowLeft className="size-4" /> Back to the ballot
      </Link>
      <p className="font-stencil text-primary mt-6 text-lg tracking-[0.2em] uppercase">
        {results.status === "CLOSED" ? "Final results" : "Results"} · {meta.constituency.name},{" "}
        {meta.constituency.state.name}
      </p>
      <h1 className="font-display mb-8 text-6xl leading-[0.88] font-extrabold sm:text-7xl">{meta.title}</h1>
      <ResultsBoard slug={slug} initial={results} />
    </div>
  );
}
