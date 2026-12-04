import type { Metadata } from "next";
import { NewElectionWizard } from "@/components/creator/new-election-wizard";
import { requirePageRole } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "New election" };

export default async function NewElectionPage() {
  await requirePageRole("CREATOR", "/login", { verified: true });
  return <NewElectionWizard />;
}
