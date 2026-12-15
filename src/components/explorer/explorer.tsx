"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FeatureCollection } from "geojson";
import { ArrowRight, Globe2, LoaderCircle, X } from "lucide-react";
import { Combobox, type ComboOption } from "@/components/explorer/combobox";
import {
  MapController,
  type HoverInfo,
  type Insets,
  type SeatFeature,
  type SeatStatus,
  type StateFeature,
} from "@/components/explorer/controller";
import { areaKm2, formatArea, loadTopo, type Area } from "@/components/map/geo";
import { SATELLITE_TILES } from "@/lib/constants";

export type ExplorerState = { slug: string; name: string; nameHi: string; seats: number; activePolls: number };
type Props = {
  states: ExplorerState[];
  /** state slug → seat number → poll status, for seats with an upcoming or live poll */
  activity: Record<string, Record<number, SeatStatus>>;
  /** state slug → seat number → [lng, lat], for seats without a current boundary */
  approx: Record<string, Record<number, [number, number]>>;
  /** Seats matching ?q= (the home page search), each linking to its seat page */
  search?: Search | null;
};
type Search = {
  q: string;
  results: { href: string; name: string; place: string; activity: SeatStatus | null }[];
};
type ApiSeat = { number: number; name: string; nameLocal: string | null; slug: string; district: string };
type Seat = ApiSeat & { status: SeatStatus | null; feature: SeatFeature | null };
type StateData = { seats: Seat[]; boundaries: FeatureCollection };

const isMobile = () => matchMedia("(max-width: 767px)").matches;

// One request per state, shared by every caller; a failed one is evicted so Retry works.
const stateCache = new Map<string, Promise<StateData>>();
function loadState(slug: string, activity: Props["activity"], approx: Props["approx"]) {
  let p = stateCache.get(slug);
  if (!p) {
    p = Promise.all([
      loadTopo(`/geo/ac/${slug}.json`, "seats"),
      fetch(`/api/seats?state=${encodeURIComponent(slug)}`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{ seats: ApiSeat[] }>;
      }),
    ]).then(([topo, { seats }]) => {
      const shapes = new Map(topo.features.map((f) => [Number(f.properties.n), f]));
      const list = seats
        .map((s): Seat => {
          const shape = shapes.get(s.number);
          const pt = approx[slug]?.[s.number];
          const props = { n: s.number, name: s.name };
          const feature: SeatFeature | null = shape
            ? { type: "Feature", properties: props, geometry: shape.geometry as Area }
            : pt
              ? { type: "Feature", properties: props, geometry: { type: "Point", coordinates: pt } }
              : null;
          return { ...s, status: activity[slug]?.[s.number] ?? null, feature };
        })
        .sort((a, b) => a.number - b.number);
      const withShape = list.filter((s) => s.feature && s.feature.geometry.type !== "Point");
      return { seats: list, boundaries: { type: "FeatureCollection", features: withShape.map((s) => s.feature!) } };
    });
    p.catch(() => stateCache.delete(slug));
    stateCache.set(slug, p);
  }
  return p;
}

/**
 * Satellite globe of every Vidhan Sabha seat: pick a state, then a seat, and the camera flies there.
 * Seats with a poll are tinted; the info card links to the seat's poll or lets people start one.
 */
export function Explorer({ states, activity, approx, search: initialSearch }: Props) {
  const rootEl = useRef<HTMLElement>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const panelEl = useRef<HTMLDivElement>(null);
  const ctrl = useRef<MapController | null>(null);

  const [shapes, setShapes] = useState<StateFeature[] | null>(null);
  const [mapError, setMapError] = useState(false);
  const [stateSlug, setStateSlug] = useState<string | null>(null);
  const [data, setData] = useState<StateData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [seatNo, setSeatNo] = useState<number | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  const [search, setSearch] = useState(initialSearch ?? null);
  // The state the latest request belongs to, so slow responses for an old state are dropped.
  const pending = useRef<string | null>(null);

  const selectedState = states.find((s) => s.slug === stateSlug) ?? null;
  const seat = data?.seats.find((s) => s.number === seatNo) ?? null;

  // ------------------------------------------------------------ actions

  const fetchState = useCallback(
    (slug: string) => {
      pending.current = slug;
      setLoading(true);
      setLoadError(false);
      loadState(slug, activity, approx)
        .then((d) => {
          if (pending.current !== slug) return;
          setData(d);
          void ctrl.current?.setSeats(d.boundaries, activity[slug]);
        })
        .catch(() => pending.current === slug && setLoadError(true))
        .finally(() => pending.current === slug && setLoading(false));
    },
    [activity, approx],
  );

  const selectState = useCallback(
    (slug: string) => {
      const feature = shapes?.find((f) => f.properties.s === slug);
      if (!feature) return;
      setStateSlug(slug);
      setSheetCollapsed(false);
      setSeatNo(null);
      setData(null);
      void ctrl.current?.setSeats(null);
      ctrl.current?.focusState(feature);
      fetchState(slug);
    },
    [shapes, fetchState],
  );

  const selectSeat = useCallback(
    (no: number) => {
      const s = data?.seats.find((x) => x.number === no);
      if (!s) return;
      setSeatNo(no);
      // On phones, fold the pickers away so the sheet leaves room for the map.
      if (isMobile()) setSheetCollapsed(true);
      // Wait for the info card to render: on phones it makes the sheet taller, and the camera fit needs its height.
      const f = s.feature;
      if (f) requestAnimationFrame(() => requestAnimationFrame(() => ctrl.current?.focusSeat(f)));
    },
    [data],
  );

  const reset = useCallback(() => {
    pending.current = null;
    setStateSlug(null);
    setSheetCollapsed(false);
    setData(null);
    setSeatNo(null);
    setLoading(false);
    setLoadError(false);
    ctrl.current?.reset();
  }, []);

  // The map calls back through a ref, so it always sees the latest handlers.
  const handlers = useRef({ selectState, selectSeat });
  useEffect(() => {
    handlers.current = { selectState, selectSeat };
  });

  // ------------------------------------------------------------ map lifecycle

  useEffect(() => {
    let dead = false;
    let controller: MapController | null = null;
    const insets = (): Insets => {
      const panel = panelEl.current?.getBoundingClientRect();
      if (isMobile()) return { top: 24, bottom: (panel?.height ?? 0) + 24, left: 24, right: 24 };
      const left = panel ? panel.right - (rootEl.current?.getBoundingClientRect().left ?? 0) : 0;
      return { top: 40, bottom: 40, left: left + 40, right: 80 };
    };
    const names = new Map(states.map((s) => [s.slug, s.name]));

    (async () => {
      // Fetch the outlines while the map library downloads, not after.
      const indiaP = loadTopo("/geo/india.json", "states");
      const ml = await import("maplibre-gl");
      if (dead) return;
      ml.setWorkerUrl(`/vendor/maplibre-gl-worker-${ml.getVersion()}.mjs`);
      controller = new MapController(
        ml,
        mapEl.current!,
        {
          onStateClick: (slug) => handlers.current.selectState(slug),
          onSeatClick: (no) => handlers.current.selectSeat(no),
          onHover: setHover,
        },
        insets,
      );
      ctrl.current = controller;
      void controller.startIntro();
      const india = await indiaP;
      if (dead) return;
      const features = india.features
        .filter((f) => names.has(String(f.properties.s)))
        .map((f) => ({ ...f, properties: { s: String(f.properties.s), name: names.get(String(f.properties.s))! } }));
      setShapes(features as StateFeature[]);
      await controller.setStates({ type: "FeatureCollection", features });
    })().catch((e) => {
      console.error("[explorer]", e);
      if (!dead) setMapError(true);
    });

    return () => {
      dead = true;
      ctrl.current = null;
      controller?.destroy();
    };
  }, [states]);

  // Expose the panel's size: on phones the map's bottom controls sit above the sheet; on desktop the
  // info card stays below the panel on short screens.
  useEffect(() => {
    const el = panelEl.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const style = rootEl.current?.style;
      style?.setProperty("--sheet-height", `${isMobile() ? el.offsetHeight : 0}px`);
      style?.setProperty("--panel-bottom", `${el.offsetTop + el.offsetHeight}px`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ------------------------------------------------------------ options

  const stateOptions: ComboOption[] = useMemo(
    () =>
      states.map((s) => ({
        value: s.slug,
        label: s.name,
        keywords: s.nameHi,
        hint: s.activePolls
          ? `${s.seats} seats · ${s.activePolls} poll${s.activePolls === 1 ? "" : "s"}`
          : `${s.seats} seats`,
      })),
    [states],
  );
  const seatOptions: ComboOption[] = useMemo(
    () =>
      data?.seats.map((s) => ({
        value: String(s.number),
        label: `${s.number} - ${s.name}`,
        hint: s.district,
        keywords: s.nameLocal ?? undefined,
      })) ?? [],
    [data],
  );
  const statusCounts = useMemo(() => {
    const c = { LIVE: 0, APPROVED: 0 };
    for (const s of data?.seats ?? []) if (s.status) c[s.status]++;
    return c;
  }, [data]);

  const infoCard = seat && selectedState ? <InfoCard seat={seat} state={selectedState} /> : null;

  // ------------------------------------------------------------ render

  return (
    <section
      ref={rootEl}
      data-lenis-prevent
      aria-label="Map of India's Vidhan Sabha seats"
      className="explorer relative isolate h-[calc(100svh-4rem)] min-h-[34rem] w-full overflow-hidden bg-[#02040a] text-slate-200"
    >
      {/* Start the map's first downloads with the HTML, not after the JS runs (React moves these into <head>). */}
      <link rel="preload" href="/geo/india.json" as="fetch" crossOrigin="anonymous" />
      {URL.canParse(SATELLITE_TILES) ? (
        <link rel="preconnect" href={new URL(SATELLITE_TILES).origin} crossOrigin="anonymous" />
      ) : null}
      {/* MapLibre's own CSS sets position: relative on the map element, so it fills a positioned wrapper. */}
      <div className="absolute inset-0">
        <div ref={mapEl} className="h-full w-full" />
      </div>
      {/* soft vignette so the panels read well over bright imagery */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.45))]" />

      {hover && !isMobile() ? (
        <div
          className="explorer-glass-strong pointer-events-none absolute z-10 rounded-md px-2.5 py-1 text-xs whitespace-nowrap text-slate-100"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          {hover.label}
        </div>
      ) : null}

      {/* Control panel: top-left card on desktop, bottom sheet on phones */}
      <div
        ref={panelEl}
        className="explorer-glass animate-in fade-in slide-in-from-bottom-2 absolute z-20 flex flex-col duration-500 max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[70%] max-md:rounded-t-3xl max-md:border-b-0 max-md:pb-[max(1rem,env(safe-area-inset-bottom))] md:top-4 md:left-4 md:w-90 md:rounded-2xl"
      >
        <button
          type="button"
          onClick={() => setSheetCollapsed((c) => !c)}
          className="mx-auto mt-2 flex h-5 w-16 items-center justify-center md:hidden"
          aria-label={sheetCollapsed ? "Expand panel" : "Collapse panel"}
        >
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </button>

        <header className="flex items-center justify-between gap-3 px-5 pt-2 md:pt-5">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 shadow-lg shadow-orange-500/30">
              <Globe2 className="size-5 text-slate-950" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base leading-tight font-semibold text-white">Vidhan Sabha Explorer</h1>
              <p className="text-xs text-slate-400">Find your seat on the map</p>
            </div>
          </div>
          <button
            type="button"
            onClick={reset}
            disabled={!stateSlug}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:bg-white/10 disabled:pointer-events-none disabled:opacity-40"
          >
            Reset
          </button>
        </header>

        <div
          className={`grid transition-[grid-template-rows] duration-300 ${sheetCollapsed ? "max-md:grid-rows-[0fr]" : "grid-rows-[1fr]"}`}
        >
          <div className="min-h-0 overflow-y-auto overscroll-contain md:overflow-visible">
            <div className="space-y-4 p-5">
              {search ? (
                <SearchResults
                  search={search}
                  onClose={() => {
                    setSearch(null);
                    // No navigation: a server render would hand the map new props and rebuild it.
                    history.replaceState(null, "", "/seats");
                  }}
                />
              ) : null}
              {mapError ? (
                <ErrorNote message="The map couldn't load" onRetry={() => window.location.reload()} />
              ) : (
                <Combobox
                  label="Select state"
                  placeholder={shapes ? "Search states" : "Loading states…"}
                  options={stateOptions}
                  value={stateSlug}
                  onChange={selectState}
                  disabled={!shapes}
                  loading={!shapes}
                />
              )}

              <Combobox
                label="Select Vidhan Sabha"
                placeholder={
                  !selectedState ? "Choose a state first" : loading ? "Loading seats…" : "Search by name or number"
                }
                options={seatOptions}
                value={seatNo === null ? null : String(seatNo)}
                onChange={(v) => selectSeat(Number(v))}
                disabled={!data || loading}
                loading={loading}
              />

              {loadError && stateSlug ? (
                <ErrorNote message="This state's seats couldn't load" onRetry={() => fetchState(stateSlug)} />
              ) : null}

              {selectedState && !seat && data ? (
                <div className="animate-in fade-in space-y-2 text-xs leading-relaxed text-slate-400 duration-700">
                  <p>{data.seats.length} seats loaded. Pick one from the list or tap it on the map.</p>
                  {statusCounts.LIVE || statusCounts.APPROVED ? (
                    <p className="flex flex-wrap gap-x-4 gap-y-1">
                      {statusCounts.LIVE ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2 rounded-full bg-[#2fd8b4]" /> {statusCounts.LIVE} poll
                          {statusCounts.LIVE === 1 ? "" : "s"} live
                        </span>
                      ) : null}
                      {statusCounts.APPROVED ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2 rounded-full bg-[#ffc247]" /> {statusCounts.APPROVED} coming up
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* On phones the details live in the sheet, below the (collapsible) pickers */}
        {infoCard ? (
          <div className="border-t border-white/10 px-5 pt-4 pb-2 md:hidden">
            {infoCard}
            {sheetCollapsed ? (
              <button
                type="button"
                onClick={() => setSheetCollapsed(false)}
                className="mt-3 w-full rounded-lg border border-white/10 bg-white/5 py-2 text-xs font-medium text-slate-300"
              >
                Change seat
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Desktop info card */}
      {infoCard ? (
        <div
          key={seat!.number}
          className="explorer-glass absolute bottom-8 left-4 z-10 hidden max-h-[calc(100%-var(--panel-bottom,0px)-3rem)] w-90 overflow-y-auto overscroll-contain rounded-2xl p-5 md:block"
        >
          {infoCard}
        </div>
      ) : null}

      {!shapes && !mapError ? (
        <div className="explorer-glass animate-in fade-in pointer-events-none absolute top-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-sm text-slate-200 max-md:top-3">
          <LoaderCircle className="size-4 animate-spin text-amber-300" aria-hidden="true" />
          Loading boundaries…
        </div>
      ) : null}
    </section>
  );
}

const STATUS = {
  LIVE: { text: "Poll live", cta: "Vote now", dot: "bg-[#2fd8b4]" },
  APPROVED: { text: "Poll coming up", cta: "See the poll", dot: "bg-[#ffc247]" },
  none: { text: "No poll yet", cta: "Start a poll", dot: "bg-slate-500" },
};

function InfoCard({ seat, state }: { seat: Seat; state: ExplorerState }) {
  const geom = seat.feature?.geometry;
  const area = geom && geom.type !== "Point" ? formatArea(areaKm2(geom)) : "—";
  const status = STATUS[seat.status ?? "none"];
  const rows: [string, string][] = [
    ["State", state.name],
    ["District", seat.district || "—"],
    ["Area", area],
    ["Opinion poll", status.text],
  ];

  return (
    <section className="animate-in fade-in slide-in-from-bottom-2 duration-500" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-amber-300/90 uppercase">Vidhan Sabha seat</p>
          <h2 className="mt-1 truncate text-xl font-semibold text-white">{seat.name}</h2>
          {seat.nameLocal ? <p className="truncate text-sm text-slate-300">{seat.nameLocal}</p> : null}
        </div>
        <div className="shrink-0 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-center">
          <div className="text-[10px] font-medium tracking-wider text-amber-200/80 uppercase">AC No.</div>
          <div className="text-lg leading-tight font-bold text-amber-300 tabular-nums">{seat.number}</div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2">
        {rows.map(([k, v]) => (
          <div key={k} className="rounded-lg bg-white/[0.04] px-3 py-2 ring-1 ring-white/5">
            <dt className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">{k}</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-slate-100" title={v}>
              {k === "Opinion poll" ? <span className={`size-2 shrink-0 rounded-full ${status.dot}`} /> : null}
              {v}
            </dd>
          </div>
        ))}
      </dl>

      {geom?.type !== "Polygon" && geom?.type !== "MultiPolygon" ? (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          {geom
            ? "The map data has no current boundary for this seat (Assam and J&K were redrawn in the latest delimitation), so the pin marks an approximate location."
            : "This seat isn't on the map yet."}
        </p>
      ) : null}

      <Link
        href={`/${state.slug}/${seat.slug}`}
        className="group mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-sm font-bold text-slate-950 shadow-lg shadow-orange-500/25 transition hover:-translate-y-0.5"
      >
        {status.cta}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </section>
  );
}

function SearchResults({ search: { q, results }, onClose }: { search: Search; onClose: () => void }) {
  return (
    <section aria-labelledby="results-h" className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="results-h"
          aria-live="polite"
          className="truncate text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase"
        >
          {results.length === 0
            ? `No seats match “${q}”`
            : `${results.length === 60 ? "First 60" : results.length} matching “${q}”`}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Clear search"
          className="rounded-md p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      {results.length ? (
        <ul className="max-h-60 space-y-0.5 overflow-y-auto overscroll-contain">
          {results.map((r) => (
            <li key={r.href}>
              <Link
                href={r.href}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-amber-400/15"
              >
                <span className="min-w-0">
                  <span className="block truncate text-slate-100">{r.name}</span>
                  <span className="block truncate text-xs text-slate-400">{r.place}</span>
                </span>
                {r.activity ? (
                  <>
                    <span className={`size-2 shrink-0 rounded-full ${STATUS[r.activity].dot}`} aria-hidden="true" />
                    <span className="sr-only">{STATUS[r.activity].text}</span>
                  </>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-400">Try the district name or a shorter spelling, or pick your state below.</p>
      )}
    </section>
  );
}

function ErrorNote({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
      <span>{message}.</span>
      <button type="button" onClick={onRetry} className="shrink-0 font-semibold text-red-100 underline">
        Retry
      </button>
    </div>
  );
}
