"use client";

import { LayoutGroup } from "framer-motion";
import { ElectionHero } from "@/components/election/election-hero";
import { CandidateCard } from "@/components/candidate/candidate-card";
import type { ElectionView } from "@/lib/elections/dto";

/** Read-only rendering of an election exactly as voters will see it (no voting controls). */
export function ElectionPreview({ election, compact }: { election: ElectionView; compact?: boolean }) {
  return (
    <div className="space-y-8">
      <ElectionHero election={election} />
      <section className="space-y-3">
        <h2 className="font-display text-3xl font-extrabold">About this election</h2>
        <p className="text-muted-foreground max-w-[70ch] whitespace-pre-line">{election.description}</p>
        {election.rules ? (
          <details className="border-border bg-card rounded-2xl border p-4">
            <summary className="cursor-pointer font-semibold">Rules</summary>
            <p className="text-muted-foreground mt-2 text-sm whitespace-pre-line">{election.rules}</p>
          </details>
        ) : null}
      </section>
      <section>
        <h2 className="font-display mb-4 text-3xl font-extrabold">
          Candidates <span className="text-muted-foreground">({election.candidates.length})</span>
        </h2>
        {election.candidates.length === 0 ? (
          <p className="border-border text-muted-foreground rounded-2xl border border-dashed p-8 text-center">
            Candidates you add will appear here.
          </p>
        ) : (
          <LayoutGroup id={`preview-${election.id}`}>
            <div className={compact ? "grid gap-5 sm:grid-cols-2" : "grid gap-6 sm:grid-cols-2 lg:grid-cols-3"}>
              {election.candidates.map((c, i) => (
                <CandidateCard key={c.id} candidate={c} index={i} />
              ))}
            </div>
          </LayoutGroup>
        )}
      </section>
    </div>
  );
}
