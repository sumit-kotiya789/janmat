import type { Feature, FeatureCollection, Point } from "geojson";
import type {
  GeoJSONSource,
  LngLatBoundsLike,
  Map as MapLibreMap,
  MapMouseEvent,
  PaddingOptions,
  StyleSpecification,
} from "maplibre-gl";
import type { ExpressionSpecification } from "@maplibre/maplibre-gl-style-spec";
import { bboxOf, maskAround, type Area, type Box } from "@/components/map/geo";
import { SATELLITE_ATTRIBUTION, SATELLITE_TILES } from "@/lib/constants";

export type SeatStatus = "LIVE" | "APPROVED";
/** A state outline: properties.s = state slug. */
export type StateFeature = Feature<Area, { s: string; name: string }>;
/** A seat: its boundary, or only a point when there's no current boundary. properties.n = ECI seat number. */
export type SeatFeature = Feature<Area | Point, { n: number; name: string }>;

export interface HoverInfo {
  x: number;
  y: number;
  label: string;
}
export interface ControllerEvents {
  onStateClick: (slug: string) => void;
  onSeatClick: (no: number) => void;
  onHover: (info: HoverInfo | null) => void;
}
/** Space the UI covers on the map, so camera fits keep the target visible. */
export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const INDIA_BOUNDS: Box = [68.1, 6.7, 97.4, 37.1];
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const NONE = ""; // no state slug matches this in filters
const ACCENT = "#fbbf24";
const ACCENT_STRONG = "#f59e0b";
const LIVE = "#2fd8b4";
const UPCOMING = "#ffc247";
const BOUNDARIES =
  'Boundaries: <a href="https://github.com/datta07/INDIAN-SHAPEFILES" target="_blank" rel="noreferrer">INDIAN-SHAPEFILES</a>';

const SPIN_DEG_PER_SEC = 6; // globe rotation during the intro
const ORBIT_DEG_PER_SEC = 4; // bearing drift around a seat
const INTRO_DELAY_MS = 600;

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

function baseStyle(): StyleSpecification {
  return {
    version: 8,
    projection: { type: "globe" },
    sky: {
      "sky-color": "#0b1a33",
      "horizon-color": "#3b6fb5",
      "fog-color": "#0b1a33",
      "sky-horizon-blend": 0.6,
      "horizon-fog-blend": 0.5,
      "fog-ground-blend": 0.6,
      // full atmosphere glow when zoomed out, fading as the camera gets close
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 8, 0],
    },
    sources: {
      satellite: {
        type: "raster",
        tiles: [SATELLITE_TILES],
        tileSize: 256,
        maxzoom: 19,
        attribution: SATELLITE_ATTRIBUTION,
      },
    },
    layers: [
      { id: "space", type: "background", paint: { "background-color": "#02040a" } },
      {
        id: "satellite",
        type: "raster",
        source: "satellite",
        paint: { "raster-fade-duration": 250, "raster-saturation": -0.1 },
      },
    ],
  };
}

/**
 * Owns the satellite globe: layers, camera choreography and one animation loop (intro spin, orbit after
 * landing, pulsing border). React calls the public methods; the map never reads React state.
 */
export class MapController {
  readonly map: MapLibreMap;
  private events: ControllerEvents;
  private insets: () => Insets;
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private ready: Promise<void>;
  private layersAdded = false;

  private raf = 0;
  private lastFrame = 0;
  private spinning = false;
  private orbiting = false;
  private pulsing = false;
  private pulseStart = 0;
  private introTimer = 0;

  /** Incremented on every camera command so callbacks from older moves do nothing. */
  private moveToken = 0;
  private userInterrupted = false;

  private hoveredState: string | null = null;
  private hoveredSeat: number | null = null;
  private selectedState: string | null = null;
  private selectedSeat: number | null = null;

  constructor(
    ml: typeof import("maplibre-gl"),
    container: HTMLElement,
    events: ControllerEvents,
    insets: () => Insets,
  ) {
    this.events = events;
    this.insets = insets;
    const narrow = container.clientWidth < 768;
    this.map = new ml.Map({
      container,
      style: baseStyle(),
      center: [30, 15],
      zoom: narrow ? 0.6 : 1.4,
      maxPitch: 70,
      attributionControl: { compact: true, customAttribution: BOUNDARIES },
      fadeDuration: 200,
    });
    this.map.addControl(new ml.NavigationControl({ visualizePitch: true }), "top-right");
    this.map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-right");
    this.map.on("error", (e) => console.error("[explorer]", e.error));

    this.ready = new Promise((resolve) => this.map.once("load", () => resolve()));
    // The compact attribution starts expanded; on phones start it collapsed.
    if (narrow) {
      this.map.once("load", () =>
        container.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"),
      );
    }

    // Any direct handling of the map stops the automatic motion.
    const stopAuto = () => {
      this.userInterrupted = true;
      this.spinning = false;
      this.orbiting = false;
    };
    const canvas = this.map.getCanvasContainer();
    canvas.addEventListener("mousedown", stopAuto);
    canvas.addEventListener("touchstart", stopAuto, { passive: true });
    canvas.addEventListener("wheel", stopAuto, { passive: true });

    this.map.on("click", this.handleClick);
    this.map.on("mousemove", this.handleMouseMove);
    this.map.on("mouseout", this.clearHover);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.introTimer);
    this.map.remove();
  }

  // ---------------------------------------------------------------- setup

  /** Spin the globe, then fly to India after a short pause. */
  async startIntro() {
    await this.ready;
    if (!this.reducedMotion) {
      this.spinning = true;
      this.loop();
    }
    this.introTimer = window.setTimeout(() => {
      this.spinning = false;
      if (!this.userInterrupted) this.flyToIndia(3200);
    }, INTRO_DELAY_MS);
  }

  async setStates(states: FeatureCollection) {
    await this.ready;
    const m = this.map;
    const hover: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
    const activity: ExpressionSpecification = ["coalesce", ["feature-state", "activity"], "none"];
    m.addSource("states", { type: "geojson", data: states, promoteId: "s" });
    m.addSource("seats", { type: "geojson", data: EMPTY, promoteId: "n" });
    m.addSource("mask", { type: "geojson", data: EMPTY });
    m.addSource("selected", { type: "geojson", data: EMPTY });

    // Hoverable state fill (nearly transparent).
    m.addLayer({
      id: "states-fill",
      type: "fill",
      source: "states",
      paint: { "fill-color": "#ffffff", "fill-opacity": ["case", hover, 0.12, 0.02] },
    });
    // Darkens every state except the selected one.
    m.addLayer({
      id: "states-dim",
      type: "fill",
      source: "states",
      filter: ["!=", ["get", "s"], NONE],
      paint: { "fill-color": "#020617", "fill-opacity": 0, "fill-opacity-transition": { duration: 900 } },
    });
    m.addLayer({
      id: "states-line",
      type: "line",
      source: "states",
      paint: {
        "line-color": "#e2e8f0",
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.35, 7, 0.55],
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 8, 1.4],
      },
    });

    // Seats of the selected state, tinted where a poll is live or coming up.
    m.addLayer({
      id: "seats-fill",
      type: "fill",
      source: "seats",
      paint: {
        "fill-color": ["match", activity, "LIVE", LIVE, "APPROVED", UPCOMING, ACCENT],
        "fill-opacity": ["case", hover, 0.32, ["match", activity, "LIVE", 0.34, "APPROVED", 0.26, 0.04]],
      },
    });
    m.addLayer({
      id: "seats-line",
      type: "line",
      source: "seats",
      paint: {
        "line-color": "#f8fafc",
        "line-opacity": 0,
        "line-opacity-transition": { duration: 800 },
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 10, 1.2],
      },
    });

    // Glowing outline of the selected state.
    m.addLayer({
      id: "state-glow",
      type: "line",
      source: "states",
      filter: ["==", ["get", "s"], NONE],
      layout: { "line-join": "round" },
      paint: { "line-color": ACCENT, "line-width": 12, "line-blur": 10, "line-opacity": 0.55 },
    });
    m.addLayer({
      id: "state-outline",
      type: "line",
      source: "states",
      filter: ["==", ["get", "s"], NONE],
      layout: { "line-join": "round" },
      paint: { "line-color": ACCENT, "line-width": 2.2 },
    });

    // Darkness outside the selected seat.
    m.addLayer({
      id: "mask-fill",
      type: "fill",
      source: "mask",
      paint: { "fill-color": "#000000", "fill-opacity": 0, "fill-opacity-transition": { duration: 1200 } },
    });

    // The selected seat: its boundary, or a pin where there is only a point.
    m.addLayer({
      id: "selected-fill",
      type: "fill",
      source: "selected",
      paint: { "fill-color": ACCENT, "fill-opacity": 0.16 },
    });
    m.addLayer({
      id: "selected-glow",
      type: "line",
      source: "selected",
      layout: { "line-join": "round" },
      paint: { "line-color": ACCENT_STRONG, "line-width": 14, "line-blur": 12, "line-opacity": 0.6 },
    });
    m.addLayer({
      id: "selected-line",
      type: "line",
      source: "selected",
      layout: { "line-join": "round" },
      paint: { "line-color": "#fde68a", "line-width": 3 },
    });
    m.addLayer({
      id: "selected-point",
      type: "circle",
      source: "selected",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": 10,
        "circle-color": ACCENT,
        "circle-opacity": 0.3,
        "circle-stroke-color": "#fde68a",
        "circle-stroke-width": 2.5,
        "circle-pitch-alignment": "map",
      },
    });

    this.layersAdded = true;
  }

  /** Show the selected state's seat boundaries and their poll status (null hides them). */
  async setSeats(seats: FeatureCollection | null, activity: Record<number, SeatStatus> = {}) {
    await this.ready;
    if (!this.layersAdded) return;
    this.clearHover();
    // Feature state is keyed by seat number, which repeats across states: clear the last state's.
    this.map.removeFeatureState({ source: "seats" });
    (this.map.getSource("seats") as GeoJSONSource).setData(seats ?? EMPTY);
    for (const [no, status] of Object.entries(activity)) {
      this.map.setFeatureState({ source: "seats", id: Number(no) }, { activity: status });
    }
    this.map.setPaintProperty("seats-line", "line-opacity", seats ? 0.6 : 0);
  }

  // ---------------------------------------------------------------- camera

  flyToIndia(duration = 3000) {
    this.moveToken++;
    this.prepareMove();
    const cam = this.map.cameraForBounds(INDIA_BOUNDS as LngLatBoundsLike, {
      padding: this.padding(),
      bearing: 0,
      pitch: 0,
    });
    if (!cam) return;
    this.map.flyTo({
      ...cam,
      zoom: Math.min(cam.zoom ?? 4, 4.6),
      bearing: 0,
      pitch: 0,
      duration,
      curve: 1.5,
      easing: easeInOutCubic,
    });
  }

  /** Clear any selection and return to the India overview. */
  reset() {
    this.clearSelection();
    this.setSelectedState(null);
    void this.setSeats(null);
    this.flyToIndia(3000);
  }

  /** Highlight a state and fly to it. */
  focusState(state: StateFeature) {
    this.moveToken++;
    this.prepareMove();
    this.clearSelection();
    this.setSelectedState(state.properties.s);
    const box = bboxOf([state]) ?? INDIA_BOUNDS;
    const cam = this.map.cameraForBounds(box as LngLatBoundsLike, { padding: this.padding(), bearing: 0, pitch: 25 });
    if (!cam) return;
    this.map.flyTo({ ...cam, bearing: 0, pitch: 25, duration: 3000, curve: 1.42, easing: easeInOutCubic });
  }

  /**
   * Google Earth-style move to a seat: pull back a little, then arc in on a long curved flight while
   * tilting and turning, then orbit slowly until the user takes over.
   */
  focusSeat(seat: SeatFeature) {
    const token = ++this.moveToken;
    this.prepareMove();
    if (!this.layersAdded) return;
    this.selectedSeat = seat.properties.n;
    const geom = seat.geometry;
    const point = geom.type === "Point" ? geom.coordinates : null;

    (this.map.getSource("selected") as GeoJSONSource).setData(seat);
    (this.map.getSource("mask") as GeoJSONSource).setData(point ? EMPTY : maskAround(geom as Area));
    this.map.setPaintProperty("mask-fill", "fill-opacity", point ? 0 : 0.55);
    this.map.setPaintProperty("states-dim", "fill-opacity", point ? 0.55 : 0);
    this.pulsing = true;
    this.pulseStart = performance.now();
    this.loop();

    const targetBearing = this.map.getBearing() + (this.reducedMotion ? 0 : 35);
    // Phones have a short strip above the sheet; a flatter camera fits it better.
    const pitch = point ? 35 : this.map.getContainer().clientWidth < 768 ? 45 : 55;
    const box: Box = point
      ? [point[0]! - 0.15, point[1]! - 0.12, point[0]! + 0.15, point[1]! + 0.12]
      : (bboxOf([seat]) ?? INDIA_BOUNDS);

    const arcIn = () => {
      // a newer command, or the user grabbed the map during the pull-back
      if (token !== this.moveToken || this.userInterrupted) return;
      const cam = this.map.cameraForBounds(box as LngLatBoundsLike, {
        padding: this.padding(),
        bearing: targetBearing,
        pitch,
      });
      if (!cam) return;
      this.map.flyTo({
        ...cam,
        zoom: Math.min(cam.zoom ?? 10, point ? 10 : 14.5),
        bearing: targetBearing,
        pitch,
        curve: 1.8,
        duration: 4500,
        easing: easeInOutCubic,
      });
      this.map.once("moveend", () => {
        if (token !== this.moveToken || this.userInterrupted || this.reducedMotion) return;
        this.orbiting = true;
        this.loop();
      });
    };

    if (this.reducedMotion) return arcIn();
    // A short pull-back first, flattening the camera a little.
    this.map.easeTo({
      zoom: Math.max(this.map.getZoom() - 0.8, 1.5),
      pitch: Math.min(this.map.getPitch(), 20),
      duration: 800,
      easing: easeOutCubic,
    });
    this.map.once("moveend", arcIn);
  }

  // ---------------------------------------------------------------- helpers

  private prepareMove() {
    clearTimeout(this.introTimer);
    this.spinning = false;
    this.orbiting = false;
    this.userInterrupted = false;
    this.map.stop();
  }

  private padding(): PaddingOptions {
    const inset = this.insets();
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    // Never let padding swallow the whole viewport.
    const x = (v: number) => Math.min(v, w * 0.45);
    const y = (v: number) => Math.min(v, h * 0.6);
    return { top: y(inset.top), bottom: y(inset.bottom), left: x(inset.left), right: x(inset.right) };
  }

  private setSelectedState(slug: string | null) {
    if (!this.layersAdded) return;
    this.selectedState = slug;
    const target = slug ?? NONE;
    this.map.setFilter("state-glow", ["==", ["get", "s"], target]);
    this.map.setFilter("state-outline", ["==", ["get", "s"], target]);
    this.map.setFilter("states-dim", ["!=", ["get", "s"], target]);
    this.map.setPaintProperty("states-dim", "fill-opacity", slug === null ? 0 : 0.55);
  }

  private clearSelection() {
    if (!this.layersAdded) return;
    this.selectedSeat = null;
    this.pulsing = false;
    (this.map.getSource("selected") as GeoJSONSource).setData(EMPTY);
    this.map.setPaintProperty("mask-fill", "fill-opacity", 0);
    if (this.selectedState !== null) this.map.setPaintProperty("states-dim", "fill-opacity", 0.55);
  }

  /** One rAF loop drives spin, orbit and pulse; it stops itself when idle. */
  private loop = () => {
    if (this.raf) return;
    this.lastFrame = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
      this.lastFrame = now;
      if (this.spinning) {
        const c = this.map.getCenter();
        this.map.setCenter([c.lng + SPIN_DEG_PER_SEC * dt, c.lat]);
      }
      if (this.orbiting) this.map.setBearing(this.map.getBearing() + ORBIT_DEG_PER_SEC * dt);
      if (this.pulsing && this.layersAdded) {
        const phase = (Math.sin(((now - this.pulseStart) / 1000) * Math.PI * 1.2) + 1) / 2; // 0..1
        this.map.setPaintProperty("selected-line", "line-width", 2 + phase * 2.5);
        this.map.setPaintProperty("selected-glow", "line-opacity", 0.3 + phase * 0.5);
        this.map.setPaintProperty("selected-glow", "line-width", 10 + phase * 10);
        this.map.setPaintProperty("selected-point", "circle-radius", 8 + phase * 8);
      }
      this.raf = this.spinning || this.orbiting || this.pulsing ? requestAnimationFrame(tick) : 0;
    };
    this.raf = requestAnimationFrame(tick);
  };

  // ---------------------------------------------------------------- input

  private hit(e: MapMouseEvent) {
    return this.layersAdded
      ? this.map.queryRenderedFeatures(e.point, { layers: ["seats-fill", "states-fill"] })[0]
      : undefined;
  }

  private handleClick = (e: MapMouseEvent) => {
    const hit = this.hit(e);
    if (!hit) return;
    if (hit.layer.id === "seats-fill") {
      const no = Number(hit.properties.n);
      if (no !== this.selectedSeat) this.events.onSeatClick(no);
    } else if (hit.properties.s !== this.selectedState) {
      this.events.onStateClick(String(hit.properties.s));
    }
  };

  private handleMouseMove = (e: MapMouseEvent) => {
    if (!this.layersAdded) return;
    const hit = this.hit(e);
    const seat = hit?.layer.id === "seats-fill" ? Number(hit.properties.n) : null;
    const st = hit?.layer.id === "states-fill" ? String(hit.properties.s) : null;

    if (seat !== this.hoveredSeat) {
      if (this.hoveredSeat !== null)
        this.map.setFeatureState({ source: "seats", id: this.hoveredSeat }, { hover: false });
      if (seat !== null) this.map.setFeatureState({ source: "seats", id: seat }, { hover: true });
      this.hoveredSeat = seat;
    }
    // The selected state itself doesn't highlight; its seats take over.
    const stHover = st !== null && st !== this.selectedState ? st : null;
    if (stHover !== this.hoveredState) {
      if (this.hoveredState !== null)
        this.map.setFeatureState({ source: "states", id: this.hoveredState }, { hover: false });
      if (stHover !== null) this.map.setFeatureState({ source: "states", id: stHover }, { hover: true });
      this.hoveredState = stHover;
    }

    let label: string | null = null;
    if (seat !== null && hit) label = `${seat} - ${hit.properties.name}`;
    else if (stHover !== null && hit) label = String(hit.properties.name);
    this.map.getCanvas().style.cursor = label ? "pointer" : "";
    this.events.onHover(label ? { x: e.point.x, y: e.point.y, label } : null);
  };

  private clearHover = () => {
    if (this.hoveredSeat !== null && this.map.getSource("seats"))
      this.map.setFeatureState({ source: "seats", id: this.hoveredSeat }, { hover: false });
    if (this.hoveredState !== null && this.map.getSource("states"))
      this.map.setFeatureState({ source: "states", id: this.hoveredState }, { hover: false });
    this.hoveredSeat = null;
    this.hoveredState = null;
    this.events.onHover(null);
  };
}
