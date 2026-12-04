import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div
      className="mx-auto w-full max-w-6xl space-y-8 px-4 pt-8 pb-24 sm:px-6"
      aria-busy="true"
      aria-label="Loading results"
    >
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-20 w-2/3 rounded-2xl" />
      <Skeleton className="h-44 rounded-[2rem]" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-80 rounded-[2rem]" />
        <Skeleton className="h-80 rounded-[2rem]" />
      </div>
    </div>
  );
}
