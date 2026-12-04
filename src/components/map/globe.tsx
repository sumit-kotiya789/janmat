"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  GeoJSONSource,
  JumpToOptions,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  PaddingOptions,
  StyleSpecification,
} from "maplibre-gl";
import type { ExpressionSpecification } from "@maplibre/maplibre-gl-style-spec";
import { Crosshair, Minus, Plus, SkipForward } from "lucide-react";
import { bboxOf, boxSize, loadTopo, type Box, type Collection } from "@/components/map/geo";
import { cn } from "@/lib/utils";

export type GlobeSeat = { no: number; name: string; local: string | null; point: [number, number]; approx: boolean };
export type GlobeMarker = { href: string; point: [number, number]; label: string; live: boolean };
export type GlobeProps = {
  /** seat: space → India → state → the seat, raised. state: fly to the state. india: spin to India. */
  mode: "seat" | "state" | "india";
  state?: { slug: string; name: string };
  seat?: GlobeSeat;
  /** [number, slug, name] of the state's seats, for hover names and links. */
  seats?: [number, string, string][];
  /** [slug, name] of every state (india mode). */
  states?: [string, string][];
  /** Seat number → poll status, to tint seats with a poll. */
  activity?: Record<number, "LIVE" | "APPROVED">;
  markers?: GlobeMarker[];
  label: string;
  className?: string;
};

type Phase = "loading" | "intro" | "ready" | "failed";
type Saved = { state: string | null; t: number; camera: JumpToOptions };

const EMPTY: Collection = { type: "FeatureCollection", features: [] };
const INDIA_BOX: Box = [68.1, 6.7, 97.4, 35.6];
const CAMERA_KEY = "janmat:camera";
const ATTRIBUTION =
  '<a href="https://github.com/datta07/INDIAN-SHAPEFILES" target="_blank" rel="noreferrer">INDIAN-SHAPEFILES</a> · <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>';
// Brand purple on deep space; status colours match --live / --upcoming (dark theme). No party colours.
const C = {
  ocean: "#0b0925",
  land: "#191442",
  india: "#2a2066",
  border: "#3b3285",
  region: "#a78bfa",
  seatLine: "#c4b5fd",
  seat: "#8b6dff",
  top: "#f5f3ff",
  live: "#2fd8b4",
  upcoming: "#ffc247",
};

function buildStyle(): StyleSpecification {
  const activity: ExpressionSpecification = ["coalesce", ["feature-state", "activity"], "none"];
  const hover: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
  return {
    version: 8,
    projection: { type: "globe" },
    sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 8, 0] },
    sources: {
      world: { type: "geojson", data: EMPTY },
      india: { type: "geojson", data: EMPTY, promoteId: "s" },
      seats: { type: "geojson", data: EMPTY, promoteId: "n" },
      region: { type: "geojson", data: EMPTY },
      focus: { type: "geojson", data: EMPTY },
    },
    layers: [
      { id: "ocean", type: "background", paint: { "background-color": C.ocean } },
      {
        id: "land",
        type: "fill",
        source: "world",
        paint: { "fill-color": ["case", ["==", ["get", "i"], 1], C.india, C.land] },
      },
      { id: "borders", type: "line", source: "world", paint: { "line-color": C.border, "line-width": 0.6 } },
      {
        id: "states-fill",
        type: "fill",
        source: "india",
        paint: { "fill-color": C.region, "fill-opacity": ["case", hover, 0.22, 0] },
      },
      {
        id: "states-line",
        type: "line",
        source: "india",
        paint: {
          "line-color": C.region,
          "line-opacity": 0.4,
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.4, 6, 1.2],
        },
      },
      {
        id: "seats-fill",
        type: "fill",
        source: "seats",
        paint: {
          "fill-color": ["match", activity, "LIVE", C.live, "APPROVED", C.upcoming, C.seat],
          "fill-opacity": ["case", hover, 0.42, ["match", activity, "LIVE", 0.38, "APPROVED", 0.3, 0.05]],
          "fill-opacity-transition": { duration: 150 },
        },
      },
      {
        id: "seats-line",
        type: "line",
        source: "seats",
        paint: {
          "line-color": C.seatLine,
          "line-opacity": 0,
          "line-opacity-transition": { duration: 1200 },
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.3, 10, 1],
        },
      },
      {
        id: "region-line",
        type: "line",
        source: "region",
        paint: {
          "line-color": C.region,
          "line-width": 2,
          "line-blur": 1,
          "line-opacity": 0,
          "line-opacity-transition": { duration: 900 },
        },
      },
      {
        id: "focus-glow",
        type: "line",
        source: "focus",
        paint: {
          "line-color": C.seat,
          "line-width": 14,
          "line-blur": 12,
          "line-opacity": 0,
          "line-opacity-transition": { duration: 900 },
        },
      },
      {
        id: "focus-extrude",
        type: "fill-extrusion",
        source: "focus",
        paint: {
          "fill-extrusion-color": C.seat,
          "fill-extrusion-height": 0,
          "fill-extrusion-opacity": 0.9,
        },
      },
      {
        id: "focus-line",
        type: "line",
        source: "focus",
        paint: {
          "line-color": C.top,
          "line-width": 1.6,
          "line-opacity": 0,
          "line-opacity-transition": { duration: 900 },
        },
      },
    ],
  };
}

function readSaved(): Saved | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(CAMERA_KEY) ?? "null") as Saved | null;
    return s && Date.now() - s.t < 30 * 60_000 ? s : null;
  } catch {
    return null;
  }
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Builds `<div><span>{title}</span><small>{sub}</small></div>` with textContent (names come from the database). */
function pinElement(title: string, sub: string, approx: boolean) {
  const root = document.createElement("div");
  root.className = "globe-pin";
  const card = document.createElement("div");
  card.className = "globe-pin-card";
  const t = document.createElement("strong");
  t.textContent = title;
  const s = document.createElement("small");
  s.textContent = sub;
  card.append(t, s);
  const stem = document.createElement("span");
  stem.className = "globe-pin-stem";
  const dot = document.createElement("span");
  dot.className = approx ? "globe-pin-dot is-approx" : "globe-pin-dot";
  root.append(card, stem, dot);
  return root;
}

/**
 * Interactive WebGL globe of India's seats (MapLibre, globe projection, our own GeoJSON; no map tiles,
 * so India's boundary is the official one). Plays a camera intro, then lets people drag, zoom, hover
 * seats and click through to them. Respects prefers-reduced-motion; any drag or zoom ends the intro.
 */
export function Globe({ mode, state, seat, seats, states, activity, markers, label, className }: GlobeProps) {
  const box = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const controls = useRef<{ skip(): void; recenter(): void; zoom(by: number): void } | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const router = useRouter();

  useEffect(() => {
    const el = box.current!;
    let map: MapLibreMap | undefined;
    let dead = false;
    let revealed = false;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const data = Promise.all([
      loadTopo("/geo/world.json", "countries"),
      loadTopo("/geo/india.json", "states"),
      state ? loadTopo(`/geo/ac/${state.slug}.json`, "seats") : Promise.resolve(EMPTY),
    ]);

    const run = async () => {
      const ml = await import("maplibre-gl");
      if (dead) return;
      ml.setWorkerUrl(`/vendor/maplibre-gl-worker-${ml.getVersion()}.mjs`);
      const saved = readSaved();
      const w = el.clientWidth;
      const h = el.clientHeight;
      const wide = w >= 1024;
      // Globe diameter ≈ 512·2^z/π px: fit ~80% of the shorter side.
      const space: JumpToOptions = {
        center: [mode === "india" ? 25 : 40, 14],
        zoom: Math.log2((Math.min(w, h) * 0.8 * Math.PI) / 512),
        bearing: 0,
        pitch: 0,
      };
      const indiaView: JumpToOptions = { center: [80.5, 22.5], zoom: 3.2, bearing: 0, pitch: 0 };
      // Coming from another page of the same state, continue from where its map was.
      const continued = mode === "seat" && saved?.state === state?.slug ? saved!.camera : null;
      const start = mode === "india" ? space : mode === "state" ? (saved?.camera ?? indiaView) : (continued ?? space);

      map = new ml.Map({
        container: el,
        style: buildStyle(),
        ...start,
        attributionControl: { compact: true, customAttribution: ATTRIBUTION },
        cooperativeGestures: true,
        maxPitch: 70,
        renderWorldCopies: false,
        fadeDuration: 0,
      });
      const m = map;
      m.on("error", (e) => console.error("[globe]", e.error));
      const loaded = m.once("load");
      const [world, india, acs] = await Promise.all([data, loaded]).then(([d]) => d);
      if (dead) return;

      const focus = seat ? acs.features.filter((f) => f.properties.n === seat.no) : [];
      const region = india.features.filter((f) => f.properties.s === state?.slug);
      (m.getSource("world") as GeoJSONSource).setData(world);
      (m.getSource("india") as GeoJSONSource).setData(india);
      (m.getSource("seats") as GeoJSONSource).setData(acs);
      (m.getSource("region") as GeoJSONSource).setData({ type: "FeatureCollection", features: region });
      (m.getSource("focus") as GeoJSONSource).setData({ type: "FeatureCollection", features: focus });
      for (const [no, status] of Object.entries(activity ?? {})) {
        m.setFeatureState({ source: "seats", id: Number(no) }, { activity: status });
      }

      const pad = (): PaddingOptions =>
        mode === "seat"
          ? wide
            ? { top: 110, right: 90, bottom: Math.round(h * 0.3), left: Math.round(w * 0.46) }
            : { top: 90, right: 28, bottom: Math.round(h * 0.55), left: 28 }
          : mode === "india" && wide
            ? { top: 60, right: 40, bottom: 60, left: Math.round(w * 0.42) }
            : { top: 36, right: 36, bottom: 36, left: 36 };
      const stateBox = bboxOf(region) ?? INDIA_BOX;
      const seatBox: Box | null = focus.length
        ? bboxOf(focus)
        : seat
          ? [seat.point[0] - 0.15, seat.point[1] - 0.12, seat.point[0] + 0.15, seat.point[1] + 0.12]
          : null;
      // cameraForBounds frames the box flat; the seat view then tilts (it returns no pitch of its own).
      const target = (): JumpToOptions => {
        const seatView = mode === "seat" && seatBox;
        const pitch = seatView ? (focus.length ? 52 : 35) : 0;
        const cam = m.cameraForBounds(seatView ? seatBox : mode === "india" ? INDIA_BOX : stateBox, {
          padding: pad(),
          bearing: seatView ? -14 : 0,
          maxZoom: seatView ? (focus.length ? 12 : 9.5) : 8,
        });
        return cam ? { ...cam, pitch } : indiaView;
      };

      // Seat label pin.
      let pin: HTMLElement | null = null;
      if (seat) {
        const sub = seat.approx ? `#${seat.no} · approximate location` : `#${seat.no} · ${state?.name ?? ""}`;
        pin = pinElement(seat.local ? `${seat.name} · ${seat.local}` : seat.name, sub, seat.approx);
        new ml.Marker({ element: pin, anchor: "bottom" }).setLngLat(seat.point).addTo(m);
      }
      // Poll markers (home globe).
      for (const mk of markers ?? []) {
        const a = document.createElement("a");
        a.href = mk.href;
        a.className = mk.live ? "globe-marker is-live" : "globe-marker";
        a.setAttribute("aria-label", mk.label);
        const name = document.createElement("span");
        name.textContent = mk.label;
        a.append(name);
        a.addEventListener("click", (e) => {
          e.preventDefault();
          router.push(mk.href);
        });
        new ml.Marker({ element: a }).setLngLat(mk.point).addTo(m);
      }

      const reveal = (instant: boolean) => {
        if (revealed) return;
        revealed = true;
        m.setPaintProperty("seats-line", "line-opacity", mode === "india" ? 0 : 0.45);
        m.setPaintProperty("region-line", "line-opacity", 0.9);
        m.setPaintProperty("focus-line", "line-opacity", 1);
        m.setPaintProperty("focus-glow", "line-opacity", 0.75);
        pin?.setAttribute("data-on", "");
        setPhase("ready");
        if (!seatBox || !focus.length) return;
        const height = Math.min(6000, Math.max(250, boxSize(seatBox) * 0.09));
        if (instant) return m.setPaintProperty("focus-extrude", "fill-extrusion-height", height);
        const t0 = performance.now();
        const grow = (t: number) => {
          if (dead) return;
          const k = Math.min(1, (t - t0) / 1100);
          m.setPaintProperty("focus-extrude", "fill-extrusion-height", height * easeOut(k));
          if (k < 1) requestAnimationFrame(grow);
        };
        requestAnimationFrame(grow);
      };
      const step = (move: () => void) =>
        new Promise<void>((done) => {
          if (revealed || dead) return done();
          m.once("moveend", () => done());
          move();
        });
      const interrupt = (e: { originalEvent?: unknown }) => {
        if (e.originalEvent && !revealed) {
          m.stop();
          reveal(true);
        }
      };
      for (const ev of ["dragstart", "zoomstart", "rotatestart", "pitchstart"] as const) m.on(ev, interrupt);
      controls.current = {
        skip() {
          if (revealed) return;
          m.stop();
          m.jumpTo(target());
          reveal(true);
        },
        recenter: () => m.flyTo({ ...target(), duration: 1400 }),
        zoom: (by) => m.easeTo({ zoom: m.getZoom() + by, duration: 300 }),
      };

      // Hover names and click-through: seats inside a state, states on the India globe.
      const lookup =
        mode === "india"
          ? new Map((states ?? []).map(([slug, name]) => [slug, { href: `/${slug}`, text: name }]))
          : new Map(
              (seats ?? []).map(([no, slug, name]) => [
                no,
                {
                  href: `/${state!.slug}/${slug}`,
                  text: no === seat?.no ? `${name} · you are here` : `${name} · #${no}`,
                },
              ]),
            );
      const layer = mode === "india" ? "states-fill" : "seats-fill";
      const source = mode === "india" ? "india" : "seats";
      let hovered: string | number | undefined;
      const clear = () => {
        if (hovered !== undefined) m.setFeatureState({ source, id: hovered }, { hover: false });
        hovered = undefined;
        m.getCanvas().style.cursor = "";
        tip.current?.setAttribute("hidden", "");
      };
      m.on("mousemove", layer, (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.id;
        const item = id === undefined ? undefined : lookup.get(id as never);
        if (!item) return clear();
        if (hovered !== id) {
          clear();
          hovered = id;
          m.setFeatureState({ source, id: hovered! }, { hover: true });
        }
        m.getCanvas().style.cursor = "pointer";
        const t = tip.current;
        if (t) {
          t.textContent = item.text;
          t.style.transform = `translate(${e.point.x + 14}px, ${e.point.y + 14}px)`;
          t.removeAttribute("hidden");
        }
      });
      m.on("mouseleave", layer, clear);
      m.on("click", layer, (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.id;
        const item = id === undefined ? undefined : lookup.get(id as never);
        if (item && !(mode === "seat" && id === seat?.no)) router.push(item.href);
      });

      // The intro.
      if (reduce) {
        m.jumpTo(target());
        return reveal(true);
      }
      setPhase("intro");
      if (mode === "india") {
        await step(() => m.easeTo({ ...target(), duration: 2600, easing: easeInOut }));
      } else if (mode === "state") {
        await step(() => m.flyTo({ ...target(), duration: saved ? 1400 : 2200 }));
      } else {
        if (saved?.state !== state?.slug) {
          await step(() => m.easeTo({ ...indiaView, duration: 2200, easing: easeInOut }));
          if (!revealed) m.setPaintProperty("region-line", "line-opacity", 0.9);
          await step(() => m.fitBounds(stateBox, { padding: pad(), duration: 1700, maxZoom: 7.5 }));
        }
        if (!revealed) m.setPaintProperty("seats-line", "line-opacity", 0.45);
        await step(() => m.flyTo({ ...target(), duration: saved?.state === state?.slug ? 1800 : 2300, curve: 1.3 }));
      }
      reveal(false);
    };

    run().catch(() => {
      if (!dead) setPhase("failed");
    });

    return () => {
      dead = true;
      controls.current = null;
      if (!map) return;
      const c = map.getCenter();
      try {
        const saved: Saved = {
          state: state?.slug ?? null,
          t: Date.now(),
          camera: { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() },
        };
        sessionStorage.setItem(CAMERA_KEY, JSON.stringify(saved));
      } catch {
        // storage full or blocked: next page plays the full intro
      }
      map.remove();
    };
    // The page's props don't change while it's open; re-running would replay the intro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, state?.slug, seat?.no]);

  const btn =
    "pointer-events-auto inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";
  return (
    <div className={cn("globe-space relative overflow-hidden", className)} role="region" aria-label={label}>
      <div aria-hidden="true" className="globe-stars absolute inset-0" />
      <div
        ref={box}
        className={cn(
          "absolute inset-0 transition-opacity duration-1000",
          phase === "loading" || phase === "failed" ? "opacity-0" : "opacity-100",
        )}
      />
      <div
        ref={tip}
        hidden
        role="tooltip"
        className="pointer-events-none absolute top-0 left-0 z-10 rounded-xl bg-[#0f0c24]/90 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-white shadow-lg ring-1 ring-white/15 backdrop-blur"
      />
      <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2 sm:top-6 sm:right-6">
        {phase === "intro" ? (
          <button
            type="button"
            onClick={() => controls.current?.skip()}
            className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <SkipForward className="size-4" aria-hidden="true" /> Skip intro
          </button>
        ) : null}
        {phase === "ready" ? (
          <>
            <button type="button" className={btn} onClick={() => controls.current?.zoom(1)} aria-label="Zoom in">
              <Plus className="size-4" />
            </button>
            <button type="button" className={btn} onClick={() => controls.current?.zoom(-1)} aria-label="Zoom out">
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => controls.current?.recenter()}
              aria-label="Recenter map"
            >
              <Crosshair className="size-4" />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
