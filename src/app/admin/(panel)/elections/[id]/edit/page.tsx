import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageRole } from "@/lib/auth/guard";
import { getPrivateElection } from "@/lib/elections/queries";
import { toWizardValues } from "@/lib/elections/to-wizard";
import { HttpError } from "@/lib/http-error";
import { can } from "@/lib/rbac";
import { ElectionWizard } from "@/components/creator/election-wizard";

export const metadata: Metadata = { title: "Edit election" };

export default async function AdminEditElectionPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePageRole("ADMIN", "/admin/login");
  const { id } = await params;
  const e = await getPrivateElection(admin, id).catch((err) => {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  });
  if (!can.editElection(admin, { ...e, voteCount: e._count.votes })) {
    return (
      <div className="border-border bg-card mx-auto max-w-md rounded-xl border p-8 text-center">
        <h1 className="text-xl font-semibold">This election has votes</h1>
        <p className="text-muted-foreground mt-2 text-sm">Its ballot can no longer be edited.</p>
        <Link href={`/admin/elections/${id}`} className="text-primary mt-4 inline-block text-sm font-medium">
          Back
        </Link>
      </div>
    );
  }
  return <ElectionWizard mode="admin" electionId={id} status={e.status} initial={toWizardValues(e)} />;
}
