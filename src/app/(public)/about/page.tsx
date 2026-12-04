import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Cookie, Fingerprint, Landmark, Network, ShieldCheck } from "lucide-react";
import { Reveal } from "@/components/animation/reveal";
import { DISCLAIMER, SITE_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "How it works",
  description: "How seat polls work, how we stop double-voting, and why this is not an official election.",
};

const FAQ = [
  {
    q: "Do voters need an account?",
    a: "No. Anyone can vote while a poll is open. Only people who start a poll register, so we can contact them about it.",
  },
  {
    q: "Can I change my vote?",
    a: "No. Votes are final the moment they're cast. The database refuses edits to recorded votes.",
  },
  {
    q: "Who can see how I voted?",
    a: "Nobody. Votes aren't linked to names, emails or IP addresses. We only keep one-way salted hashes to spot repeat voters, scoped to each election.",
  },
  {
    q: "When are results shown?",
    a: "The person who started the poll chooses: live while voting is open, or sealed until it closes. Around polling day results pause for the whole state, as election law requires.",
  },
  {
    q: "Can a seat have more than one poll?",
    a: "Not at the same time. Each Vidhan Sabha seat has at most one upcoming or live poll. Once it closes, anyone can start the next one.",
  },
  {
    q: "Why does my poll need approval?",
    a: "A reviewer checks every poll before it goes public: that it's for the right seat, the main candidates are all on the ballot and nothing is abusive. If something needs fixing you'll get specific notes and can resubmit.",
  },
];

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-12 pb-28 sm:px-6">
      <Reveal>
        <p className="font-stencil text-primary text-lg tracking-[0.2em] uppercase">How it works</p>
        <h1 className="font-display text-7xl leading-[0.85] font-extrabold sm:text-8xl">Janmat, seat by seat.</h1>
        <p className="text-muted-foreground mt-6 max-w-2xl text-xl">
          {SITE_NAME} runs public opinion polls for every Vidhan Sabha seat in India. Anyone can start a poll for a
          seat, a reviewer approves it, and voters take part with a single tap.
        </p>
      </Reveal>

      <section id="legal" aria-labelledby="legal-h" className="mt-16 scroll-mt-24">
        <Reveal>
          <div className="border-border bg-card flex gap-4 rounded-3xl border p-6">
            <Landmark className="text-primary mt-1 size-6 shrink-0" aria-hidden="true" />
            <div className="space-y-3">
              <h2 id="legal-h" className="text-lg font-bold">
                Not an official election{" "}
                <span className="bg-upcoming/15 ml-2 rounded-md px-2 py-0.5 align-middle text-xs font-semibold">
                  Draft text, pending legal review
                </span>
              </h2>
              <p>{DISCLAIMER}</p>
              <p className="text-muted-foreground">
                Election law (Sections 126 and 126A of the Representation of the People Act, 1951) bans publishing
                opinion-poll and exit-poll results around polling. During those periods voting and results are paused
                for the whole state, including past results. Content about candidates is moderated, and anything
                defamatory is removed.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <section id="integrity" aria-labelledby="integrity-h" className="mt-20 scroll-mt-24">
        <Reveal>
          <h2 id="integrity-h" className="font-display text-5xl font-extrabold sm:text-6xl">
            How we stop double-voting
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl text-lg">
            Every vote is checked against three independent signals. If any of them has already voted in this election,
            the ballot is refused with a friendly message. The database enforces this too, so two simultaneous clicks
            can&apos;t both count.
          </p>
        </Reveal>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Cookie,
              title: "Signed cookie",
              body: "A random, signed token stored in your browser for a year. It can't be forged, but it can be cleared.",
            },
            {
              icon: Fingerprint,
              title: "Browser fingerprint",
              body: "Computed on your device by open-source FingerprintJS. Catches private windows and cleared cookies, though not a different browser or device.",
            },
            {
              icon: Network,
              title: "Network address",
              body: "Each poll allows a few votes per network (5 by default), because mobile carriers put many phones behind one address.",
            },
          ].map((f, i) => (
            <Reveal key={f.title} delay={i * 0.08}>
              <div className="border-border bg-card h-full rounded-3xl border p-6">
                <f.icon className="text-primary size-7" aria-hidden="true" />
                <h3 className="font-display mt-4 text-3xl font-extrabold">{f.title}</h3>
                <p className="text-muted-foreground mt-1">{f.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-6">
          <div className="border-upcoming/50 bg-upcoming/10 flex gap-4 rounded-3xl border p-6">
            <AlertTriangle className="text-upcoming mt-1 size-6 shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-lg font-bold">The honest limits</h3>
              <p className="mt-1">
                This is <strong>low-to-medium security</strong>. Voters don&apos;t sign up, so a determined person with
                several devices and networks (for example a phone on mobile data plus a laptop on Wi-Fi) could vote more
                than once, and organised groups can push numbers up. Treat results as an indication of opinion among the
                people who chose to vote here, not as a survey or a forecast.
              </p>
            </div>
          </div>
        </Reveal>
        <Reveal className="mt-6">
          <div className="border-live/40 bg-live/10 flex gap-4 rounded-3xl border p-6">
            <ShieldCheck className="text-live mt-1 size-6 shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-lg font-bold">What we store</h3>
              <p className="mt-1">
                For each vote: the election, the candidate, and three salted one-way hashes. We never store your IP
                address, fingerprint, name or email, and hashes are different for every election, so votes can&apos;t be
                linked across elections.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <section aria-labelledby="faq-h" className="mt-20">
        <h2 id="faq-h" className="font-display text-5xl font-extrabold sm:text-6xl">
          Questions
        </h2>
        <div className="mt-6 space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="group border-border bg-card rounded-2xl border p-5 open:shadow-lg">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold">
                {f.q}
                <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="text-muted-foreground mt-3">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="mt-16 flex flex-wrap gap-3">
        <Link
          href="/seats"
          className="bg-primary text-primary-foreground inline-flex h-12 items-center rounded-xl px-6 font-bold transition hover:-translate-y-0.5"
        >
          Find your seat
        </Link>
        <Link
          href="/register"
          className="border-border bg-card inline-flex h-12 items-center rounded-xl border px-6 font-bold transition hover:-translate-y-0.5"
        >
          Start a poll
        </Link>
      </div>
    </div>
  );
}
