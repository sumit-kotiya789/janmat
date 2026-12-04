import type { Metadata } from "next";
import { requirePageRole } from "@/lib/auth/guard";
import { PageHeader } from "@/components/admin/page-header";
import { ReviewQueue } from "@/components/review/review-queue";

export const metadata: Metadata = { title: "Review queue" };

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageRole(["STAFF", "ADMIN"], "/staff/login");
  return (
    <>
      <PageHeader title="Review queue" description="Campaigns waiting for a decision, oldest first." />
      <ReviewQueue basePath="/staff/queue" searchParams={await searchParams} />
    </>
  );
}
