import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { requirePageRole } from "@/lib/auth/guard";
import { getPrivateElection } from "@/lib/elections/queries";
import { toWizardValues } from "@/lib/elections/to-wizard";
import { ElectionWizard } from "@/components/creator/election-wizard";
import { ReviewFeedback } from "@/components/election/review-history";
import { can } from "@/lib/rbac";
import { HttpError } from "@/lib/http-error";

export const metadata: Metadata = { title: "Edit election" };

export default async function EditElectionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageRole("CREATOR", "/login", { verified: true });
  const { id } = await params;
  const election = await getPrivateElection(user, id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });

  if (!can.editElection(user, election)) {
    return (
      <div className="border-border bg-card mx-auto max-w-lg rounded-3xl border p-10 text-center">
        <Lock className="text-muted-foreground mx-auto size-8" />
        <h1 className="font-display mt-4 text-4xl font-extrabold">This campaign is locked</h1>
        <p className="text-muted-foreground mt-2">
          Campaigns can&apos;t be edited while they&apos;re in review or after they&apos;ve been approved.
        </p>
        <Link
          href={`/dashboard/elections/${id}`}
          className="text-primary mt-6 inline-block font-semibold hover:underline"
        >
          Back to the campaign
        </Link>
      </div>
    );
  }

  const feedback = election.reviewActions.find((a) => a.action !== "APPROVE");
  return (
    <div className="space-y-6">
      {feedback && (election.status === "REJECTED" || election.status === "CHANGES_REQUESTED") ? (
        <ReviewFeedback action={feedback} />
      ) : null}
      <ElectionWizard mode="creator" electionId={id} status={election.status} initial={toWizardValues(election)} />
    </div>
  );
}
