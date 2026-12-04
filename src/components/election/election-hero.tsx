import Link from "next/link";
import { MapPin } from "lucide-react";
import { StatusBadge } from "@/components/election/status-badge";
import { ElectionSchedule } from "@/components/election/election-meta";
import { seatPath, type ElectionView } from "@/lib/elections/dto";

/** Status, seat, title and dates, in white for a dark backdrop (banner or globe). */
export function ElectionHeadline({ election: e, children }: { election: ElectionView; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={e.status} className="bg-white/10 text-white ring-white/25 backdrop-blur" />
        {e.seat.slug ? (
          <Link
            href={seatPath(e.seat)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/20 backdrop-blur ring-inset hover:bg-white/20"
          >
            <MapPin className="size-3" aria-hidden="true" /> {e.seat.name}
            {e.seat.nameLocal ? ` (${e.seat.nameLocal})` : ""} · {e.seat.stateName}
          </Link>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/20 ring-inset">
            <MapPin className="size-3" aria-hidden="true" /> {e.seat.name} · {e.seat.stateName}
          </span>
        )}
      </div>
      <h1 className="font-display max-w-4xl text-5xl leading-[0.92] font-extrabold text-balance sm:text-7xl">
        {e.title}
      </h1>
      <div className="[&_p]:text-white/75">
        <ElectionSchedule startAt={e.startAt} endAt={e.endAt} timezone={e.timezone} />
      </div>
      {children}
    </div>
  );
}

/** Banner + headline block used by previews (wizard, review). The public pages put the headline over the globe. */
export function ElectionHero({ election: e, children }: { election: ElectionView; children?: React.ReactNode }) {
  return (
    <header className="border-border bg-ink relative isolate overflow-hidden rounded-[2rem] border text-white">
      {e.bannerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.bannerUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-55" />
      ) : (
        <div className="mesh-bg grain absolute inset-0 -z-10 opacity-80" />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0f0c24] via-[#0f0c24]/70 to-[#0f0c24]/10" />
      <div className="flex min-h-[18rem] flex-col justify-end p-6 sm:p-10">
        <ElectionHeadline election={e}>{children}</ElectionHeadline>
      </div>
    </header>
  );
}
