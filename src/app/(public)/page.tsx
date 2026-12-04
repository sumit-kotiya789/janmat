import Link from "next/link";
import { ArrowRight, Cookie, Fingerprint, Network, Vote } from "lucide-react";
import { db } from "@/lib/db";
import { listPublicElections, publicWhere } from "@/lib/elections/queries";
import { CATEGORIES } from "@/lib/constants";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { ElectionCard } from "@/components/election/election-card";
import { Reveal, Stagger, StaggerItem } from "@/components/animation/reveal";

export default async function HomePage() {
  const now = new Date();
  const [elections, votes, liveNow, live, upcoming] = await Promise.all([
    db.election.count({ where: { status: { in: ["APPROVED", "LIVE", "CLOSED"] } } }),
    db.vote.count(),
    db.election.count({ where: publicWhere({ status: "live" }, now) }),
    listPublicElections({ status: "live", pageSize: 3 }),
    listPublicElections({ status: "upcoming", pageSize: 3 }),
  ]);
  const featured = [...live.items, ...upcoming.items].slice(0, 3);

  return (
    <>
      <Hero stats={{ elections, votes, liveNow }} />

      {/* Category marquee */}
      <div className="border-border bg-ink overflow-hidden border-y py-4 text-white" aria-hidden="true">
        <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-10">
          {[...CATEGORIES, ...CATEGORIES, ...CATEGORIES].map((c, i) => (
            <span key={i} className="font-stencil flex items-center gap-10 text-2xl tracking-[0.18em] uppercase">
              {c} <Vote className="size-5 text-[var(--marigold)]" />
            </span>
          ))}
        </div>
      </div>

      {featured.length ? (
        <section aria-labelledby="featured-h" className="mx-auto w-full max-w-7xl px-4 pt-24 sm:px-6">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <Reveal>
              <p className="font-stencil text-primary text-lg tracking-[0.2em] uppercase">On the ballot now</p>
              <h2 id="featured-h" className="font-display text-6xl leading-[0.88] font-extrabold sm:text-7xl">
                Cast your vote
              </h2>
            </Reveal>
            <Link href="/elections" className="group inline-flex items-center gap-2 text-lg font-bold">
              All elections <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((e) => (
              <StaggerItem key={e.id} className="h-full">
                <ElectionCard election={e} now={now.getTime()} />
              </StaggerItem>
            ))}
          </Stagger>
        </section>
      ) : null}

      <HowItWorks />

      <section aria-labelledby="fair-h" className="mx-auto w-full max-w-7xl px-4 pb-24 sm:px-6">
        <div className="bg-ink relative isolate overflow-hidden rounded-[2.5rem] p-8 text-white sm:p-14">
          <div className="mesh-bg grain absolute inset-0 -z-10 opacity-40" />
          <Reveal>
            <p className="font-stencil text-lg tracking-[0.2em] text-[var(--marigold)] uppercase">Fair by design</p>
            <h2 id="fair-h" className="font-display max-w-3xl text-6xl leading-[0.88] font-extrabold sm:text-7xl">
              One person, one vote. No sign-up.
            </h2>
            <p className="mt-4 max-w-2xl text-lg text-white/70">
              Each ballot is checked three ways, and we only keep salted hashes, never your IP address or device
              details. It&apos;s built for community votes, not legally binding elections.{" "}
              <Link href="/about#integrity" className="font-semibold text-white underline underline-offset-4">
                Read exactly how it works
              </Link>
              .
            </p>
          </Reveal>
          <Stagger className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: Cookie,
                title: "Signed voter cookie",
                body: "A private, signed token in your browser remembers you voted.",
              },
              {
                icon: Fingerprint,
                title: "Device fingerprint",
                body: "Clearing cookies or opening a private window isn't enough to vote twice.",
              },
              {
                icon: Network,
                title: "Network limit",
                body: "Organisers can cap votes per network to stop ballot-stuffing.",
              },
            ].map((f) => (
              <StaggerItem key={f.title}>
                <div className="h-full rounded-3xl bg-white/8 p-6 ring-1 ring-white/15 backdrop-blur transition hover:-translate-y-1 hover:bg-white/12">
                  <f.icon className="size-7 text-[var(--marigold)]" aria-hidden="true" />
                  <h3 className="font-display mt-4 text-3xl font-extrabold">{f.title}</h3>
                  <p className="mt-1 text-white/70">{f.body}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-28 text-center sm:px-6">
        <Reveal>
          <h2 className="font-display text-6xl leading-[0.88] font-extrabold sm:text-8xl">Got something to decide?</h2>
          <p className="text-muted-foreground mx-auto mt-4 max-w-xl text-lg">
            Create a free account, build your ballot and send it for review. A reviewer checks it before it goes live.
          </p>
          <Link
            href="/register"
            className="group bg-primary text-primary-foreground mt-8 inline-flex h-14 items-center gap-2 rounded-2xl px-8 text-lg font-bold shadow-[0_18px_40px_-14px_var(--primary)] transition hover:-translate-y-1"
          >
            Start an election <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
          </Link>
        </Reveal>
      </section>
    </>
  );
}
