"use client";

import { useEffect, useRef } from "react";
import { BarChart3, ClipboardCheck, PenLine, Vote } from "lucide-react";
import { onLenis } from "@/components/animation/smooth-scroll";

const STEPS = [
  {
    icon: PenLine,
    title: "Pick a seat, build the ballot",
    body: "Choose the state and Vidhan Sabha seat, then add the candidates with photos, parties and their promises.",
  },
  {
    icon: ClipboardCheck,
    title: "Quick review",
    body: "A reviewer checks it's fair and complete, with every main candidate on the ballot. Each seat gets one poll at a time.",
  },
  {
    icon: Vote,
    title: "Share the seat link",
    body: "Voters open the seat page on any phone. No account needed, one vote per person, checked three ways.",
  },
  {
    icon: BarChart3,
    title: "Watch it count",
    body: "Results count up live or stay sealed until the end. Around polling day they pause, as election law requires.",
  },
];

/**
 * Scroll-scrubbed timeline (GSAP + ScrollTrigger, loaded lazily and synced with Lenis).
 * With reduced motion the steps are simply shown.
 */
export function HowItWorks() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ctx: { revert(): void } | undefined;
    let offLenis: (() => void) | undefined;
    let offScroll: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled || !root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      offLenis = onLenis((lenis) => {
        offScroll = lenis.on("scroll", ScrollTrigger.update);
      });
      ctx = gsap.context(() => {
        gsap.fromTo(
          "[data-hiw-line]",
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: { trigger: "[data-hiw-list]", start: "top 70%", end: "bottom 60%", scrub: 0.6 },
          },
        );
        gsap.utils.toArray<HTMLElement>("[data-hiw-step]").forEach((el) => {
          gsap.from(el, {
            opacity: 0.15,
            x: 40,
            duration: 0.8,
            ease: "power3.out",
            scrollTrigger: { trigger: el, start: "top 78%", toggleActions: "play none none reverse" },
          });
          gsap.from(el.querySelector("[data-hiw-dot]"), {
            scale: 0,
            rotate: -90,
            duration: 0.6,
            ease: "back.out(2.2)",
            scrollTrigger: { trigger: el, start: "top 75%", toggleActions: "play none none reverse" },
          });
        });
      }, root);
    })();
    return () => {
      cancelled = true;
      offLenis?.();
      offScroll?.();
      ctx?.revert();
    };
  }, []);

  return (
    <section
      ref={root}
      aria-labelledby="hiw-h"
      className="mx-auto grid max-w-7xl gap-12 px-4 py-28 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]"
    >
      <div className="lg:sticky lg:top-28 lg:self-start">
        <p className="font-stencil text-primary text-lg tracking-[0.2em] uppercase">How it works</p>
        <h2 id="hiw-h" className="font-display mt-2 text-6xl leading-[0.88] font-extrabold sm:text-7xl">
          From seat to result in four steps.
        </h2>
        <p className="text-muted-foreground mt-5 max-w-md text-lg">
          Anyone can start a poll for any Vidhan Sabha seat. It goes live only after our team approves it.
        </p>
      </div>
      <ol data-hiw-list className="relative space-y-14 pl-14">
        <span aria-hidden="true" className="bg-border absolute top-2 bottom-2 left-[1.15rem] w-1 rounded-full" />
        <span
          aria-hidden="true"
          data-hiw-line
          className="from-primary absolute top-2 bottom-2 left-[1.15rem] w-1 origin-top rounded-full bg-gradient-to-b to-[var(--marigold)]"
        />
        {STEPS.map((s, i) => (
          <li key={s.title} data-hiw-step className="relative">
            <span
              data-hiw-dot
              className="bg-card ring-primary absolute top-0 -left-14 flex size-10 items-center justify-center rounded-2xl shadow-lg ring-2"
            >
              <s.icon className="text-primary size-5" aria-hidden="true" />
            </span>
            <p className="text-muted-foreground font-stencil text-sm tracking-widest">STEP {i + 1}</p>
            <h3 className="font-display text-4xl leading-none font-extrabold">{s.title}</h3>
            <p className="text-muted-foreground mt-2 max-w-md text-lg">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
