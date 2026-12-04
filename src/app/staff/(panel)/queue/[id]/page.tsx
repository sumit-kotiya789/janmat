import type { Metadata } from "next";
import { requirePageRole } from "@/lib/auth/guard";
import { ReviewDetail } from "@/components/review/review-detail";

export const metadata: Metadata = { title: "Review campaign" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageRole(["STAFF", "ADMIN"], "/staff/login");
  return <ReviewDetail user={user} id={(await params).id} basePath="/staff/queue" />;
}
