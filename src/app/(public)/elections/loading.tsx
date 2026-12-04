import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-10 pb-24 sm:px-6" aria-busy="true" aria-label="Loading elections">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="mt-3 h-24 w-80 rounded-2xl" />
      <Skeleton className="mt-10 h-13 w-full rounded-2xl" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="border-border overflow-hidden rounded-[1.75rem] border">
            <Skeleton className="h-40 rounded-none" />
            <div className="space-y-3 p-5">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
