/*
 * Janmat promo: 1080x1920, 120 s, 30 fps.
 * Every frame is a pure function of time: seek(t) moves one paused GSAP timeline, then runs the
 * draw callbacks (canvas map, particles, captions). render.mjs captures frames with that.
 * Candidates, parties and numbers on the phone are the seed's fictional demo data, labelled DEMO.
 */
/* global gsap, d3, topojson, rng, renderAudio */
(async () => {
  const W = 1080, H = 1920, DUR = 120, FPS = 30;
  const C = {
    ink: "#0f0c24", ink2: "#16123a", violet: "#5b2ee6", violet2: "#8b6dff", marigold: "#ffb627",
    teal: "#0fa98d", teal2: "#2fd8b4", paper: "#f6f5fc", coral: "#ef6f6c", muted: "#6b6790",
  };
  const DROP = "M12 1.8c0 0-7.4 8.3-7.4 13.4a7.4 7.4 0 0 0 14.8 0C19.4 10.1 12 1.8 12 1.8Z";
  const stage = document.getElementById("stage");
  const el = (html, parent = stage) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return parent.appendChild(t.content.firstElementChild);
  };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const prog = (t, a, b) => clamp((t - a) / (b - a));
  const eo = (k) => 1 - (1 - k) ** 3;
  const eio = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k, al = 1) => {
    const A = hex(a), B = hex(b);
    return `rgba(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join(",")},${al})`;
  };
  const fmtIN = (n) => n.toLocaleString("en-IN");

  await Promise.all(
    ['900 100px "Big Shoulders"', '800 100px "Big Shoulders Stencil"', '600 40px "Public Sans"', '800 40px "Public Sans"'].map((f) =>
      document.fonts.load(f),
    ),
  );

  // ── timeline plumbing ──
  const tl = gsap.timeline({ paused: true });
  const draws = [];
  const CUES = (window.CUES = []);
  const cue = (t, name, gain = 1) => CUES.push([t, name, gain]);

  // layers, bottom to top
  const mapWrap = el('<div class="layer"></div>');
  const scenesRoot = el('<div class="layer"></div>');
  const fx = el('<canvas class="layer" width="1080" height="1920"></canvas>');
  const over = el('<div class="layer"></div>');
  const bug = el(
    `<div class="abs" style="left:46px;top:52px;display:flex;align-items:center;gap:12px">${inkDrop(58)}<span class="stencil" style="font-size:54px">JANMAT</span></div>`,
  );
  const cap = el('<div class="cap"><span></span></div>');
  const flash = el('<div class="layer flash"></div>');
  el('<div class="layer vignette"></div>');
  const grain = el('<div class="layer grain"></div>');

  function scene(from, to, fade = 0) {
    const s = el('<div class="scene"></div>', scenesRoot);
    if (from === 0) gsap.set(s, { autoAlpha: 1 });
    else if (fade) tl.fromTo(s, { autoAlpha: 0 }, { autoAlpha: 1, duration: fade, ease: "power1.out", immediateRender: false }, from);
    else tl.set(s, { autoAlpha: 1 }, from);
    tl.set(s, { autoAlpha: 0 }, to);
    return s;
  }
  function split(node, chars) {
    const parts = chars ? [...node.textContent] : node.textContent.split(" ");
    node.innerHTML = parts.map((p) => (p === " " ? " " : `<span class="m"><span class="w">${p}</span></span>`)).join(chars ? "" : " ");
    return [...node.querySelectorAll(".w")];
  }
  function reveal(node, t, { chars = false, stagger = 0.05, dur = 0.7 } = {}) {
    const ws = split(node, chars);
    gsap.set(ws, { yPercent: 115 });
    tl.to(ws, { yPercent: 0, duration: dur, stagger, ease: "power4.out" }, t);
  }
  const pop = (n, t, d = 0.55, ease = "back.out(2.2)") => {
    gsap.set(n, { autoAlpha: 0, scale: 0 });
    tl.to(n, { autoAlpha: 1, scale: 1, duration: d, ease }, t);
  };
  const fadeUp = (n, t, d = 0.6, y = 50) => {
    gsap.set(n, { autoAlpha: 0, y });
    tl.to(n, { autoAlpha: 1, y: 0, duration: d, ease: "power3.out" }, t);
  };
  const fadeIn = (n, t, d = 0.4) => {
    gsap.set(n, { autoAlpha: 0 });
    tl.to(n, { autoAlpha: 1, duration: d, ease: "power1.out" }, t);
  };
  const hide = (n, t, d = 0.3) => tl.to(n, { autoAlpha: 0, duration: d, ease: "power2.in" }, t);
  function whipOut(n, t) {
    cue(t, "whoosh");
    tl.to(n, { y: -480, filter: "blur(28px)", opacity: 0, duration: 0.32, ease: "power2.in" }, t);
  }
  function whipIn(n, t) {
    gsap.set(n, { y: 480, filter: "blur(28px)" });
    tl.to(n, { y: 0, filter: "blur(0px)", duration: 0.45, ease: "power3.out" }, t);
  }

  // particles on the fx canvas: burst(start, duration, draw(ctx, localTime))
  const fctx = fx.getContext("2d");
  const bursts = [];
  const burst = (t0, dur, fn) => bursts.push({ t0, dur, fn });
  draws.push((t) => {
    fctx.clearRect(0, 0, W, H);
    for (const b of bursts) if (t >= b.t0 && t <= b.t0 + b.dur) b.fn(fctx, t - b.t0);
  });
  function splash(t0, x, y, n, cols, seed, spd = 900) {
    const R = rng(seed);
    const ps = Array.from({ length: n }, () => {
      const a = R() * Math.PI * 2, v = spd * (0.35 + R() * 0.9);
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, r: 6 + R() * 16, c: cols[(R() * cols.length) | 0] };
    });
    burst(t0, 1.2, (ctx, lt) => {
      for (const p of ps) {
        const r = p.r * (1 - lt / 1.2);
        if (r <= 0) continue;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(x + p.vx * lt * (1 - lt * 0.35), y + p.vy * lt * (1 - lt * 0.35) + 900 * lt * lt, r, 0, 7);
        ctx.fill();
      }
    });
  }
  function confetti(t0, x, y, n, seed) {
    const R = rng(seed);
    const cols = [C.marigold, C.violet2, C.teal2, C.coral, "#ffffff"];
    const ps = Array.from({ length: n }, () => {
      const a = -Math.PI / 2 + (R() - 0.5) * 2.4, v = 900 + R() * 1100;
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 14 + R() * 14, h: 8 + R() * 8, rot: R() * 6, vr: (R() - 0.5) * 14, c: cols[(R() * 5) | 0], sw: R() * 6 };
    });
    burst(t0, 3.4, (ctx, lt) => {
      const drag = (1 - Math.exp(-2.4 * lt)) / 2.4;
      ctx.globalAlpha = clamp((3.4 - lt) / 0.6);
      for (const p of ps) {
        ctx.save();
        ctx.translate(x + p.vx * drag + Math.sin(lt * 5 + p.sw) * 18, y + p.vy * drag + 420 * lt);
        ctx.rotate(p.rot + p.vr * lt);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(lt * 8 + p.sw)));
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    });
  }

  // ── art ──
  function inkDrop(size, check = true) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="overflow:visible;display:block"><path d="${DROP}" fill="${C.violet}"/>${
      check ? `<path class="chk" d="M8.6 15.2l2.4 2.4 4.6-4.8" fill="none" stroke="${C.marigold}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : ""
    }</svg>`;
  }
  function marigold(x, y, r, R) {
    let s = `<g transform="translate(${x} ${y}) rotate(${(R() * 360) | 0})">`;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s += `<circle cx="${(Math.cos(a) * r * 0.62).toFixed(1)}" cy="${(Math.sin(a) * r * 0.62).toFixed(1)}" r="${r * 0.42}" fill="#f28c18"/>`;
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      s += `<circle cx="${(Math.cos(a) * r * 0.33).toFixed(1)}" cy="${(Math.sin(a) * r * 0.33).toFixed(1)}" r="${r * 0.34}" fill="#ffb627"/>`;
    }
    return s + `<circle r="${r * 0.2}" fill="#ffd45e"/></g>`;
  }
  const leaf = (x, y, rot, sc = 1) =>
    `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})"><path d="M0 0 C12 12 12 34 0 50 C-12 34 -12 12 0 0Z" fill="#2f8f3a"/><path d="M0 4 V46" stroke="#1d6b2a" stroke-width="2"/></g>`;
  function toran(parent, seed) {
    const R = rng(seed);
    const sag = (x) => 22 + 42 * (1 - ((x - 540) / 560) ** 2);
    let s = `<svg class="abs" style="left:0;top:0;overflow:visible" width="1080" height="320" viewBox="0 0 1080 320">`;
    for (let x = 90; x < 1080; x += 180) {
      let g = `<g class="strand" data-x="${x}" data-y="${sag(x)}">`;
      for (let k = 1; k <= 4; k++) g += marigold(x, sag(x) + 6 + k * 34, 17 - k, R);
      s += g + leaf(x, sag(x) + 166, 0, 0.8) + "</g>";
    }
    s += `<path d="M-20 22 Q540 106 1100 22" stroke="#b98d4f" stroke-width="5" fill="none"/>`;
    for (let x = 0; x <= 1080; x += 60) s += leaf(x + 30, sag(x + 30) + 2, R() * 24 - 12) + marigold(x, sag(x) + 6, 21, R);
    const node = el(s + "</svg>", parent);
    const strands = [...node.querySelectorAll(".strand")];
    draws.push((t) => strands.forEach((g, i) => g.setAttribute("transform", `rotate(${(Math.sin(t * 1.7 + i * 1.3) * 4).toFixed(2)} ${g.dataset.x} ${g.dataset.y})`)));
    return node;
  }
  function rangoli(size, op) {
    const rings = [[80, 8, C.marigold], [150, 12, C.violet2], [230, 16, C.teal2], [320, 20, C.marigold], [420, 28, C.violet2], [530, 36, C.coral], [640, 44, C.marigold]];
    let s = `<svg viewBox="-700 -700 1400 1400" width="${size}" height="${size}" style="opacity:${op};display:block">`;
    for (const [r, n, col] of rings) {
      const pl = Math.min(70, ((2 * Math.PI * r) / n) * 0.9);
      for (let i = 0; i < n; i++) {
        const a = (i * 360) / n;
        s += `<path transform="rotate(${a}) translate(0 ${-r})" d="M0 ${-pl / 2} C${pl * 0.3} ${-pl * 0.15} ${pl * 0.3} ${pl * 0.15} 0 ${pl / 2} C${-pl * 0.3} ${pl * 0.15} ${-pl * 0.3} ${-pl * 0.15} 0 ${-pl / 2}Z" fill="none" stroke="${col}" stroke-width="3"/>`;
        s += `<circle transform="rotate(${a + 180 / n}) translate(0 ${-r})" r="5" fill="${col}"/>`;
      }
      s += `<circle r="${r + pl / 2 + 10}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 12"/>`;
    }
    return s + "</svg>";
  }
  function fingerprint(color) {
    const R = rng(7);
    let s = `<svg viewBox="-160 -210 320 420" width="320" height="420" style="overflow:visible"><defs><filter id="inkf" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="12"/></filter><clipPath id="tip"><ellipse rx="150" ry="200"/></clipPath></defs><g filter="url(#inkf)"><g clip-path="url(#tip)" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round">`;
    for (let i = 0; i < 16; i++) {
      const rx = 12 + i * 11, ry = 18 + i * 13.5;
      const c = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2);
      const gap = R() * c * 0.15 + 10;
      s += `<ellipse cx="${((R() - 0.5) * 6).toFixed(1)}" cy="${(i * 2.2).toFixed(1)}" rx="${rx}" ry="${ry}" stroke-dasharray="${(c - gap).toFixed(0)} ${gap.toFixed(0)}" stroke-dashoffset="${(R() * c).toFixed(0)}"/>`;
    }
    return s + "</g></g></svg>";
  }
  function hand(skin, sleeve, cuff, kind) {
    const shade = mix(skin, "#000000", 0.22), nail = mix(skin, "#ffffff", 0.38);
    let extra = "";
    if (kind === "daadi")
      extra = [0, 1, 2, 3].map((i) => `<rect x="50" y="${300 + i * 15}" width="120" height="11" rx="5" fill="${i % 2 ? "#c0392b" : "#1f9d55"}"/>`).join("");
    if (kind === "student") extra = `<rect x="52" y="316" width="116" height="32" rx="10" fill="#1b1b24"/><rect x="88" y="308" width="44" height="48" rx="10" fill="#2d2d3a" stroke="#666" stroke-width="2"/>`;
    return `<svg viewBox="0 0 220 820" width="220" height="820" style="overflow:visible;display:block">
      <rect x="40" y="340" width="140" height="520" rx="24" fill="${sleeve}"/>
      <rect x="40" y="340" width="140" height="42" rx="14" fill="${cuff}"/>
      <rect x="58" y="280" width="104" height="80" rx="26" fill="${skin}"/>${extra}
      <rect x="34" y="150" width="46" height="84" rx="23" fill="${skin}"/>
      <rect x="78" y="144" width="46" height="90" rx="23" fill="${skin}"/>
      <rect x="28" y="176" width="160" height="150" rx="54" fill="${skin}"/>
      <rect x="120" y="18" width="54" height="230" rx="27" fill="${skin}"/>
      <path d="M79 166 v46 M122 166 v40" stroke="${shade}" stroke-width="5" stroke-linecap="round"/>
      <rect x="158" y="196" width="46" height="124" rx="23" fill="${shade}" transform="rotate(-16 181 258)"/>
      <rect x="129" y="26" width="36" height="56" rx="16" fill="${nail}"/>
      <rect class="ink" x="139" y="22" width="16" height="104" rx="8" fill="${C.violet}"/></svg>`;
  }
  const glass = (x, base) =>
    `<path d="M${x - 24} ${base - 76} L${x + 24} ${base - 76} L${x + 18} ${base} L${x - 18} ${base}Z" fill="rgba(255,255,255,.22)" stroke="rgba(255,255,255,.55)" stroke-width="3"/><path d="M${x - 21} ${base - 54} L${x + 21} ${base - 54} L${x + 18} ${base - 3} L${x - 18} ${base - 3}Z" fill="#c8792b"/>`;
  const rosette = (size) =>
    `<svg viewBox="0 0 64 64" width="${size}" height="${size}">${Array.from({ length: 12 }, (_, i) => `<ellipse cx="32" cy="14" rx="7" ry="13" fill="${C.marigold}" transform="rotate(${i * 30} 32 32)"/>`).join("")}<circle cx="32" cy="32" r="11" fill="#ff8a3d"/></svg>`;

  // ── map data (official-view India boundary + every seat polygon, from public/geo) ──
  const GEO = "../public/geo/";
  const j = (u) => fetch(u).then((r) => r.json());
  // d3-geo wants clockwise rings; flip any polygon that came out inside-out
  function rewind(f) {
    const g = f.geometry;
    const polys = !g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const p of polys) if (d3.geoArea({ type: "Polygon", coordinates: p }) > 2 * Math.PI) for (const r of p) r.reverse();
    return f;
  }
  const [worldT, statesT] = await Promise.all([j(GEO + "world.json"), j(GEO + "india.json")]);
  const countries = topojson.feature(worldT, worldT.objects.countries).features.map(rewind);
  const india = countries.find((f) => f.properties.i === 1);
  const others = countries.filter((f) => f !== india);
  const states = topojson.feature(statesT, statesT.objects.states).features.map(rewind);
  const seats = (
    await Promise.all(
      states.map((s) =>
        j(`${GEO}ac/${s.properties.s}.json`).then((t) => topojson.feature(t, t.objects.seats).features.map((f) => ((f.s = s.properties.s), rewind(f)))),
      ),
    )
  ).flat();
  const up = states.find((f) => f.properties.s === "up");
  const upSeats = seats.filter((f) => f.s === "up");
  const lko = upSeats.find((f) => f.properties.n === 174); // Lucknow Central
  const centroid = (f) => d3.geoCentroid(f);

  const map = el('<canvas class="layer" width="1080" height="1920"></canvas>', mapWrap);
  const mx = map.getContext("2d");
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.3);
  const path = d3.geoPath(proj, mx);
  const cam = { lon: 0, lat: 0, ls: 0, x: 540, y: 820 };
  function fitScale(f, w, h) {
    const [lon, lat] = centroid(f);
    proj.rotate([-lon, -lat]).scale(1).translate([0, 0]);
    const [[x0, y0], [x1, y1]] = d3.geoPath(proj).bounds(f);
    return Math.min(w / (x1 - x0), h / (y1 - y0));
  }
  const [upLon, upLat] = centroid(up), [lkLon, lkLat] = centroid(lko), [inLon, inLat] = centroid(india);
  const sUp = fitScale(up, 900, 760), sLk = fitScale(lko, 330, 330), sIn = fitScale(india, 880, 880);

  // survey look: seats tinted by three made-up parties in loose regional clusters
  const R2 = rng(5);
  const upInfo = upSeats.map((f) => {
    const c = centroid(f);
    const v = Math.sin(c[0] * 0.9 + 1) + Math.cos(c[1] * 1.4) + (R2() - 0.5) * 0.9;
    return { f, c, col: v > 0.55 ? C.violet : v > -0.35 ? C.marigold : C.teal };
  });
  const lonMin = d3.min(upInfo, (u) => u.c[0]), lonMax = d3.max(upInfo, (u) => u.c[0]);
  function drawSurvey(t) {
    mx.strokeStyle = "rgba(139,109,255,0.07)";
    mx.lineWidth = 1;
    mx.beginPath();
    for (let x = 0; x <= W; x += 60) (mx.moveTo(x, 0), mx.lineTo(x, H));
    for (let y = 0; y <= H; y += 60) (mx.moveTo(0, y), mx.lineTo(W, y));
    mx.stroke();
    const dz = prog(t, 12.8, 14.6);
    for (const u of upInfo) {
      const a = 8.5 + (1.3 * (u.c[0] - lonMin)) / (lonMax - lonMin);
      const k = eo(prog(t, a, a + 0.35));
      if (k <= 0) continue;
      mx.beginPath();
      path(u.f);
      mx.fillStyle = u.f === lko && dz > 0 ? mix(u.col, C.violet, dz, 0.5 + 0.4 * k) : mix(u.col, "#241e52", dz * 0.85, k * 0.92);
      mx.fill();
      mx.strokeStyle = mix("#0f0c24", "#8b6dff", dz, 0.8);
      mx.lineWidth = 1.2;
      mx.stroke();
    }
    mx.beginPath();
    path(up);
    mx.strokeStyle = "rgba(139,109,255,.85)";
    mx.lineWidth = 3;
    mx.stroke();
    if (dz > 0) {
      mx.save();
      mx.beginPath();
      path(lko);
      mx.strokeStyle = C.marigold;
      mx.lineWidth = 3 + 4 * dz;
      mx.shadowColor = C.marigold;
      mx.shadowBlur = 24 + 12 * Math.sin(t * 6);
      mx.stroke();
      mx.restore();
    }
  }

  const grat = d3.geoGraticule10();
  const R3 = rng(9);
  const stars = Array.from({ length: 260 }, () => ({ x: R3() * W, y: R3() * H, r: R3() * 2.2 + 0.6, p: R3() * 6.28, s: 0.5 + R3() * 2 }));
  const WAVE0 = 23.5;
  const R4 = rng(13);
  const seatInfo = seats.map((f) => ({ f, c: centroid(f) }));
  const dmax = d3.max(seatInfo, (s) => d3.geoDistance(s.c, [lkLon, lkLat]));
  for (const s of seatInfo) s.delay = WAVE0 + 2.9 * (d3.geoDistance(s.c, [lkLon, lkLat]) / dmax) ** 0.85 + R4() * 0.12;
  let seatPaths = null, seatKey = "", litFrac = 0;
  function drawSeats(t) {
    const key = proj.rotate().join() + proj.scale() + proj.translate().join();
    if (key !== seatKey) {
      seatKey = key;
      const p = d3.geoPath(proj);
      seatPaths = seatInfo.map((s) => new Path2D(p(s.f) || ""));
    }
    let lit = 0;
    mx.lineWidth = 0.7;
    mx.strokeStyle = "rgba(255,255,255,.18)";
    for (let i = 0; i < seatInfo.length; i++) {
      const s = seatInfo[i], lt = t - s.delay;
      if (lt < 0) continue;
      lit++;
      mx.fillStyle =
        s.f === lko ? C.marigold : lt < 0.18 ? mix(C.marigold, C.violet2, lt / 0.18, 0.95) : mix(C.violet2, C.violet, 0.5 + 0.5 * Math.sin(t * 1.5 + i), 0.6);
      mx.fill(seatPaths[i]);
      mx.stroke(seatPaths[i]);
    }
    litFrac = lit / seatInfo.length;
  }
  function drawGlobe(t) {
    const s = Math.exp(cam.ls), cx = cam.x, cy = cam.y;
    if (s < 1500)
      for (const st of stars) {
        mx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * st.s + st.p));
        mx.fillStyle = "#fff";
        mx.fillRect(st.x, st.y, st.r, st.r);
      }
    mx.globalAlpha = 1;
    const g = mx.createRadialGradient(cx, cy, s * 0.96, cx, cy, s * 1.22);
    g.addColorStop(0, "rgba(139,109,255,.5)");
    g.addColorStop(1, "rgba(139,109,255,0)");
    mx.fillStyle = g;
    mx.beginPath();
    mx.arc(cx, cy, s * 1.22, 0, 7);
    mx.fill();
    const og = mx.createRadialGradient(cx - s * 0.4, cy - s * 0.45, s * 0.05, cx, cy, s);
    og.addColorStop(0, "#2c2378");
    og.addColorStop(1, "#0c0a24");
    mx.fillStyle = og;
    mx.beginPath();
    path({ type: "Sphere" });
    mx.fill();
    mx.beginPath();
    path(grat);
    mx.strokeStyle = "rgba(139,109,255,.12)";
    mx.lineWidth = 1;
    mx.stroke();
    mx.beginPath();
    for (const f of others) path(f);
    mx.fillStyle = "#2a2266";
    mx.fill();
    mx.strokeStyle = "rgba(255,255,255,.08)";
    mx.stroke();
    const z = prog(t, 21.6, 23.4);
    mx.save();
    mx.shadowColor = "rgba(139,109,255,.95)";
    mx.shadowBlur = 40;
    mx.beginPath();
    path(india);
    mx.fillStyle = mix(C.violet, "#1e1760", eio(z));
    mx.fill();
    mx.restore();
    if (z > 0) {
      mx.beginPath();
      for (const f of states) path(f);
      mx.strokeStyle = `rgba(255,255,255,${0.22 * z})`;
      mx.stroke();
    }
    if (t >= WAVE0) drawSeats(t);
    mx.beginPath();
    path(india);
    mx.strokeStyle = C.violet2;
    mx.lineWidth = 2.5;
    mx.stroke();
  }
  draws.push((t) => {
    const on = t >= 7.8 && t < 28.5;
    map.style.visibility = on ? "visible" : "hidden";
    litFrac = 0;
    if (!on) return;
    mx.clearRect(0, 0, W, H);
    proj.rotate([-cam.lon, -cam.lat]).scale(Math.exp(cam.ls)).translate([cam.x, cam.y]);
    if (t < 18.9) drawSurvey(t);
    else drawGlobe(t);
  });

  // ════════ 1. CHAI TAPRI  0–8 s ════════
  {
    const s1 = scene(0, 8.1);
    const inner = el('<div class="layer" style="transform-origin:50% 62%"></div>', s1);
    tl.fromTo(inner, { scale: 1 }, { scale: 1.07, duration: 7.2, ease: "none", immediateRender: false }, 0);
    const R = rng(11);
    let s = `<svg viewBox="0 0 1080 1920" width="1080" height="1920" class="abs" style="left:0;top:0"><defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120d33"/><stop offset=".3" stop-color="#2a1858"/><stop offset=".55" stop-color="#4d2560"/><stop offset="1" stop-color="#1a1030"/></linearGradient>
      <radialGradient id="warm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb627" stop-opacity=".5"/><stop offset="1" stop-color="#ffb627" stop-opacity="0"/></radialGradient>
      <pattern id="check" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="#c83a3a"/><rect width="18" height="36" fill="#fff" opacity=".35"/><rect width="36" height="18" fill="#6e0f12" opacity=".3"/></pattern>
      <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d4a2f"/><stop offset="1" stop-color="#4e2c1c"/></linearGradient>
      </defs><rect width="1080" height="1920" fill="url(#sky)"/>`;
    for (let x = -30; x < 1100; ) {
      const w = 70 + R() * 120, h = 140 + R() * 300;
      s += `<rect x="${x.toFixed(0)}" y="${(640 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${(h + 40).toFixed(0)}" fill="#22184a"/>`;
      for (let wy = 640 - h + 22; wy < 630; wy += 36)
        for (let wx = x + 14; wx < x + w - 22; wx += 28) if (R() < 0.3) s += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="12" height="16" fill="#ffd27a" opacity="${(0.3 + R() * 0.5).toFixed(2)}"/>`;
      x += w + 8;
    }
    s += `<path d="M-20 120 Q540 240 1100 120" stroke="#3b2d5c" stroke-width="3" fill="none"/>`;
    for (let i = 0; i <= 24; i++) {
      const k = i / 24, x = -20 + 1120 * k, y = (1 - k) ** 2 * 120 + 2 * (1 - k) * k * 240 + k * k * 120 + 12;
      const col = [C.marigold, C.coral, C.teal2, "#fff3c4"][i % 4];
      s += `<g class="bulb"><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="20" fill="${col}" opacity=".28"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="8" fill="${col}"/></g>`;
    }
    s += `<ellipse cx="540" cy="900" rx="720" ry="560" fill="url(#warm)"/>`;
    s += `<rect x="90" y="540" width="900" height="600" fill="#2a1b45"/><rect x="90" y="540" width="900" height="600" fill="url(#warm)" opacity=".5"/>`;
    for (const sy of [760, 960]) s += `<rect x="110" y="${sy}" width="860" height="18" rx="4" fill="#80502f"/>`;
    for (let i = 0; i < 8; i++) {
      const x = 196 + i * 84, col = [C.marigold, C.coral, C.teal2, "#f6e7c8", C.violet2][i % 5];
      s += `<rect x="${x}" y="680" width="58" height="80" rx="14" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.35)" stroke-width="3"/><rect x="${x + 5}" y="712" width="48" height="44" rx="10" fill="${col}" opacity=".85"/><rect x="${x + 6}" y="668" width="46" height="16" rx="5" fill="#c0392b"/>`;
    }
    for (let i = 0; i < 10; i++) {
      const x = 186 + i * 70, col = [C.violet, C.marigold, C.teal, C.coral][i % 4], o = (i % 2) * 8;
      s += `<rect x="${x}" y="${870 + o}" width="58" height="${90 - o}" rx="6" fill="${col}"/><rect x="${x}" y="${890 + o}" width="58" height="14" fill="#fff" opacity=".7"/>`;
    }
    s += `<rect x="64" y="420" width="38" height="900" fill="#5a3522"/><rect x="978" y="420" width="38" height="900" fill="#5a3522"/>`;
    for (const hx of [112, 922]) {
      s += `<g class="sachet" data-x="${hx + 25}"><path d="M${hx + 25} 560 V1000" stroke="#bbb" stroke-width="2"/>`;
      for (let k = 0; k < 6; k++)
        s += `<rect x="${hx}" y="${580 + k * 70}" width="50" height="62" rx="6" fill="${[C.coral, C.marigold, C.teal2, C.violet2][k % 4]}"/><rect x="${hx + 8}" y="${596 + k * 70}" width="34" height="10" rx="4" fill="#fff" opacity=".8"/>`;
      s += "</g>";
    }
    for (let i = 0; i < 12; i++) {
      const x = 60 + i * 80, col = i % 2 ? C.coral : C.marigold;
      s += `<rect x="${x}" y="410" width="80" height="140" fill="${col}"/><circle cx="${x + 40}" cy="550" r="40" fill="${col}"/>`;
    }
    s += `<rect x="60" y="410" width="960" height="34" fill="#000" opacity=".2"/>`;
    s += `<rect x="330" y="262" width="420" height="140" rx="22" fill="#16123a" stroke="#ffb627" stroke-width="7"/><text x="540" y="372" text-anchor="middle" font-family="Big Shoulders" font-weight="900" font-size="110" letter-spacing="10" fill="#ffb627">CHAI</text>`;
    s += `<rect x="40" y="1100" width="1000" height="40" rx="10" fill="#a0653c"/><rect x="60" y="1140" width="960" height="300" fill="url(#wood)"/>`;
    for (let i = 0; i < 6; i++) s += `<rect x="${60 + i * 160}" y="1180" width="150" height="12" fill="${C.marigold}" opacity=".55"/>`;
    for (const gx of [300, 380, 460]) s += glass(gx, 1100);
    s += `<path d="M770 1100 Q756 990 840 980 Q924 990 910 1100Z" fill="#d99a2b"/><ellipse cx="840" cy="982" rx="46" ry="12" fill="#b97f1f"/><circle cx="840" cy="964" r="10" fill="#b97f1f"/><path d="M776 1040 Q730 1010 712 970" stroke="#d99a2b" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M900 1010 Q950 1030 906 1080" stroke="#b97f1f" stroke-width="10" fill="none"/>`;
    for (let i = 0; i < 3; i++)
      s += `<path class="steam" d="M${700 + i * 14} 950 q-24 -40 0 -80 q24 -40 0 -80 q-24 -40 0 -80" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".35" stroke-dasharray="50 70"/>`;
    for (const gx of [320, 400])
      s += `<path class="steam" d="M${gx} 1020 q-16 -30 0 -60 q16 -30 0 -60" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".3" stroke-dasharray="30 50"/>`;
    el(s + "</svg>", inner);

    const sk = ["#7a4a2a", "#c68642", "#8d5524"];
    el(
      `<svg viewBox="0 0 1080 1920" width="1080" height="1920" class="abs" style="left:0;top:0">
      <g class="ch" data-cx="200">
        <path d="M10 1920 L30 1570 Q50 1478 140 1458 L260 1458 Q350 1478 370 1570 L390 1920Z" fill="#ece6d6"/>
        <path d="M200 1470 V1600" stroke="#cfc6b0" stroke-width="6"/><circle cx="200" cy="1520" r="6" fill="#b8ad95"/><circle cx="200" cy="1560" r="6" fill="#b8ad95"/>
        <path d="M104 1462 Q140 1452 168 1466 L146 1920 L84 1920 Q112 1700 104 1462Z" fill="url(#check)"/>
        <rect x="172" y="1392" width="56" height="80" rx="22" fill="${sk[0]}"/>
        <circle cx="118" cy="1342" r="16" fill="${sk[0]}"/><circle cx="282" cy="1342" r="16" fill="${sk[0]}"/>
        <circle cx="200" cy="1334" r="82" fill="${sk[0]}"/>
        <path d="M122 1350 Q118 1290 140 1268 L150 1300 Q134 1318 136 1350Z M278 1350 Q282 1290 260 1268 L250 1300 Q266 1318 264 1350Z" fill="#dcd8e2"/>
        <path d="M300 1660 L350 1600 L332 1470 L292 1480Z" fill="#ece6d6"/>${glass(312, 1446)}<circle cx="312" cy="1462" r="28" fill="${sk[0]}"/>
      </g>
      <g class="ch" data-cx="540">
        <path d="M452 1300 Q440 1500 470 1580 L610 1580 Q640 1500 628 1300Z" fill="#141022"/>
        <path d="M350 1920 L370 1575 Q390 1482 480 1464 L600 1464 Q690 1482 710 1575 L730 1920Z" fill="#ffb627"/>
        <path d="M500 1464 Q540 1530 580 1464Z" fill="#e08f10"/>
        <path d="M598 1466 Q700 1490 714 1600 L700 1920 L626 1920 L646 1630 Q636 1530 566 1500Z" fill="#0fa98d"/>
        <path d="M630 1920 L650 1630" stroke="#ffb627" stroke-width="8"/>
        <rect x="512" y="1394" width="56" height="84" rx="22" fill="${sk[1]}"/>
        <circle cx="540" cy="1336" r="78" fill="${sk[1]}"/>
        <path d="M462 1350 Q456 1250 540 1250 Q624 1250 618 1350 Q606 1292 548 1290 L540 1300 L532 1290 Q474 1292 462 1350Z" fill="#141022"/>
        <circle cx="464" cy="1372" r="8" fill="#ffb627"/><circle cx="616" cy="1372" r="8" fill="#ffb627"/>
      </g>
      <g class="ch" data-cx="880">
        <path d="M690 1920 L710 1570 Q730 1478 820 1458 L940 1458 Q1030 1478 1050 1570 L1070 1920Z" fill="#8b6dff"/>
        <path d="M838 1460 L880 1530 L862 1470Z M922 1460 L880 1530 L898 1470Z" fill="#6d4cf0"/>
        <path d="M880 1530 V1920" stroke="#6d4cf0" stroke-width="5"/>
        <rect x="852" y="1390" width="56" height="84" rx="22" fill="${sk[2]}"/>
        <circle cx="798" cy="1342" r="15" fill="${sk[2]}"/><circle cx="962" cy="1342" r="15" fill="${sk[2]}"/>
        <circle cx="880" cy="1334" r="80" fill="${sk[2]}"/>
        <path d="M800 1336 Q794 1252 880 1248 Q966 1252 960 1336 L948 1300 L930 1316 L916 1288 L898 1310 L880 1284 L862 1308 L846 1286 L830 1312 L814 1294Z" fill="#141022"/>
        <g fill="none" stroke="#0f0c24" stroke-width="7"><rect x="826" y="1326" width="46" height="34" rx="10"/><rect x="888" y="1326" width="46" height="34" rx="10"/><path d="M872 1342 h16"/></g>
        <path d="M1000 1680 L1050 1620 L1030 1478 L990 1488Z" fill="#8b6dff"/>${glass(1010, 1452)}<circle cx="1010" cy="1468" r="28" fill="${sk[2]}"/>
      </g></svg>`,
      inner,
    );
    const LINES = [
      [0.9, "Iss baar toh <em>badlaav pakka!</em>", "left:40px;top:1000px", "22%"],
      [2.6, "Arre, hawa <em>ulti</em> chal rahi hai!", "left:300px;top:740px", "50%"],
      [4.3, "Mere mohalle mein toh <em>sab...</em>", "left:560px;top:1000px", "70%"],
    ];
    for (const [t, html, pos, tail] of LINES) {
      const b = el(`<div class="bubble" style="${pos};--tail:${tail}">${html}</div>`, inner);
      gsap.set(b, { transformOrigin: `${tail} 120%` });
      pop(b, t, 0.5, "back.out(2.6)");
      cue(t, "pop", 0.7);
    }
    const RM = rng(3);
    ["Pakka?", "Dekh lena!", "Arre nahi!", "Sun toh!", "Haan haan!", "Bilkul!", "Kaun?", "?!"].forEach((w, i) => {
      const m = el(`<div class="mini" style="left:${(60 + RM() * 760).toFixed(0)}px;top:${(360 + RM() * 280).toFixed(0)}px;transform:rotate(${((RM() - 0.5) * 16).toFixed(1)}deg)">${w}</div>`, inner);
      pop(m, 5.4 + i * 0.22, 0.35, "back.out(3)");
      cue(5.4 + i * 0.22, "pop", 0.4);
    });
    // record scratch: freeze, drain the colour, flash
    cue(7.2, "scratch");
    tl.to(inner, { filter: "grayscale(1) brightness(.55)", duration: 0.15 }, 7.2);
    tl.fromTo(flash, { opacity: 0 }, { opacity: 0.55, duration: 0.05, yoyo: true, repeat: 1, immediateRender: false }, 7.2);
    whipOut(s1, 7.75);
    const heads = [...inner.querySelectorAll(".ch")], steam = [...inner.querySelectorAll(".steam")], bulbs = [...inner.querySelectorAll(".bulb")], sachets = [...inner.querySelectorAll(".sachet")];
    draws.push((t) => {
      if (t > 8.2) return;
      const tf = Math.min(t, 7.2);
      heads.forEach((g, i) => {
        const talk = tf > LINES[i][0] && tf < LINES[i][0] + 1.6 ? 2.2 : 1;
        g.setAttribute("transform", `rotate(${(Math.sin(tf * 2.2 * talk + i * 2) * 1.1 * talk).toFixed(2)} ${g.dataset.cx} 1920)`);
      });
      steam.forEach((p, i) => p.setAttribute("stroke-dashoffset", (-tf * 70 + i * 40).toFixed(1)));
      bulbs.forEach((b, i) => b.setAttribute("opacity", (0.65 + 0.35 * Math.sin(tf * 3 + i * 1.7)).toFixed(2)));
      sachets.forEach((g, i) => g.setAttribute("transform", `rotate(${(Math.sin(tf * 1.4 + i) * 2).toFixed(2)} ${g.dataset.x} 560)`));
    });
  }

  // ════════ 2. SURVEY  7.85–18.9 s ════════
  {
    const s2 = scene(7.85, 18.95);
    whipIn(s2, 7.85);
    whipIn(mapWrap, 7.85);
    gsap.set(cam, { lon: upLon, lat: upLat, ls: Math.log(sUp), x: 540, y: 820 });
    tl.to(cam, { lon: lkLon, lat: lkLat, ls: Math.log(sLk), y: 860, duration: 2.4, ease: "power3.inOut" }, 12.6);
    tl.to(cam, { ls: Math.log(sLk) + 0.35, duration: 1.15, ease: "power2.in" }, 17.4);

    const head = el(
      `<div class="abs" style="left:60px;top:150px;display:flex;gap:20px;align-items:center"><span class="chip" style="background:${C.coral};color:#fff;font-size:30px">BADA SURVEY</span><span class="h" style="font-size:78px">Rajya ka mood</span></div>`,
      s2,
    );
    fadeUp(head, 8.15);
    const tick = el(
      `<div class="abs" style="left:0;right:0;top:262px;height:66px;background:rgba(239,111,108,.14);border-top:2px solid rgba(239,111,108,.5);border-bottom:2px solid rgba(239,111,108,.5);overflow:hidden;white-space:nowrap"><div class="h" style="font-size:44px;line-height:66px;color:#fff">${"KAUN AAGE? • RAJYA KA MOOD • BADA SURVEY • ".repeat(8)}</div></div>`,
      s2,
    );
    fadeIn(tick, 8.3);
    const tickIn = tick.firstElementChild;
    draws.push((t) => t > 7.8 && t < 13.2 && (tickIn.style.transform = `translateX(${(-((t - 7.8) * 170) % 1200).toFixed(1)}px)`));
    const BARS = [["Dal A", 42, C.violet], ["Dal B", 35, C.marigold], ["Dal C", 23, C.teal]];
    const bars = el(
      `<div class="abs" style="left:80px;right:80px;top:1280px">${BARS.map(
        ([n, , c]) =>
          `<div style="display:flex;align-items:center;gap:24px;margin-bottom:26px"><span class="h" style="font-size:58px;width:170px">${n}</span><div style="flex:1;height:48px;border-radius:24px;background:rgba(255,255,255,.08);overflow:hidden"><div class="bf" style="height:100%;width:0;background:${c};border-radius:24px"></div></div><span class="h pc" style="font-size:66px;width:130px;text-align:right">0%</span></div>`,
      ).join("")}</div>`,
      s2,
    );
    fadeUp(bars, 8.9);
    const bf = [...bars.querySelectorAll(".bf")], pc = [...bars.querySelectorAll(".pc")];
    draws.push((t) => {
      if (t < 8.5 || t > 13) return;
      BARS.forEach(([, v], i) => {
        const k = eo(prog(t, 9.2 + i * 0.2, 10.6 + i * 0.2));
        bf[i].style.width = `${((v / 50) * 100 * k).toFixed(1)}%`;
        pc[i].textContent = `${Math.round(v * k)}%`;
      });
    });
    for (const n of [head, tick, bars]) tl.to(n, { autoAlpha: 0, y: -30, duration: 0.35, ease: "power2.in" }, 12.45);
    const pin = el(
      `<svg class="abs" style="left:480px;top:690px;overflow:visible" width="120" height="170" viewBox="0 0 120 170"><path d="M60 170 C60 170 4 100 4 62 A56 56 0 1 1 116 62 C116 100 60 170 60 170Z" fill="${C.marigold}" stroke="#fff" stroke-width="5"/><text x="60" y="88" text-anchor="middle" font-family="Big Shoulders" font-weight="900" font-size="80" fill="${C.ink2}">?</text></svg>`,
      s2,
    );
    gsap.set(pin, { y: -700, autoAlpha: 0 });
    tl.to(pin, { y: 0, autoAlpha: 1, duration: 0.8, ease: "bounce.out" }, 14.5);
    cue(14.85, "pop");
    const lab = el(`<div class="center" style="top:1040px"><span class="chip" style="background:#fff;color:${C.ink2};font-size:34px;padding:12px 28px">AAPKI SEAT</span></div>`, s2);
    pop(lab.firstElementChild, 14.95, 0.45);
    const h1 = el('<div class="h center" style="top:1180px;font-size:170px">Aapki seat</div>', s2);
    const h2 = el(`<div class="h center" style="top:1335px;font-size:220px;color:${C.marigold}">ka kya?</div>`, s2);
    reveal(h1, 15.0, { stagger: 0.08 });
    reveal(h2, 15.3, { stagger: 0.08 });
    cue(15.3, "hit", 0.7);
    tl.to([pin, lab, h1, h2], { autoAlpha: 0, duration: 0.3 }, 17.9);
  }

  // ════════ ink drop + flood: 18.0–19.5 s ════════
  {
    const drop = el(`<div class="abs" style="left:430px;top:653px;width:220px;height:220px;transform-origin:50% 95%">${inkDrop(220, false)}</div>`, over);
    gsap.set(drop, { autoAlpha: 0 });
    tl.fromTo(drop, { autoAlpha: 1, y: -1100, scaleY: 1.35, scaleX: 0.85 }, { y: 0, duration: 0.55, ease: "power2.in", immediateRender: false }, 18.0);
    tl.to(drop, { scaleY: 0.45, scaleX: 1.5, duration: 0.07 }, 18.55);
    tl.set(drop, { autoAlpha: 0 }, 18.63);
    const flood = el(
      '<div class="abs" style="left:440px;top:760px;width:200px;height:200px;border-radius:50%;background:radial-gradient(circle,#7b55ff 0%,#5b2ee6 60%,#3a1fb0 100%)"></div>',
      over,
    );
    gsap.set(flood, { scale: 0, autoAlpha: 0 });
    tl.to(flood, { scale: 22, autoAlpha: 1, duration: 0.38, ease: "power3.in" }, 18.57);
    tl.to(flood, { autoAlpha: 0, duration: 0.6, ease: "power2.out" }, 18.97);
    splash(18.57, 540, 860, 46, [C.violet2, C.violet, "#ffffff"], 17);
    cue(18.0, "drop");
    cue(18.57, "splash");
    cue(18.95, "boom");
  }

  // ════════ 3. REVEAL: globe, logo, 4,123 seats  18.9–28.5 s ════════
  {
    const s3 = scene(18.9, 28.5);
    tl.set(cam, { lon: 30, lat: 6, ls: Math.log(260), x: 540, y: 740 }, 18.9);
    tl.to(cam, { ls: Math.log(400), duration: 0.9, ease: "power3.out" }, 18.95);
    tl.to(cam, { lon: inLon, lat: inLat, duration: 4.45, ease: "power2.inOut" }, 18.95);
    tl.to(cam, { ls: Math.log(sIn), y: 690, duration: 1.8, ease: "power3.inOut" }, 21.6);

    const logo = el(
      `<div class="center" style="top:1200px"><div style="display:inline-flex;align-items:center;gap:26px"><span class="ld" style="display:inline-block">${inkDrop(170)}</span><span class="stencil lw" style="font-size:230px">JANMAT</span></div><div class="lt" style="font-size:44px;font-weight:700;margin-top:18px;color:#d6d0f7">Har Vidhan Sabha seat ka <em>opinion poll</em></div></div>`,
      s3,
    );
    pop(logo.querySelector(".ld"), 19.1);
    cue(19.1, "pop");
    reveal(logo.querySelector(".lw"), 19.25, { chars: true, stagger: 0.05 });
    fadeUp(logo.querySelector(".lt"), 19.8);
    tl.to(logo, { scale: 0.3, x: -330, y: -1150, autoAlpha: 0, duration: 0.6, ease: "power3.in" }, 21.35);
    gsap.set(bug, { autoAlpha: 0 });
    tl.to(bug, { autoAlpha: 1, duration: 0.4 }, 21.85);
    tl.to(bug, { autoAlpha: 0, duration: 0.3 }, 112.6);

    const counter = el(
      `<div class="center" style="top:1200px"><div class="h cn" style="font-size:240px;color:${C.marigold};text-shadow:0 10px 60px rgba(255,182,39,.35)">0</div><div class="h" style="font-size:86px;letter-spacing:.06em;margin-top:8px">Vidhan Sabha seats</div><div style="font-size:32px;font-weight:600;color:#bdb6e8;margin-top:14px">28 rajya · Delhi · Puducherry · J&amp;K</div></div>`,
      s3,
    );
    fadeUp(counter, 23.3);
    const cn = counter.querySelector(".cn");
    draws.push((t) => t > 23 && t < 28.6 && (cn.textContent = fmtIN(Math.round(4123 * litFrac))));
    tl.to(cn, { scale: 1.12, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.out" }, 26.55);
    cue(26.55, "hit");
    tl.to(map, { scale: 1.05, duration: 1.8, ease: "none" }, 26.5);
    whipOut(s3, 28.0);
    tl.to(mapWrap, { y: -480, filter: "blur(28px)", opacity: 0, duration: 0.32, ease: "power2.in" }, 28.0);
  }

  // ════════ 4. KAISE? SIRF 4 STEP  28.15–31.3 s ════════
  {
    const s4 = scene(28.15, 31.3);
    el('<div class="layer" style="background:radial-gradient(90% 60% at 50% 45%,#3b1fb4 0%,#170f4a 80%)"></div>', s4);
    const r = el(`<div class="abs" style="left:-160px;top:260px">${rangoli(1400, 0.2)}</div>`, s4);
    draws.push((t) => t > 28 && t < 31.5 && (r.style.transform = `rotate(${(t * 8).toFixed(2)}deg)`));
    whipIn(s4, 28.15);
    const k1 = el(`<div class="h center" style="top:520px;font-size:320px;color:${C.marigold}">Kaise?</div>`, s4);
    const k2 = el('<div class="h center" style="top:880px;font-size:160px">Sirf 4 step.</div>', s4);
    reveal(k1, 28.3, { chars: true, stagger: 0.04 });
    cue(28.3, "hit");
    reveal(k2, 28.9, { stagger: 0.08 });
    const cols = [C.violet2, C.marigold, C.teal, C.coral];
    cols.forEach((c, i) => {
      const d = el(
        `<div class="abs h" style="left:${540 + (i - 1.5) * 200 - 80}px;top:1130px;width:160px;height:160px;border-radius:50%;background:${c};color:${C.ink2};font-size:110px;display:flex;align-items:center;justify-content:center;line-height:1">${i + 1}</div>`,
        s4,
      );
      pop(d, 29.5 + i * 0.13, 0.45);
      cue(29.5 + i * 0.13, "tick");
    });
    whipOut(s4, 30.85);
  }

  // ════════ 5–9. PHONE: find, candidates, vote, results, share  30.95–73.4 s ════════
  const CANDS = [
    ["Rekha Srivastava", "Nagrik Vikas Dal", C.violet, "RS", 38.4],
    ["Arvind Mishra", "Jan Pragati Sangh", "#e09a12", "AM", 31.2],
    ["Farhan Qureshi", "Lok Seva Party", C.teal, "FQ", 18.9],
    ["Sunita Yadav", "Nirdaliya", C.coral, "SY", 11.5],
  ];
  {
    const sP = scene(30.95, 73.4);
    el('<div class="layer" style="background:radial-gradient(90% 60% at 50% 40%,#231a63 0%,#0f0c24 75%)"></div>', sP);
    const r = el(`<div class="abs" style="left:-260px;top:900px">${rangoli(1600, 0.13)}</div>`, sP);
    draws.push((t) => t > 30.9 && t < 73.5 && (r.style.transform = `rotate(${(t * 4).toFixed(2)}deg)`));
    whipIn(sP, 30.95);

    const HEAD = [
      [31.15, 40.75, "Step 1 / 4", "Apni seat dhoondho"],
      [40.9, 49.75, "Step 2 / 4", "Candidates ko jaano"],
      [49.9, 58.75, "Step 3 / 4", "Ek tap mein vote"],
      [58.9, 66.75, "Step 4 / 4", "Nateeja dekho"],
      [66.9, 74, "Aur phir", "Doston ko bhejo"],
    ];
    HEAD.forEach(([a, b, pill, title], i) => {
      const hd = el(
        `<div class="center" style="top:150px"><span class="chip" style="background:${C.marigold};color:${C.ink2};font-size:30px;padding:10px 26px">${pill}</span><div class="h ht" style="font-size:108px;margin-top:22px">${title}</div></div>`,
        sP,
      );
      gsap.set(hd, { autoAlpha: 0 });
      tl.set(hd, { autoAlpha: 1 }, a);
      pop(hd.querySelector(".chip"), a, 0.45);
      reveal(hd.querySelector(".ht"), a + 0.08, { stagger: 0.07 });
      if (i < HEAD.length - 1) tl.to(hd, { autoAlpha: 0, y: -40, duration: 0.3, ease: "power2.in" }, b - 0.05);
    });

    const pw = el('<div class="phone-wrap"><div class="phone"><div class="screen"></div><div class="island"></div></div></div>', sP);
    const phone = pw.querySelector(".phone"), scr = pw.querySelector(".screen");
    gsap.set(pw, { y: 1500 });
    tl.to(pw, { y: 0, duration: 0.9, ease: "power3.out" }, 31.0);
    draws.push((t) => {
      if (t < 30.9 || t > 73.5) return;
      phone.style.transform = `translateY(${(Math.sin(t * 1.1) * 10).toFixed(1)}px) rotateY(${(-7 + Math.sin(t * 0.45) * 3).toFixed(2)}deg) rotateX(${(3 + Math.sin(t * 0.6)).toFixed(2)}deg)`;
    });
    const status = el(
      `<div class="status"><span>9:41</span><span style="display:flex;gap:8px;align-items:center"><svg width="34" height="22" viewBox="0 0 34 22">${[0, 1, 2, 3].map((i) => `<rect x="${i * 9}" y="${16 - i * 5}" width="6" height="${6 + i * 5}" rx="2" fill="currentColor"/>`).join("")}</svg><svg width="46" height="22" viewBox="0 0 46 22"><rect x="1" y="1" width="38" height="20" rx="6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="5" y="5" width="26" height="12" rx="3" fill="currentColor"/><rect x="41" y="7" width="4" height="8" rx="2" fill="currentColor"/></svg></span></div>`,
      scr,
    );
    const at = (n) => {
      let x = n.offsetWidth / 2, y = n.offsetHeight / 2;
      while (n && n !== scr) (x += n.offsetLeft, y += n.offsetTop, (n = n.offsetParent));
      return [x, y];
    };
    function tap(t, node, dx = 0) {
      const [x, y] = at(node);
      const d = el(`<div class="tap" style="left:${x + dx}px;top:${y}px"></div>`, scr);
      gsap.set(d, { autoAlpha: 0, scale: 0.6 });
      tl.to(d, { autoAlpha: 1, scale: 1, duration: 0.18, ease: "power2.out" }, t - 0.25);
      tl.to(d, { scale: 0.8, duration: 0.08 }, t);
      tl.to(d, { scale: 1.8, autoAlpha: 0, duration: 0.4, ease: "power2.out" }, t + 0.08);
      cue(t, "click");
    }
    function push(a, b, t) {
      tl.set(b, { autoAlpha: 1 }, t);
      tl.fromTo(b, { xPercent: 100 }, { xPercent: 0, duration: 0.5, ease: "power3.inOut", immediateRender: false }, t);
      tl.to(a, { xPercent: -30, duration: 0.5, ease: "power3.inOut" }, t);
      tl.set(a, { autoAlpha: 0 }, t + 0.5);
      cue(t, "swipe", 0.6);
    }
    const page = (html, bg = C.paper) => {
      const p = el(`<div class="page" style="background:${bg}">${html}</div>`, scr);
      scr.appendChild(status); // keep the status bar on top
      return p;
    };
    const menu = `<svg width="40" height="40" viewBox="0 0 40 40"><path d="M6 11h28M6 20h28M6 29h28" stroke="${C.ink2}" stroke-width="4" stroke-linecap="round"/></svg>`;
    const searchIcon = `<svg width="34" height="34" viewBox="0 0 34 34"><circle cx="14" cy="14" r="10" fill="none" stroke="${C.violet}" stroke-width="4"/><path d="M22 22l8 8" stroke="${C.violet}" stroke-width="4" stroke-linecap="round"/></svg>`;
    const pinIcon = `<svg width="28" height="34" viewBox="0 0 28 34"><path d="M14 33S2 20 2 13a12 12 0 1 1 24 0c0 7-12 20-12 20Z" fill="${C.violet}"/><circle cx="14" cy="13" r="5" fill="#fff"/></svg>`;

    // ── step 1: search ──
    const ROWS = [["Lucknow Central", 174], ["Lucknow East", 173], ["Lucknow North", 172], ["Lucknow West", 171], ["Lucknow Cantt.", 175]];
    const pgS = page(`
      <div class="appbar"><div style="display:flex;align-items:center;gap:10px">${inkDrop(46)}<span class="stencil" style="font-size:42px;color:${C.ink2}">JANMAT</span></div>${menu}</div>
      <div class="h" style="font-size:70px;margin:176px 30px 0;color:${C.ink2}">Apni seat<br>dhoondho</div>
      <div class="muted" style="margin:14px 30px 0;font-size:24px;font-weight:600">4,123 seats · 31 vidhan sabhayein</div>
      <div class="search">${searchIcon}<span class="typed"></span><span class="caret"></span><span class="ph muted" style="font-weight:600">Seat ya zila likho…</span></div>
      <div style="margin:24px 0 0 28px;white-space:nowrap">${["Uttar Pradesh", "Bihar", "Maharashtra", "Rajasthan"].map((s) => `<span class="schip">${s}</span>`).join("")}</div>
      <div class="list" style="margin-top:18px">${ROWS.map(
        ([n, no]) =>
          `<div class="row"><div style="width:56px;height:56px;border-radius:16px;background:#efeaff;display:flex;align-items:center;justify-content:center;flex:none">${pinIcon}</div><div style="flex:1"><b style="font-size:28px;display:block">${n}</b><span class="muted" style="font-size:21px;font-weight:600">Uttar Pradesh · #${no}</span></div><span style="font-size:40px;color:#b9b3d9">›</span></div>`,
      ).join("")}</div>`);
    const upChip = pgS.querySelector(".schip"), search = pgS.querySelector(".search"), rows = [...pgS.querySelectorAll(".row")];
    const typed = pgS.querySelector(".typed"), caret = pgS.querySelector(".caret"), ph = pgS.querySelector(".ph");
    tap(33.2, upChip);
    tl.to(upChip, { backgroundColor: C.violet, color: "#fff", borderColor: C.violet, duration: 0.2 }, 33.2);
    tap(33.8, search, 60);
    for (let i = 0; i < 7; i++) cue(34.05 + i * 0.12, "key", 0.7);
    draws.push((t) => {
      if (t < 30.9 || t > 37) return;
      const n = Math.floor(prog(t, 34.0, 34.85) * 7.999);
      typed.textContent = "Lucknow".slice(0, n);
      ph.style.display = n ? "none" : "";
      caret.style.opacity = t > 33.8 && (t * 2.2) % 1 < 0.55 ? 1 : 0;
    });
    rows.forEach((rw, i) => fadeUp(rw, 34.95 + i * 0.07, 0.4, 24));
    tl.to(rows[0], { backgroundColor: "#ece5ff", duration: 0.2 }, 35.65);
    tap(35.9, rows[0]);

    // ── step 1b: seat map ──
    const mproj = d3.geoMercator().fitExtent([[150, 250], [378, 560]], lko);
    const mp = d3.geoPath(mproj);
    const R5 = rng(21);
    let paths = "";
    for (const f of upSeats) {
      if (f === lko) continue;
      const b = mp.bounds(f);
      if (b[1][0] < -50 || b[0][0] > 578 || b[1][1] < -50 || b[0][1] > 900) continue;
      paths += `<path d="${mp(f)}" fill="${mix("#1f1a45", "#2c255c", R5())}" stroke="#4a3f95" stroke-width="2"/>`;
    }
    const [px, py] = mproj(centroid(lko));
    const pgM = page(
      `<svg width="528" height="1158" viewBox="0 0 528 1158" class="abs" style="left:0;top:0"><rect width="528" height="1158" fill="#17132f"/><g class="mz">${paths}
        <path class="lk" d="${mp(lko)}" fill="${C.violet}" fill-opacity="0" stroke="${C.marigold}" stroke-width="5" stroke-linejoin="round"/>
        <circle class="pulse" cx="${px}" cy="${py}" r="20" fill="none" stroke="${C.marigold}" stroke-width="4" opacity="0"/>
        <g class="pin"><path transform="translate(${px} ${py})" d="M0 0 C0 0 -34 -40 -34 -62 A34 34 0 1 1 34 -62 C34 -40 0 0 0 0Z" fill="${C.violet}" stroke="#fff" stroke-width="4"/><circle cx="${px}" cy="${py - 62}" r="13" fill="#fff"/></g></g></svg>
      <div class="abs" style="left:0;right:0;top:0;height:220px;background:linear-gradient(#17132f,rgba(23,19,47,0))"></div>
      <div class="abs" style="left:30px;top:92px;color:#fff;font-size:30px;font-weight:800;display:flex;gap:16px;align-items:center"><span style="font-size:44px;line-height:1">‹</span>Seat map</div>
      <div class="mcard abs" style="left:18px;right:18px;bottom:18px;background:#fff;border-radius:46px;padding:30px">
        <span class="chip" style="background:rgba(15,169,141,.12);color:#0b8a73;font-size:22px"><i class="dot"></i>LIVE POLL</span>
        <div class="h" style="font-size:62px;margin-top:16px;color:${C.ink2}">Lucknow Central</div>
        <div style="font-size:32px;font-weight:700;margin-top:8px;color:${C.ink2}">लखनऊ मध्य</div>
        <div class="muted" style="font-size:22px;font-weight:600;margin-top:6px">Uttar Pradesh · Seat #174</div>
        <div class="btn pd" style="background:${C.violet};color:#fff;margin-top:22px">Poll dekho →</div>
      </div>`,
      "#17132f",
    );
    gsap.set(pgM, { autoAlpha: 0 });
    push(pgS, pgM, 36.2);
    tl.set(status, { color: "#fff" }, 36.2);
    const mz = pgM.querySelector(".mz"), lk = pgM.querySelector(".lk"), mpin = pgM.querySelector(".pin"), pulse = pgM.querySelector(".pulse");
    gsap.set(mz, { scale: 1.6, svgOrigin: `${px} ${py}` });
    tl.to(mz, { scale: 1, duration: 2.2, ease: "power3.out" }, 36.25);
    const len = lk.getTotalLength();
    gsap.set(lk, { strokeDasharray: len, strokeDashoffset: len });
    tl.to(lk, { strokeDashoffset: 0, duration: 1.1, ease: "power2.inOut" }, 36.6);
    tl.to(lk, { fillOpacity: 0.5, duration: 0.5 }, 37.4);
    gsap.set(mpin, { y: -500, autoAlpha: 0 });
    tl.to(mpin, { y: 0, autoAlpha: 1, duration: 0.7, ease: "bounce.out" }, 37.2);
    cue(37.5, "pop");
    draws.push((t) => {
      if (t < 36 || t > 41.5) return;
      const k = ((t - 37.6) % 1.3) / 1.3;
      pulse.setAttribute("opacity", t < 37.6 ? 0 : (1 - k).toFixed(2));
      pulse.setAttribute("r", (20 + k * 70).toFixed(1));
    });
    const mcard = pgM.querySelector(".mcard");
    gsap.set(mcard, { yPercent: 130 });
    tl.to(mcard, { yPercent: 0, duration: 0.6, ease: "power3.out" }, 37.7);
    tap(40.45, pgM.querySelector(".pd"));

    // ── step 2 & 3: poll page, candidate sheet, vote ──
    const pgP = page(`
      <div class="abs" style="left:0;right:0;top:0;height:360px;background:linear-gradient(160deg,#6a3df0,#2a1680);color:#fff;padding:96px 30px 0;overflow:hidden">
        <div class="abs" style="right:-60px;top:30px;opacity:.9">${rosette(230)}</div>
        <div class="h" style="font-size:64px">Lucknow Central</div>
        <div class="h" style="font-size:46px;color:${C.marigold};margin-top:6px">Janmat 2027</div>
        <div style="display:flex;gap:10px;margin-top:24px">
          <span class="chip" style="background:${C.teal};color:#fff;font-size:21px"><i class="dot lv"></i>LIVE</span>
          <span class="chip" style="background:rgba(255,255,255,.18);color:#fff;font-size:21px">DEMO · KAALPANIK NAAM</span>
        </div>
      </div>
      <div class="abs" style="top:386px;left:30px;right:30px;display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:30px">Candidates</b><span class="muted" style="font-weight:700;font-size:23px">4 umeedwar</span></div>
      <div class="cards abs" style="top:440px;left:0;right:0">${CANDS.map(
        ([n, p, c, ini]) =>
          `<div class="card"><div class="av" style="background:${c}">${ini}</div><div class="ci"><b>${n}</b><span>${p}</span></div><span class="chev" style="font-size:44px;color:#b9b3d9;margin-right:6px">›</span><div class="radio" style="position:absolute;right:26px;top:42px"><i></i></div><div class="led"></div></div>`,
      ).join("")}</div>
      <div class="votebar abs" style="left:0;right:0;bottom:0;padding:22px 24px 40px;background:#fff;border-top:2px solid #ece9f8;z-index:5"><div class="btn vb" style="background:#e7e4f3;color:#9a95b8">Candidate chuno<span class="v1 abs" style="inset:0;display:flex;align-items:center;justify-content:center;background:${C.violet};color:#fff;opacity:0">Rekha ko vote do</span></div></div>
      <div class="dim"></div>
      <div class="sheet">
        <div style="width:80px;height:8px;border-radius:4px;background:#ddd8ef;margin:0 auto 26px"></div>
        <div style="display:flex;gap:24px;align-items:center"><div class="av" style="width:130px;height:130px;font-size:44px;background:${C.violet}">RS</div><div><b style="font-size:36px;display:block">Rekha Srivastava</b><span class="chip" style="background:rgba(91,46,230,.12);color:${C.violet};font-size:21px;margin-top:10px">Nagrik Vikas Dal</span></div></div>
        <div style="margin-top:20px">${[["Umar", "46 saal"], ["Shiksha", "Post-graduate"], ["Kshetra", "Lucknow Central"]].map(([a, b]) => `<div style="display:flex;justify-content:space-between;padding:18px 0;border-bottom:2px solid #f0edf9;font-size:25px"><span class="muted" style="font-weight:600">${a}</span><b>${b}</b></div>`).join("")}</div>
        <div class="muted" style="font-size:23px;font-weight:700;margin:22px 0 12px">Mudde</div>
        <div>${["Paani", "Sadak", "Rozgar"].map((m) => `<span class="schip">${m}</span>`).join("")}</div>
      </div>
      <div class="ok abs" style="inset:0;background:rgba(246,245,252,.97);z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
        <div class="okc" style="width:170px;height:170px;border-radius:50%;background:${C.teal};display:flex;align-items:center;justify-content:center;box-shadow:0 20px 50px rgba(15,169,141,.4)"><svg width="90" height="90" viewBox="0 0 48 48"><path d="M12 25l8 8 16-17" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
        <div class="h" style="font-size:84px;margin-top:34px;color:${C.ink2}">Vote ho gaya!</div>
        <div class="muted" style="font-size:27px;font-weight:600;margin-top:12px">Aapka vote gin liya gaya.</div>
      </div>`);
    gsap.set(pgP, { autoAlpha: 0 });
    push(pgM, pgP, 40.85);
    const cards = [...pgP.querySelectorAll(".card")];
    cards.forEach((c, i) => fadeUp(c, 41.3 + i * 0.09, 0.45, 40));
    const sheet = pgP.querySelector(".sheet"), dim = pgP.querySelector(".dim");
    gsap.set(sheet, { yPercent: 110 });
    tap(43.8, cards[0]);
    tl.to(dim, { opacity: 0.45, duration: 0.4 }, 44.05);
    tl.to(sheet, { yPercent: 0, duration: 0.55, ease: "power3.out" }, 44.05);
    cue(44.05, "swipe", 0.5);
    tl.to(sheet, { yPercent: 110, duration: 0.45, ease: "power3.in" }, 48.2);
    tl.to(dim, { opacity: 0, duration: 0.4 }, 48.25);
    // step 3: radios, choose Rekha, press vote, voting-machine beep and red lamp
    const radios = [...pgP.querySelectorAll(".radio")], chevs = [...pgP.querySelectorAll(".chev")], vbar = pgP.querySelector(".votebar"), vb = pgP.querySelector(".vb");
    const leds = [...pgP.querySelectorAll(".led")];
    gsap.set([...radios, ...leds], { autoAlpha: 0 });
    gsap.set(vbar, { yPercent: 110 });
    tl.to(chevs, { autoAlpha: 0, duration: 0.2 }, 49.95);
    tl.to(radios, { autoAlpha: 1, duration: 0.3, stagger: 0.06 }, 50.05);
    tl.to(leds, { autoAlpha: 1, duration: 0.3, stagger: 0.06 }, 50.05);
    tl.to(vbar, { yPercent: 0, duration: 0.5, ease: "power3.out" }, 50.15);
    tap(51.0, cards[0], 120);
    tl.to(cards[0], { borderColor: C.violet, backgroundColor: "#f4f0ff", duration: 0.2 }, 51.0);
    tl.to(radios[0], { borderColor: C.violet, duration: 0.2 }, 51.0);
    tl.to(radios[0].firstElementChild, { scale: 1, duration: 0.35, ease: "back.out(3)" }, 51.02);
    tl.to(vb.querySelector(".v1"), { opacity: 1, duration: 0.25 }, 51.25);
    tap(52.4, vb);
    tl.to(vb, { scale: 0.95, duration: 0.08, yoyo: true, repeat: 1 }, 52.4);
    const led = leds[0];
    tl.to(led, { backgroundColor: "#ff3b30", boxShadow: "0 0 18px 6px rgba(255,59,48,.75)", duration: 0.05 }, 52.5);
    tl.to(led, { backgroundColor: "#5a1a1a", boxShadow: "0 0 0 0 rgba(255,59,48,0)", duration: 0.2 }, 53.65);
    cue(52.5, "evm");
    const stamp = el(`<div class="abs" style="left:380px;top:650px;width:320px;height:420px;filter:drop-shadow(0 0 30px rgba(139,109,255,.6))">${fingerprint(C.violet2)}</div>`, sP);
    gsap.set(stamp, { autoAlpha: 0, scale: 2.8, rotation: -30 });
    tl.to(stamp, { autoAlpha: 0.95, scale: 1, rotation: -12, duration: 0.2, ease: "power4.in" }, 53.3);
    tl.to(stamp, { x: 215, y: -300, scale: 0.42, rotation: 10, duration: 0.55, ease: "power3.inOut" }, 54.0);
    tl.to(stamp, { autoAlpha: 0, duration: 0.6, ease: "power2.in" }, 57.2);
    cue(53.5, "stamp");
    tl.to(pw, { keyframes: { x: [0, -18, 15, -10, 6, 0] }, duration: 0.35 }, 53.5);
    splash(53.5, 540, 860, 26, [C.violet2, C.violet], 23, 600);
    const ok = pgP.querySelector(".ok");
    fadeIn(ok, 54.05, 0.25);
    pop(ok.querySelector(".okc"), 54.15, 0.5);
    cue(54.15, "ding");
    cue(54.3, "sparkle");
    confetti(54.15, 540, 900, 140, 41);

    // ── step 4: results ──
    const C0 = 2 * Math.PI * 130;
    const pgR = page(`
      <div class="appbar" style="top:86px"><div style="display:flex;align-items:center;gap:14px"><span style="font-size:44px;line-height:1">‹</span><b style="font-size:34px">Nateeje</b></div><span class="chip" style="background:#efe9ff;color:${C.violet};font-size:20px">DEMO</span></div>
      <div class="abs" style="top:162px;left:30px;display:flex;align-items:center;gap:12px;font-weight:800;font-size:24px;color:#0b8a73"><i class="dot lv2"></i>LIVE <span class="muted" style="font-weight:600">· voting jaari hai</span></div>
      <svg class="abs" style="left:84px;top:214px" width="360" height="360" viewBox="0 0 360 360"><circle cx="180" cy="180" r="130" fill="none" stroke="#ece9f8" stroke-width="44"/>${CANDS.map(([, , c]) => `<circle class="seg" cx="180" cy="180" r="130" fill="none" stroke="${c}" stroke-width="44" transform="rotate(-90 180 180)" stroke-dasharray="0 ${C0}"/>`).join("")}</svg>
      <div class="abs" style="left:0;right:0;top:336px;text-align:center"><div class="h tot" style="font-size:72px">0</div><div class="muted" style="font-size:22px;font-weight:700">kul vote</div></div>
      <div class="abs" style="top:620px;left:24px;right:24px">${CANDS.map(
        ([n, , c, ini]) =>
          `<div style="display:flex;align-items:center;gap:16px;margin-bottom:22px"><div class="av" style="width:58px;height:58px;font-size:20px;background:${c}">${ini}</div><div style="flex:1"><div style="display:flex;justify-content:space-between;align-items:baseline;font-size:24px;font-weight:700"><span>${n}</span><span class="h pc" style="font-size:38px">0%</span></div><div style="height:16px;border-radius:8px;background:#ece9f8;margin-top:8px;overflow:hidden"><div class="bf" style="height:100%;width:0;border-radius:8px;background:${c}"></div></div></div></div>`,
      ).join("")}</div>
      <div class="btn sh" style="position:absolute;left:24px;right:24px;bottom:40px;border:3px solid ${C.violet};color:${C.violet};background:#fff;gap:12px"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="${C.violet}" stroke-width="2.4" stroke-linecap="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>Ask others to vote</div>
      <div class="dim"></div>
      <div class="sheet ss">
        <div style="width:80px;height:8px;border-radius:4px;background:#ddd8ef;margin:0 auto 22px"></div>
        <b style="font-size:30px">Share karo</b>
        <div style="display:flex;justify-content:space-between;margin-top:28px">${[
          ["WhatsApp", "#25d366", '<path d="M24 8a16 16 0 0 0-13.8 24L8 40l8.3-2.2A16 16 0 1 0 24 8Z" fill="none" stroke="#fff" stroke-width="3.5"/>'],
          ["Telegram", "#2aa4df", '<path d="M8 23l30-12-6 28-9-8-5 6v-9l14-12-17 10Z" fill="#fff"/>'],
          ["SMS", C.violet, '<rect x="8" y="10" width="32" height="24" rx="6" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M16 34l-4 6 10-6" fill="#fff"/>'],
          ["Copy link", "#8a86a6", '<path d="M20 28l8-8M17 22l-4 4a6 6 0 0 0 9 9l4-4M31 26l4-4a6 6 0 0 0-9-9l-4 4" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'],
        ]
          .map(([n, bg, g]) => `<div style="text-align:center;width:104px"><div class="ap" style="width:96px;height:96px;border-radius:30px;background:${bg};display:flex;align-items:center;justify-content:center;margin:0 auto"><svg width="56" height="56" viewBox="0 0 48 48">${g}</svg></div><div style="font-size:19px;font-weight:700;margin-top:10px">${n}</div></div>`)
          .join("")}</div>
        <div class="muted" style="margin-top:26px;font-size:22px;font-weight:700;background:#f4f2fb;border-radius:18px;padding:16px 20px;word-break:break-all">chunavkaro.zanthiumtechnosoft.com/up/lucknow-central</div>
      </div>`);
    gsap.set(pgR, { autoAlpha: 0 });
    push(pgP, pgR, 58.85);
    tl.set(status, { color: "#fff" }, 40.85);
    tl.set(status, { color: C.ink2 }, 58.85);
    const segs = [...pgR.querySelectorAll(".seg")], tot = pgR.querySelector(".tot"), rpc = [...pgR.querySelectorAll(".pc")], rbf = [...pgR.querySelectorAll(".bf")];
    draws.push((t) => {
      if (t < 58.5 || t > 73.5) return;
      const k = eo(prog(t, 59.4, 61.4));
      let cum = 0;
      CANDS.forEach((c, i) => {
        const len2 = (c[4] / 100) * C0 * k;
        segs[i].setAttribute("stroke-dasharray", `${Math.max(0, len2 - 4).toFixed(1)} ${C0}`);
        segs[i].setAttribute("stroke-dashoffset", (-cum).toFixed(1));
        cum += len2;
        const kk = eo(prog(t, 59.8 + i * 0.15, 61.6 + i * 0.15));
        rbf[i].style.width = `${((c[4] / 40) * 100 * kk).toFixed(1)}%`;
        rpc[i].textContent = `${(c[4] * kk).toFixed(1)}%`;
      });
      tot.textContent = fmtIN(Math.round(12486 * eo(prog(t, 59.4, 61.6))) + Math.max(0, Math.floor((t - 63) * 14)));
    });
    const lv2 = pgR.querySelector(".lv2");
    draws.push((t) => t > 58 && t < 74 && (lv2.style.opacity = (0.4 + 0.6 * Math.abs(Math.sin(t * 3))).toFixed(2)));
    // share
    const sh = pgR.querySelector(".sh"), ss = pgR.querySelector(".ss"), dimR = pgR.querySelector(".dim");
    fadeUp(sh, 61.8, 0.5, 30);
    gsap.set(ss, { yPercent: 110 });
    tap(67.4, sh);
    tl.to(dimR, { opacity: 0.45, duration: 0.35 }, 67.6);
    tl.to(ss, { yPercent: 0, duration: 0.5, ease: "power3.out" }, 67.6);
    cue(67.6, "swipe", 0.5);
    tap(68.4, pgR.querySelector(".ap"));
    const OUT = `<div class="bubble-out" style="padding:10px"><div style="background:#fff;border-radius:18px;overflow:hidden"><div style="background:linear-gradient(135deg,#5b2ee6,#2a1680);height:116px;display:flex;align-items:center;justify-content:center;gap:12px">${inkDrop(54)}<span class="stencil" style="font-size:46px;color:#fff">JANMAT</span></div><div style="padding:12px 16px"><b style="font-size:22px;display:block">Lucknow Central Janmat 2027</b><span class="muted" style="font-size:19px;font-weight:600">chunavkaro.zanthiumtechnosoft.com</span></div></div><div style="padding:12px 8px 2px">Lucknow Central ka poll live hai! Aap bhi vote karo:<br><span style="color:${C.violet};text-decoration:underline;word-break:break-all">chunavkaro.zanthiumtechnosoft.com/up/lucknow-central</span></div><div class="muted" style="text-align:right;font-size:17px;padding:0 6px">6:42 PM ✓✓</div></div>`;
    const REPLIES = [[70.1, "Mummy", C.coral, "Kar diya vote!"], [70.8, "Chhotu", "#0b8a73", "Main bhi! Doston ko bhej raha hu."], [71.5, "Papa", "#b37400", "Sharma ji ko bhi bhejo."]];
    const pgC = page(
      `<div style="background:${C.ink2};color:#fff;padding:92px 24px 22px;display:flex;align-items:center;gap:16px;flex:none">
        <span style="font-size:44px;line-height:1">‹</span><div class="av" style="width:70px;height:70px;font-size:28px;background:${C.marigold};color:${C.ink2};box-shadow:none">P</div>
        <div><b style="font-size:28px;display:block">Parivaar Group</b><span style="font-size:20px;color:#bdb6e8;font-weight:600">Mummy, Papa, Chhotu, +5</span></div></div>
      <div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;padding-bottom:16px">${OUT}${REPLIES.map(([, who, c, text]) => `<div class="bubble-in"><b style="color:${c};font-size:20px;display:block">${who}</b>${text}</div>`).join("")}</div>
      <div style="flex:none;background:#fff;padding:18px 20px 40px;display:flex;gap:12px;align-items:center"><div style="flex:1;height:64px;border-radius:32px;background:#f1eff8;color:#9a95b8;font-size:22px;font-weight:600;display:flex;align-items:center;padding:0 22px">Message</div><div style="width:64px;height:64px;border-radius:50%;background:${C.violet}"></div></div>`,
      "#ebe7f7",
    );
    pgC.style.display = "flex";
    pgC.style.flexDirection = "column";
    gsap.set(pgC, { autoAlpha: 0 });
    push(pgR, pgC, 68.7);
    tl.set(status, { color: "#fff" }, 68.7);
    const msgs = [pgC.querySelector(".bubble-out"), ...pgC.querySelectorAll(".bubble-in")];
    [69.2, ...REPLIES.map((r) => r[0])].forEach((t, i) => {
      gsap.set(msgs[i], { autoAlpha: 0, y: 24, scale: 0.92 });
      tl.to(msgs[i], { autoAlpha: 1, y: 0, scale: 1, duration: 0.35, ease: "back.out(2)" }, t);
      cue(t, i ? "notif" : "send");
    });
    [[120, 700], [960, 820], [110, 1120], [970, 1200], [150, 1450], [930, 1500]].forEach(([x, y], i) => {
      const b = el(`<div class="abs chip" style="left:${x - 90}px;top:${y}px;background:${C.marigold};color:${C.ink2};font-size:34px;padding:12px 26px">+1 vote</div>`, sP);
      const t = 70.1 + i * 0.4;
      pop(b, t, 0.4);
      tl.to(b, { y: -140, autoAlpha: 0, duration: 1.4, ease: "power1.in" }, t + 0.5);
      cue(t, "pop", 0.35);
    });
    whipOut(sP, 72.95);
  }

  // ════════ 10. BHAROSA KYUN KAREIN?  73.1–103.2 s ════════
  function iconNoFees(box, t0, c) {
    const fg = c.fg;
    const G = [
      `<rect x="66" y="40" width="68" height="120" rx="14" fill="none" stroke="${fg}" stroke-width="9"/><path d="M100 70v46M82 100l18 18 18-18" fill="none" stroke="${fg}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<circle cx="88" cy="78" r="26" fill="none" stroke="${fg}" stroke-width="9"/><path d="M44 154q44-60 88 0" fill="none" stroke="${fg}" stroke-width="9" stroke-linecap="round"/><path d="M152 64v40M132 84h40" stroke="${fg}" stroke-width="9" stroke-linecap="round"/>`,
      `<text x="100" y="140" text-anchor="middle" font-family="Public Sans" font-weight="800" font-size="116" fill="${fg}">₹</text>`,
    ];
    box.innerHTML = `<svg viewBox="0 0 660 240" width="760" height="276">${G.map((g, i) => `<g transform="translate(${i * 230} 20)"><rect width="200" height="200" rx="44" fill="rgba(255,255,255,.1)" stroke="${fg}" stroke-opacity=".5" stroke-width="5"/>${g}<path class="sl" d="M28 172L172 28" stroke="${c.ac}" stroke-width="20" stroke-linecap="round"/></g>`).join("")}</svg>`;
    box.querySelectorAll(".sl").forEach((p, i) => {
      gsap.set(p, { strokeDasharray: 210, strokeDashoffset: 210 });
      tl.to(p, { strokeDashoffset: 0, duration: 0.22, ease: "power2.out" }, t0 + 0.7 + i * 0.32);
      cue(t0 + 0.7 + i * 0.32, "swipe", 0.8);
    });
  }
  function iconAnon(box, t0, c) {
    box.innerHTML = `<svg viewBox="0 0 560 340" width="660" height="400">
      <rect x="20" y="20" width="520" height="300" rx="36" fill="rgba(255,255,255,.06)" stroke="${c.ac}" stroke-width="6"/>
      <circle cx="140" cy="190" r="72" fill="${c.ac}" opacity=".3"/>
      <g class="face"><circle cx="140" cy="172" r="28" fill="${c.fg}"/><path d="M92 240q48-60 96 0Z" fill="${c.fg}"/></g>
      <text class="q" x="140" y="226" text-anchor="middle" font-family="Big Shoulders" font-weight="900" font-size="110" fill="${c.ac}">?</text>
      <g class="ln" fill="${c.fg}" opacity=".45"><rect x="250" y="130" width="240" height="22" rx="11"/><rect x="250" y="180" width="180" height="22" rx="11"/><rect x="250" y="230" width="210" height="22" rx="11"/></g>
      <g class="hs" font-family="Consolas,ui-monospace,monospace" font-weight="700" font-size="30" fill="${c.ac}"><text x="250" y="150">#a9f3c07e21</text><text x="250" y="200">#4e0b77fa9c</text><text x="250" y="250">#d21c5e0b38</text></g>
      <rect class="scan" x="20" y="24" width="520" height="8" fill="${c.ac}"/></svg>`;
    const q = (s) => box.querySelector(s);
    gsap.set([q(".q"), q(".hs"), q(".scan")], { autoAlpha: 0 });
    tl.set(q(".scan"), { autoAlpha: 1 }, t0 + 0.55);
    tl.fromTo(q(".scan"), { y: 0 }, { y: 288, duration: 0.7, ease: "none", immediateRender: false }, t0 + 0.55);
    tl.to(q(".scan"), { autoAlpha: 0, duration: 0.15 }, t0 + 1.25);
    cue(t0 + 0.55, "scan");
    tl.to([q(".face"), q(".ln")], { autoAlpha: 0, duration: 0.25 }, t0 + 0.9);
    tl.to([q(".q"), q(".hs")], { autoAlpha: 1, duration: 0.3 }, t0 + 1.0);
  }
  function iconLocks(box, t0, c) {
    box.innerHTML = `<svg viewBox="0 0 660 370" width="740" height="415">${["Browser", "Device", "Network"]
      .map((l, i) => {
        const x = 110 + i * 220;
        return `<path class="sh" d="M${x - 44} 170V120A44 44 0 0 1 ${x + 44} 120V170" fill="none" stroke="${c.fg}" stroke-width="20" stroke-linecap="round"/><rect x="${x - 78}" y="160" width="156" height="130" rx="26" fill="${c.ac}"/><circle cx="${x}" cy="212" r="16" fill="${C.ink2}"/><rect x="${x - 6}" y="216" width="12" height="38" rx="6" fill="${C.ink2}"/><text x="${x}" y="350" text-anchor="middle" font-family="Public Sans" font-weight="800" font-size="30" letter-spacing="3" fill="${c.fg}">${l.toUpperCase()}</text>`;
      })
      .join("")}</svg>`;
    box.querySelectorAll(".sh").forEach((s, i) => {
      gsap.set(s, { y: -44 });
      tl.to(s, { y: 0, duration: 0.16, ease: "power4.in" }, t0 + 0.6 + i * 0.38);
      cue(t0 + 0.76 + i * 0.38, "lock");
    });
  }
  function iconSealed(box, t0) {
    box.innerHTML = `<svg viewBox="0 0 600 420" width="660" height="462" style="overflow:visible">
      <path d="M300 20L450 75V190Q450 320 300 390Q150 320 150 190V75Z" fill="${C.ink2}"/>
      <rect x="240" y="120" width="120" height="150" rx="14" fill="#fff"/>
      <path d="M266 196l24 24 46-52" fill="none" stroke="${C.violet}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <g class="pen"><g transform="translate(560 0) rotate(40)"><rect x="-18" y="0" width="36" height="170" rx="6" fill="${C.coral}"/><rect x="-18" y="-30" width="36" height="34" rx="8" fill="#f6b4c0"/><path d="M-18 170L0 214L18 170Z" fill="#f3d6a4"/><path d="M-6 200L0 214L6 200Z" fill="${C.ink2}"/></g></g>
      <g class="x" stroke="#e5383b" stroke-width="18" stroke-linecap="round"><path d="M410 140l60 60M470 140l-60 60"/></g></svg>`;
    const pen = box.querySelector(".pen"), x = box.querySelector(".x");
    gsap.set(pen, { x: 260, y: -140, autoAlpha: 0 });
    gsap.set(x, { autoAlpha: 0, scale: 0, svgOrigin: "440 170" });
    tl.to(pen, { x: 0, y: 0, autoAlpha: 1, duration: 0.32, ease: "power2.in" }, t0 + 0.6);
    tl.to(pen, { x: 220, y: -170, rotation: 40, svgOrigin: "470 120", duration: 0.55, ease: "power2.out" }, t0 + 0.93);
    tl.to(x, { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(3)" }, t0 + 0.93);
    tl.to(x, { autoAlpha: 0, duration: 0.4 }, t0 + 2.4);
    cue(t0 + 0.92, "deny");
  }
  function iconOnePoll(box, t0, c) {
    box.innerHTML = `<svg viewBox="0 0 600 440" width="640" height="470" style="overflow:visible">
      <ellipse cx="300" cy="380" rx="220" ry="46" fill="${c.ac}" opacity=".18"/>
      <path d="M170 380q40-40 120-30q90-20 140 20q-40 40-130 40q-90 6-130-30Z" fill="none" stroke="${c.ac}" stroke-width="5" stroke-dasharray="10 10"/>
      <g class="ghost"><path d="M480 372C480 372 430 312 430 282A50 50 0 1 1 530 282C530 312 480 372 480 372Z" fill="none" stroke="${c.fg}" stroke-width="6" stroke-dasharray="12 10"/></g>
      <g class="pin"><path d="M300 372C300 372 200 250 200 180A100 100 0 1 1 400 180C400 250 300 372 300 372Z" fill="${c.ac}"/><circle cx="300" cy="180" r="62" fill="${c.bg}"/><text x="300" y="214" text-anchor="middle" font-family="Big Shoulders" font-weight="900" font-size="100" fill="${c.fg}">1</text></g>
      <g class="x" stroke="#ff5a5f" stroke-width="14" stroke-linecap="round"><path d="M450 252l60 60M510 252l-60 60"/></g></svg>`;
    const pin = box.querySelector(".pin"), ghost = box.querySelector(".ghost"), x = box.querySelector(".x");
    gsap.set(pin, { y: -520, autoAlpha: 0 });
    tl.to(pin, { y: 0, autoAlpha: 1, duration: 0.75, ease: "bounce.out" }, t0 + 0.45);
    cue(t0 + 0.78, "pop");
    gsap.set(ghost, { y: -300, autoAlpha: 0 });
    tl.to(ghost, { y: 0, autoAlpha: 0.5, duration: 0.4, ease: "power2.in" }, t0 + 1.4);
    tl.to(ghost, { autoAlpha: 0, duration: 0.35 }, t0 + 2.2);
    gsap.set(x, { autoAlpha: 0 });
    tl.to(x, { autoAlpha: 1, duration: 0.2 }, t0 + 1.8);
    tl.to(x, { autoAlpha: 0, duration: 0.35 }, t0 + 2.4);
    cue(t0 + 1.8, "deny", 0.6);
  }
  function iconLaw(box, t0, c) {
    let ticks = "";
    for (let i = 0; i < 12; i++) ticks += `<path transform="rotate(${i * 30} 300 200)" d="M300 70v22" stroke="${c.fg}" stroke-width="8" stroke-linecap="round"/>`;
    box.innerHTML = `<svg viewBox="0 0 600 450" width="640" height="480" style="overflow:visible">
      <circle cx="300" cy="200" r="150" fill="rgba(255,255,255,.08)" stroke="${c.fg}" stroke-width="12"/>${ticks}
      <path class="hh" d="M300 200V130" stroke="${c.fg}" stroke-width="14" stroke-linecap="round"/>
      <path class="mh" d="M300 200V88" stroke="${c.ac}" stroke-width="10" stroke-linecap="round"/>
      <circle cx="300" cy="200" r="14" fill="${c.fg}"/>
      <g class="pz"><circle cx="300" cy="200" r="150" fill="${c.bg}" opacity=".85"/><rect x="250" y="135" width="36" height="130" rx="12" fill="${c.ac}"/><rect x="314" y="135" width="36" height="130" rx="12" fill="${c.ac}"/></g>
      <g class="st"><g transform="rotate(-8 300 400)"><rect x="110" y="360" width="380" height="84" rx="14" fill="none" stroke="${c.ac}" stroke-width="7"/><text x="300" y="420" text-anchor="middle" font-family="Big Shoulders" font-weight="900" font-size="58" letter-spacing="3" fill="${c.ac}">SILENCE PERIOD</text></g></g></svg>`;
    const q = (s) => box.querySelector(s);
    tl.to(q(".mh"), { rotation: 1080, svgOrigin: "300 200", duration: 1.0, ease: "power3.out" }, t0 + 0.25);
    tl.to(q(".hh"), { rotation: 90, svgOrigin: "300 200", duration: 1.0, ease: "power3.out" }, t0 + 0.25);
    gsap.set(q(".pz"), { autoAlpha: 0, scale: 0.6, svgOrigin: "300 200" });
    tl.to(q(".pz"), { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(2)" }, t0 + 1.3);
    cue(t0 + 1.3, "tick");
    gsap.set(q(".st"), { autoAlpha: 0, scale: 1.8, svgOrigin: "300 400" });
    tl.to(q(".st"), { autoAlpha: 1, scale: 1, duration: 0.22, ease: "power4.in" }, t0 + 1.65);
    cue(t0 + 1.87, "stamp", 0.5);
  }
  {
    const s10 = scene(73.1, 103.2);
    el('<div class="layer" style="background:radial-gradient(80% 55% at 50% 45%,#2d1c8c 0%,#130d3a 70%,#0f0c24 100%)"></div>', s10);
    const r = el(`<div class="abs" style="left:-210px;top:210px">${rangoli(1500, 0.16)}</div>`, s10);
    draws.push((t) => t > 73 && t < 103.5 && (r.style.transform = `rotate(${(-t * 5).toFixed(2)}deg)`));
    whipIn(s10, 73.1);
    const t1 = el('<div class="h center" style="top:600px;font-size:260px">Bharosa</div>', s10);
    const t2 = el(`<div class="h center" style="top:850px;font-size:160px;color:${C.marigold}">kyun karein?</div>`, s10);
    reveal(t1, 73.3, { chars: true, stagger: 0.04 });
    cue(73.3, "hit");
    reveal(t2, 73.75, { stagger: 0.08 });
    tl.to([t1, t2], { autoAlpha: 0, scale: 1.15, filter: "blur(14px)", duration: 0.35, ease: "power2.in" }, 75.65);
    const back = [-5, 4].map((rot) => el(`<div class="bcard" style="background:rgba(255,255,255,.07);border:2px solid rgba(255,255,255,.1);transform:rotate(${rot}deg) translateY(${rot * 6}px)"></div>`, s10));
    back.forEach((b) => fadeIn(b, 75.9));
    const CARDS = [
      { bg: C.violet, fg: "#fff", ac: C.marigold, title: "Na app.<br>Na signup.<br>Na fees.", sub: "Link kholo, seedha vote karo.", icon: iconNoFees },
      { bg: C.ink2, fg: "#fff", ac: C.violet2, title: "Gumnaam<br>vote", sub: "Naam, number, email: kuch nahi maanga jaata.", icon: iconAnon },
      { bg: "#0b8a73", fg: "#fff", ac: C.marigold, title: "Ek vote,<br>teen taale", sub: "Duplicate vote pe browser, device aur network ki jaanch.", icon: iconLocks },
      { bg: C.marigold, fg: C.ink2, ac: C.violet, title: "Vote<br>pakka", sub: "Pada hua vote badla nahi ja sakta.", icon: iconSealed },
      { bg: "#2a1f7a", fg: "#fff", ac: C.teal2, title: "Ek seat,<br>ek poll", sub: "Har seat pe ek hi poll. Koi confusion nahi.", icon: iconOnePoll },
      { bg: "#b8383a", fg: "#fff", ac: C.marigold, title: "Kanoon ka<br>palan", sub: "Silence period mein voting aur nateeje band.", icon: iconLaw },
    ];
    const TC = [76.0, 80.5, 85.0, 89.5, 94.0, 98.5];
    const dots = el(`<div class="center" style="top:1572px;display:flex;justify-content:center;gap:14px">${CARDS.map(() => '<span style="display:block;width:18px;height:18px;border-radius:9px;background:rgba(255,255,255,.3)"></span>').join("")}</div>`, s10);
    fadeIn(dots, 75.9);
    CARDS.forEach((c, i) => {
      const t0 = TC[i];
      const card = el(
        `<div class="bcard" style="background:${c.bg};color:${c.fg};${c.bg === C.ink2 ? `border:3px solid ${C.violet2}` : ""}">
          <div class="h" style="font-size:46px;opacity:.8">0${i + 1} <span style="opacity:.5">/ 06</span></div>
          <div class="ico abs" style="left:40px;right:40px;top:130px;height:470px;display:flex;align-items:center;justify-content:center"></div>
          <div class="abs" style="left:64px;right:64px;top:640px"><div class="h ttl" style="font-size:124px;line-height:.92">${c.title}</div><div class="sub" style="font-size:40px;font-weight:600;line-height:1.3;margin-top:30px;opacity:.92">${c.sub}</div></div></div>`,
        s10,
      );
      gsap.set(card, { autoAlpha: 0, x: 1150, rotation: 10 });
      tl.to(card, { autoAlpha: 1, x: 0, rotation: 0, duration: 0.6, ease: "power3.out" }, t0);
      if (i < CARDS.length - 1) tl.to(card, { x: -1150, rotation: -10, duration: 0.45, ease: "power2.in" }, TC[i + 1] - 0.3);
      else tl.to(card, { scale: 0.9, autoAlpha: 0, duration: 0.4, ease: "power2.in" }, 102.8);
      cue(t0, "hit", 0.8);
      fadeUp(card.querySelector(".ttl"), t0 + 0.2, 0.5, 40);
      fadeUp(card.querySelector(".sub"), t0 + 0.45, 0.5, 30);
      c.icon(card.querySelector(".ico"), t0, c);
      const d = dots.children[i];
      tl.to(d, { width: 64, backgroundColor: C.marigold, duration: 0.3 }, t0);
      if (i < CARDS.length - 1) tl.to(d, { width: 18, backgroundColor: "rgba(255,255,255,.3)", duration: 0.3 }, TC[i + 1]);
    });
    tl.to([...back, dots], { autoAlpha: 0, duration: 0.4 }, 102.8);
  }

  // ════════ 11. MONTAGE: inked fingers become India  103–113 s ════════
  {
    const s11 = scene(103.0, 113.1, 0.6);
    el('<div class="layer" style="background:linear-gradient(#0f0c24 0%,#1c1348 45%,#3a1d4f 80%,#5a2a3f 100%)"></div>', s11);
    const PEOPLE = [
      ["Kisaan", "#7a4a2a", "#efe8d8", "#d9cfb8", ""],
      ["Student", "#c68642", "#3b5bdb", "#2f49b0", "student"],
      ["Dukaandaar", "#a0673f", "#8c2f39", "#6e222b", ""],
      ["Nurse", "#8d5524", "#0fa98d", "#f6f5fc", ""],
      ["Daadi-maa", "#b07b4f", "#e8a33d", "#b5302b", "daadi"],
    ];
    const TIPS = [];
    PEOPLE.forEach(([who, skin, sleeve, cuff, kind], i) => {
      const cx = 108 + i * 216;
      const outer = el(`<div class="abs" style="left:${cx - 110}px;top:1150px;width:220px;height:820px"></div>`, s11);
      const inner = el(`<div style="transform-origin:50% 100%">${hand(skin, sleeve, cuff, kind)}</div>`, outer);
      const lab = el(`<div class="abs chip" style="left:${cx - 98}px;width:196px;justify-content:center;top:1088px;background:rgba(255,255,255,.12);color:#fff;font-size:24px;padding:8px 0">${who.toUpperCase()}</div>`, s11);
      gsap.set(outer, { y: 820 });
      tl.to(outer, { y: 0, duration: 0.8, ease: "back.out(1.3)" }, 103.3 + i * 0.4);
      fadeUp(lab, 103.7 + i * 0.4, 0.4, 20);
      cue(103.3 + i * 0.4, "pop", 0.4);
      draws.push((t) => t > 103 && t < 113.2 && (inner.style.transform = `rotate(${(Math.sin(t * 1.3 + i) * 2.2).toFixed(2)}deg)`));
      TIPS.push([cx - 110 + 147, 1150 + 70]);
      const glow = el(`<div class="abs" style="left:${cx - 110 + 147 - 50}px;top:${1150 + 70 - 50}px;width:100px;height:100px;border-radius:50%;background:radial-gradient(circle,rgba(139,109,255,.95),rgba(139,109,255,0) 70%)"></div>`, s11);
      fadeIn(glow, 106.0 + i * 0.08, 0.3);
      tl.to(glow, { scale: 1.4, duration: 0.5, yoyo: true, repeat: 5, ease: "sine.inOut" }, 106.3);
    });
    cue(106.2, "shimmer");
    const dproj = d3.geoMercator().fitExtent([[150, 130], [930, 760]], india);
    const R6 = rng(31);
    const dots = [];
    for (let y = 130; y <= 760; y += 19)
      for (let x = 150; x <= 930; x += 19)
        if (d3.geoContains(india, dproj.invert([x, y]))) dots.push({ x, y, src: dots.length % 5, d: R6() * 1.4, col: R6() < 0.18 ? C.marigold : C.violet2 });
    burst(106.3, 6.9, (ctx, lt) => {
      for (const p of dots) {
        const k = clamp((lt - p.d) / 1.1);
        if (k <= 0) continue;
        const e = eio(k), [sx, sy] = TIPS[p.src];
        const cx = (sx + p.x) / 2 + (p.src - 2) * 60, cy = Math.min(sy, p.y) - 260;
        const x = (1 - e) ** 2 * sx + 2 * (1 - e) * e * cx + e * e * p.x;
        const y = (1 - e) ** 2 * sy + 2 * (1 - e) * e * cy + e * e * p.y;
        ctx.globalAlpha = k < 1 ? 0.9 : 0.7 + 0.3 * Math.sin((lt + p.d) * 3);
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(x, y, k < 1 ? 4 : 5.5, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    const l1 = el('<div class="h center" style="top:790px;font-size:140px">Chunav aapka.</div>', s11);
    const l2 = el(`<div class="h center" style="top:925px;font-size:140px;color:${C.marigold}">Raay bhi aapki.</div>`, s11);
    reveal(l1, 107.7, { stagger: 0.08 });
    reveal(l2, 109.3, { stagger: 0.08 });
    cue(109.3, "hit", 0.6);
    tl.to(s11, { opacity: 0, duration: 0.45 }, 112.65);
  }

  // ════════ 12. END CARD  112.9–120 s ════════
  {
    const s12 = scene(112.9, 120.1);
    el('<div class="layer" style="background:radial-gradient(90% 60% at 50% 42%,#221a5e 0%,#0f0c24 72%)"></div>', s12);
    const inner = el('<div class="layer"></div>', s12);
    tl.fromTo(inner, { scale: 1 }, { scale: 1.03, duration: 6, ease: "none", immediateRender: false }, 114);
    const r = el(`<div class="abs" style="left:-60px;top:180px">${rangoli(1200, 0.12)}</div>`, inner);
    draws.push((t) => t > 112.8 && (r.style.transform = `rotate(${(t * 6).toFixed(2)}deg)`));
    const tor = toran(inner, 77);
    gsap.set(tor, { y: -330 });
    tl.to(tor, { y: 0, duration: 1, ease: "bounce.out" }, 113.6);
    const drop = el(`<div class="abs" style="left:430px;top:573px;width:220px;height:220px;transform-origin:50% 95%">${inkDrop(220, false)}</div>`, inner);
    gsap.set(drop, { autoAlpha: 0 });
    tl.fromTo(drop, { autoAlpha: 1, y: -900, scaleY: 1.35, scaleX: 0.85 }, { y: 0, duration: 0.45, ease: "power2.in", immediateRender: false }, 113.0);
    tl.set(drop, { autoAlpha: 0 }, 113.47);
    const ring = el('<div class="abs" style="left:440px;top:680px;width:200px;height:200px;border-radius:50%;border:6px solid #8b6dff"></div>', inner);
    gsap.set(ring, { scale: 0, autoAlpha: 0 });
    tl.fromTo(ring, { scale: 0.2, autoAlpha: 1 }, { scale: 6, autoAlpha: 0, duration: 1.1, ease: "power2.out", immediateRender: false }, 113.45);
    splash(113.45, 540, 780, 40, [C.violet2, C.marigold, C.violet], 61);
    cue(113.0, "drop");
    cue(113.45, "splash");
    cue(113.45, "boom", 0.8);
    const logo = el(`<div class="abs" style="left:400px;top:530px;width:280px;height:280px">${inkDrop(280)}</div>`, inner);
    pop(logo, 113.5, 0.7, "back.out(1.8)");
    const chk = logo.querySelector(".chk");
    gsap.set(chk, { strokeDasharray: 12, strokeDashoffset: 12 });
    tl.to(chk, { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }, 113.85);
    const word = el('<div class="stencil center" style="top:850px;font-size:230px">JANMAT</div>', inner);
    reveal(word, 113.9, { chars: true, stagger: 0.05 });
    const tag = el('<div class="center" style="top:1110px;font-size:66px;font-weight:800">Aapki seat, <em>aapki raay.</em></div>', inner);
    fadeUp(tag, 114.5);
    const url = el(
      `<div class="center" style="top:1240px"><span style="display:inline-block;background:${C.marigold};color:${C.ink2};font-weight:900;font-size:44px;padding:20px 44px;border-radius:999px;box-shadow:0 16px 50px rgba(255,182,39,.35)">chunavkaro.zanthiumtechnosoft.com</span></div>`,
      inner,
    );
    pop(url.firstElementChild, 114.9, 0.55);
    cue(114.9, "pop");
    const by = el('<div class="center" style="top:1390px;font-size:32px;font-weight:700;letter-spacing:.22em;color:#bdb6e8">BY ZANTHIUM TECHNOSOFT</div>', inner);
    fadeUp(by, 115.3, 0.5, 20);
    const disc = el(
      '<div class="center" style="top:1610px;padding:0 90px;font-size:30px;font-weight:600;line-height:1.45;color:rgba(246,245,252,.75)">Unofficial opinion poll. Election Commission of India se koi sambandh nahi. Nateeje sirf yahan vote karne walon ki raay hain.</div>',
      inner,
    );
    fadeUp(disc, 115.6, 0.6, 20);
  }

  // ════════ captions (the voiceover script, for sound-off viewing) ════════
  const CAPS = [
    [8.3, 10.1, "Har koi *andaaza* lagata hai."],
    [10.2, 12.9, "Bade surveys poore *rajya* ki baat karte hain."],
    [13.1, 14.8, "Par aapki *apni seat?*"],
    [15.0, 17.6, "Uska mood *koi nahi* poochta."],
    [19.25, 20.4, "Ab *hum* poochenge."],
    [20.45, 21.7, "Pesh hai *Janmat.*"],
    [22.2, 24.6, "Desh ki *har Vidhan Sabha seat* ke liye"],
    [24.6, 26.0, "public opinion poll."],
    [26.1, 27.9, "Poori *4,123.*"],
    [28.3, 30.8, "Kaise? *Bas chaar step.*"],
    [31.4, 33.0, "Pehla: *apni seat dhoondho.*"],
    [33.0, 34.0, "Rajya chuno,"],
    [34.0, 35.7, "ya *seedha naam* likho."],
    [36.3, 38.0, "Map pe apni seat ki *seema*"],
    [38.0, 39.6, "bhi dekh lo."],
    [41.2, 43.4, "Doosra: *candidates ko jaano.*"],
    [44.2, 45.6, "Kaun khada hai,"],
    [45.6, 47.6, "*sab ek jagah.*"],
    [50.3, 52.3, "Teesra: *ek tap,*"],
    [52.3, 53.4, "aur vote ho gaya."],
    [54.4, 56.3, "Is baar *syahi* ungli pe nahi,"],
    [56.3, 58.4, "*screen pe* lagegi!"],
    [59.3, 60.6, "Aur chautha:"],
    [60.6, 63.4, "dekho aapki seat *kya soch rahi hai.*"],
    [67.1, 68.6, "Phir *link bhejo:*"],
    [68.6, 70.5, "family group, dost, mohalla."],
    [70.6, 71.8, "Jitni zyada raay,"],
    [71.8, 73.0, "utni *saaf tasveer.*"],
    [73.4, 75.8, "Ab sawaal: *bharosa kyun karein?*"],
    [76.3, 79.6, "Na app, na signup, *na koi fees.*"],
    [80.8, 82.5, "Naam, number, *kuch nahi* maanga jaata."],
    [82.5, 84.4, "Vote *gumnaam* rehta hai."],
    [85.3, 86.9, "Farzi vote rokne ke liye *teen taale:*"],
    [86.9, 88.9, "browser, device aur network."],
    [89.8, 92.6, "Ek baar pada vote, *badla nahi ja sakta.*"],
    [94.3, 96.0, "Har seat pe *ek hi poll.*"],
    [96.0, 97.8, "Koi confusion nahi."],
    [98.8, 100.6, "Aur chunav ke *silence period* mein"],
    [100.6, 102.8, "voting aur nateeje band, *kanoon ke hisaab se.*"],
    [103.4, 105.2, "*Kisaan* ho ya *student,*"],
    [105.2, 107.2, "*dukaandaar* ho ya *daadi-maa.*"],
    [107.6, 109.4, "Chunav aapka hai,"],
    [109.4, 111.8, "toh *raay bhi aapki.*"],
  ];
  const capSpan = cap.firstElementChild;
  let capCur = -2;
  draws.push((t) => {
    const i = CAPS.findIndex(([a, b]) => t >= a && t < b);
    if (i !== capCur) {
      capCur = i;
      capSpan.innerHTML = i < 0 ? "" : CAPS[i][2].replace(/\*(.+?)\*/g, "<em>$1</em>");
    }
    if (i < 0) return void (cap.style.opacity = 0);
    const [a, b] = CAPS[i];
    const k = eo(prog(t, a, a + 0.18));
    cap.style.opacity = Math.min(1, (t - a) / 0.1, (b - t) / 0.1).toFixed(2);
    cap.style.transform = `translateY(${((1 - k) * 18).toFixed(1)}px) scale(${(0.92 + 0.08 * k).toFixed(3)})`;
  });

  // film grain, reshuffled every frame
  {
    const gc = document.createElement("canvas");
    gc.width = gc.height = 256;
    const g2 = gc.getContext("2d");
    const id = g2.createImageData(256, 256);
    const Rg = rng(99);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = Rg() * 255;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = 255;
    }
    g2.putImageData(id, 0, 0);
    grain.style.backgroundImage = `url(${gc.toDataURL()})`;
    draws.push((t) => {
      const f = Math.round(t * FPS);
      grain.style.backgroundPosition = `${(f * 137) % 256}px ${(f * 71) % 256}px`;
    });
  }

  // ── public API ──
  window.seek = (t) => {
    tl.time(t, false);
    for (const d of draws) d(t);
  };
  window.DURATION = DUR;
  const q = new URLSearchParams(location.search);
  if (!q.has("render")) {
    const fit = () => (stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`);
    fit();
    addEventListener("resize", fit);
  }
  const start = +(q.get("t") || 0);
  window.seek(start);
  if (q.has("play"))
    document.body.addEventListener(
      "click",
      async () => {
        const buf = await renderAudio();
        const ac = new AudioContext();
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(ac.destination);
        const t0 = ac.currentTime + 0.1;
        src.start(t0, start);
        const loop = () => {
          const t = start + ac.currentTime - t0;
          if (t < DUR) (window.seek(Math.max(start, t)), requestAnimationFrame(loop));
        };
        loop();
      },
      { once: true },
    );
  window.ready = true;
})().catch((e) => {
  window.readyError = String(e && e.stack ? e.stack : e);
  throw e;
});
