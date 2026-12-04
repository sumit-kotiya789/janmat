import { Globe, type GlobeProps } from "@/components/map/globe";

/**
 * Full-width seat header: the globe flies to the seat behind the headline. The overlay lets pointer
 * events through to the map except on its own links and buttons.
 */
export function SeatStage({
  globe,
  top,
  children,
}: {
  globe: GlobeProps;
  top?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="relative isolate h-[clamp(620px,88svh,940px)] overflow-hidden text-white">
      <Globe {...globe} className="absolute inset-0 -z-10" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_top,#05040f_0%,rgb(5_4_15/0.8)_30%,transparent_62%)] lg:bg-[linear-gradient(to_top,#05040f_0%,rgb(5_4_15/0.55)_28%,transparent_55%),linear-gradient(to_right,rgb(5_4_15/0.85)_0%,rgb(5_4_15/0.35)_38%,transparent_58%)]"
      />
      <div className="pointer-events-none mx-auto flex h-full max-w-7xl flex-col justify-between px-4 pt-5 pb-10 sm:px-6 sm:pb-14 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <div>{top}</div>
        <div className="stage-reveal max-w-3xl">{children}</div>
      </div>
    </section>
  );
}
