import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-14 px-4 pt-6 pb-24 sm:px-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-[22rem] rounded-[2rem]" />
      <div className="space-y-3">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-5 w-full max-w-2xl" />
        <Skeleton className="h-5 w-2/3 max-w-xl" />
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="aspect-[3/4.3] rounded-[1.6rem]" />
        ))}
      </div>
    </div>
  );
}
