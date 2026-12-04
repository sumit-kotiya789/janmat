import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicElection } from "@/lib/elections/queries";
import { ElectionBody } from "@/components/election/election-body";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getPublicElection((await params).slug);
  if (!data) return { title: "Poll not found" };
  return {
    title: data.view.title,
    description: data.view.description.slice(0, 160),
    openGraph: { title: data.view.title, description: data.view.description.slice(0, 160) },
  };
}

export default async function ElectionPage({ params }: Props) {
  const data = await getPublicElection((await params).slug);
  if (!data) notFound();
  return (
    <div className="mx-auto w-full max-w-7xl space-y-14 px-4 pt-6 pb-32 sm:px-6">
      <ElectionBody data={data} />
    </div>
  );
}
