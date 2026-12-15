/* Seeded PRNG, shared with scenes.js, so every render is identical. */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/*
 * Original score and sound effects, synthesized offline (no samples, nothing to license):
 * tabla + tanpura at the chai tapri, a tense pulse under the survey, a dhol drop on the reveal,
 * a lighter groove under the app steps, full bhangra under "Bharosa kyun karein?", a bansuri
 * outro. Sound effects come from window.CUES, which scenes.js fills next to each animation.
 */
async function renderAudio(dur = 120, sr = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
  const R = rng(42);
  const noiseBuf = ctx.createBuffer(1, sr * 2, sr);
  noiseBuf.getChannelData(0).forEach((_, i, d) => (d[i] = R() * 2 - 1));

  // master: glue compressor, then a brickwall-ish limiter, then a fade at the very end
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.1;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 10;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, 0);
  master.gain.setValueAtTime(0.85, dur - 3);
  master.gain.linearRampToValueAtTime(0, dur - 0.1);
  master.connect(comp).connect(limiter).connect(ctx.destination);

  const verb = ctx.createConvolver();
  const ir = ctx.createBuffer(2, sr * 2.4, sr);
  for (let c = 0; c < 2; c++) ir.getChannelData(c).forEach((_, i, d) => (d[i] = (R() * 2 - 1) * (1 - i / d.length) ** 3.2));
  verb.buffer = ir;
  verb.connect(master);

  function bus(gain, rev, pan = 0, lp = 0) {
    const g = ctx.createGain();
    g.gain.value = gain;
    let tail = g;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      tail = tail.connect(f);
    }
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    tail.connect(p).connect(master);
    if (rev) {
      const s = ctx.createGain();
      s.gain.value = rev;
      p.connect(s).connect(verb);
    }
    return g;
  }
  const drums = bus(0.8, 0.1);
  const perc = bus(0.5, 0.15, 0.15);
  const music = bus(0.5, 0.3);
  const lead = bus(0.42, 0.45, -0.1);
  const drone = bus(0, 0.3, 0, 1800);
  const fx = bus(0.75, 0.18);

  function env(param, t, a, peak, d) {
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(out, t, f, d, { type = "sine", gain = 0.5, a = 0.004, f2, glide = 0.1, det = 0 } = {}) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.detune.value = det;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + glide);
    env(g.gain, t, a, gain, d);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + a + d + 0.02);
  }
  function hiss(out, t, d, { gain = 0.5, type = "bandpass", f = 1000, f2, q = 1, a = 0.002 } = {}) {
    const s = ctx.createBufferSource();
    const fl = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    env(g.gain, t, a, gain, d);
    s.connect(fl).connect(g).connect(out);
    s.start(t, R() * 1.5);
    s.stop(t + a + d + 0.02);
  }
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

  // ── percussion ──
  const I = {
    dhol: (t, v = 1) => {
      tone(drums, t, 120, 0.5, { gain: 0.95 * v, f2: 48, glide: 0.14 });
      hiss(drums, t, 0.03, { gain: 0.25 * v, type: "lowpass", f: 1200 });
    },
    tilli: (t, v = 1) => {
      hiss(perc, t, 0.07, { gain: 0.55 * v, f: 2600, q: 1.4 });
      tone(perc, t, 540, 0.07, { type: "triangle", gain: 0.18 * v });
    },
    na: (t, v = 1) => {
      tone(perc, t, 680, 0.32, { gain: 0.32 * v });
      tone(perc, t, 1360, 0.14, { gain: 0.1 * v });
      hiss(perc, t, 0.02, { gain: 0.15 * v, type: "highpass", f: 4000 });
    },
    ge: (t, v = 1) => tone(drums, t, 78, 0.55, { gain: 0.7 * v, f2: 104, glide: 0.18 }),
    ti: (t, v = 1) => tone(perc, t, 920, 0.08, { gain: 0.16 * v }),
    shaker: (t, v = 1) => hiss(perc, t, 0.045, { gain: 0.14 * v, type: "highpass", f: 6500 }),
    clap: (t, v = 1) => {
      for (const o of [0, 0.011, 0.022]) hiss(perc, t + o, 0.012, { gain: 0.35 * v, f: 1500, q: 0.9 });
      hiss(perc, t + 0.03, 0.16, { gain: 0.4 * v, f: 1300, q: 0.8 });
    },
  };
  function keherwa(t0, t1, v) {
    const bols = ["dha", "ge", "na", "ti", "na", "ka", "dhi", "na"];
    for (let t = t0, i = 0; t < t1; t += 0.3, i++) {
      const b = bols[i % 8];
      const w = v * (i % 2 ? 0.85 : 1);
      if (b === "dha" || b === "dhi") (I.ge(t, w), I.na(t, w * 0.8));
      else if (b === "ge") I.ge(t, w * 0.6);
      else if (b === "na") I.na(t, w);
      else if (b === "ti") I.ti(t, w * 1.2);
      else I.shaker(t, w * 1.5);
    }
  }
  function bhangra(t0, t1, v = 1, claps = true, dense = false) {
    for (let t = t0, i = 0; t < t1 - 0.01; t += 0.15, i++) {
      const s = i % 16;
      if ([0, 3, 8, 11].includes(s)) I.dhol(t, v);
      if ([2, 4, 6, 10, 12, 14].includes(s) || (dense && (s === 7 || s === 15))) I.tilli(t, v * (s % 4 === 0 ? 1 : 0.7));
      if (claps && (s === 4 || s === 12)) I.clap(t, v * 0.8);
      if (s % 2) I.shaker(t, v);
    }
  }

  // ── pitched ──
  function flute(t, m, d, gain = 0.22) {
    const f = mtof(m);
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();
    const vg = ctx.createGain();
    o.frequency.value = f;
    o2.type = "triangle";
    o2.frequency.value = f * 2;
    g2.gain.value = 0.08;
    vib.frequency.value = 5.3;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(d, 0.5));
    vib.connect(vg);
    vg.connect(o.frequency);
    vg.connect(o2.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.07);
    g.gain.setValueAtTime(gain, t + Math.max(0.08, d - 0.1));
    g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g);
    o2.connect(g2).connect(g);
    g.connect(lead);
    for (const n of [o, o2, vib]) (n.start(t), n.stop(t + d + 0.05));
    hiss(lead, t, Math.min(d, 0.25), { gain: 0.05, f, q: 6, a: 0.03 });
  }
  function melody(t0, notes, unit, gain) {
    let t = t0;
    for (const [m, n] of notes) {
      if (m) flute(t, m, n * unit * 0.97, gain);
      t += n * unit;
    }
  }
  const pluck = (t, m, gain) => {
    tone(music, t, mtof(m), 0.45, { type: "triangle", gain });
    tone(music, t, mtof(m) * 2, 0.2, { gain: gain * 0.3 });
  };
  function pad(t, notes, d, gain) {
    for (const m of notes)
      for (const det of [-8, 8]) {
        const o = ctx.createOscillator();
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.value = mtof(m);
        o.detune.value = det;
        f.type = "lowpass";
        f.frequency.value = 1100;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + 0.6);
        g.gain.setValueAtTime(gain, t + Math.max(0.61, d - 0.4));
        g.gain.linearRampToValueAtTime(0, t + d + 0.4);
        o.connect(f).connect(g).connect(music);
        o.start(t);
        o.stop(t + d + 0.45);
      }
  }
  function bass(t, m, gain) {
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.value = mtof(m);
    f.type = "lowpass";
    f.frequency.value = 320;
    env(g.gain, t, 0.005, gain, 0.26);
    o.connect(f).connect(g).connect(drums);
    o.start(t);
    o.stop(t + 0.3);
    tone(drums, t, mtof(m), 0.26, { gain: gain * 0.6 });
  }
  const PROG = [
    [50, 54, 57, 62], // D
    [47, 50, 54, 59], // Bm
    [43, 47, 50, 55], // G
    [45, 49, 52, 57], // A
  ];
  function harmony(t0, t1, { padG = 0, pl = 0, bs = 0, prog = PROG, bar = 2.4 } = {}) {
    for (let t = t0, i = 0; t < t1 - 0.05; t += bar, i++) {
      const ch = prog[i % prog.length];
      if (padG) pad(t, ch, Math.min(bar, t1 - t), padG);
      for (let k = 0; k < 8 && t + k * 0.3 < t1 - 0.05; k++) {
        if (pl) pluck(t + k * 0.3, [ch[0] + 12, ch[2] + 12, ch[3] + 12, ch[1] + 12][k % 4], pl * (k % 2 ? 0.7 : 1));
        if (bs) bass(t + k * 0.3, ch[0] - 12, bs * (k % 2 ? 0.7 : 1));
      }
    }
  }
  function tanpura(t0, t1) {
    for (const [m, det] of [[38, 0], [50, -4], [57, 3], [62, 0]]) {
      const o = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.value = mtof(m);
      o.detune.value = det;
      f.type = "lowpass";
      f.frequency.value = 900;
      f.Q.value = 3;
      l.frequency.value = 0.13 + R() * 0.1;
      lg.gain.value = 350;
      l.connect(lg).connect(f.frequency);
      g.gain.value = 0.06;
      o.connect(f).connect(g).connect(drone);
      for (const n of [o, l]) (n.start(t0), n.stop(t1));
    }
    const seq = [45, 50, 50, 38];
    for (let t = t0, i = 0; t < t1 - 2; t += 0.9, i++) tone(drone, t, mtof(seq[i % 4] + 12), 2.4, { type: "sawtooth", gain: 0.05, a: 0.01 });
  }
  function riser(t0, t1, gain) {
    const s = ctx.createBufferSource();
    const fl = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    fl.type = "bandpass";
    fl.Q.value = 2;
    fl.frequency.setValueAtTime(300, t0);
    fl.frequency.exponentialRampToValueAtTime(7000, t1);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t1 - 0.05);
    g.gain.linearRampToValueAtTime(0, t1);
    s.connect(fl).connect(g).connect(fx);
    s.start(t0);
    s.stop(t1 + 0.05);
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(880, t1);
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(gain * 0.12, t1 - 0.05);
    og.gain.linearRampToValueAtTime(0, t1);
    o.connect(og).connect(fx);
    o.start(t0);
    o.stop(t1 + 0.05);
  }
  // automation helper: a list of [time, value] steps with short ramps
  function automate(param, points) {
    param.setValueAtTime(points[0][1], 0);
    for (const [t, v] of points) param.linearRampToValueAtTime(v, t);
  }

  // ── arrangement (times match scenes.js) ──
  tanpura(0, dur);
  automate(drone.gain, [[0, 0], [1, 0.35], [7.15, 0.35], [7.25, 0.06], [8, 0.25], [18.4, 0.25], [18.6, 0], [18.95, 0], [19.3, 0.3], [28, 0.2], [73, 0.22], [103, 0.4], [113, 0.45]]);

  // 1. chai tapri
  keherwa(0.3, 7.15, 0.6);
  // 2. survey: heartbeat + clock, riser into the ink drop
  for (let t = 7.8; t < 18.2; t += 0.6) (tone(drums, t, 58, 0.35, { gain: 0.55 }), tone(drums, t + 0.2, 58, 0.25, { gain: 0.3 }));
  for (let t = 8.1; t < 18.3; t += 0.3) I.ti(t, 0.35);
  riser(15.2, 18.5, 0.3);
  // 3. reveal
  bhangra(18.95, 28, 1, true);
  harmony(18.95, 28, { padG: 0.035, bs: 0.4 });
  melody(19.25, [[81, 2], [83, 1], [81, 1], [78, 2], [76, 1], [74, 3]], 0.3, 0.2);
  melody(22.3, [[78, 1], [81, 1], [83, 2], [86, 2], [83, 1], [81, 1], [78, 4]], 0.3, 0.2);
  melody(25.9, [[81, 2], [78, 1], [76, 1], [74, 6]], 0.3, 0.2);
  // 4-9. app steps: lighter groove, short bansuri hook at each step, ducked under the vote
  bhangra(28, 52.3, 0.55, false);
  bhangra(54.15, 72.9, 0.55, false);
  harmony(28, 72.9, { padG: 0.025, pl: 0.12, bs: 0.25 });
  [31.1, 41.1, 50.1, 59.1, 67.1].forEach((t, i) => melody(t, i % 2 ? [[81, 1], [78, 1], [76, 2], [74, 2]] : [[74, 1], [78, 1], [81, 2], [83, 2]], 0.3, 0.16));
  automate(music.gain, [[0, 0.5], [52.2, 0.5], [52.45, 0.12], [54.0, 0.12], [54.3, 0.5]]);
  riser(71.8, 73, 0.25);
  // 10. bharosa kyun karein: full bhangra
  bhangra(73, 102.9, 1.05, true, true);
  harmony(73, 102.9, { padG: 0.035, pl: 0.1, bs: 0.45 });
  [76, 85, 94].forEach((t) => melody(t + 0.2, [[86, 1], [83, 1], [81, 2], [78, 2]], 0.3, 0.14));
  // 11. montage: drums out, pads + bansuri, soft tabla back in
  harmony(103, 113, { padG: 0.06, bar: 2.5, prog: [[50, 54, 57, 62], [49, 52, 57, 61], [47, 50, 54, 59], [43, 47, 50, 55]] });
  melody(103.3, [[78, 4], [81, 2], [83, 2], [81, 4], [78, 2], [76, 2], [74, 8], [78, 2], [81, 2], [86, 6], [83, 2], [81, 4], [78, 6]], 0.2, 0.22);
  keherwa(107.7, 112.6, 0.35);
  riser(111.7, 113.4, 0.22);
  // 12. end card
  pad(113.45, [50, 54, 57, 62, 66], 5.5, 0.06);
  flute(114, 86, 4.2, 0.2);

  // ── sound effects from scenes.js ──
  const SFX = {
    whoosh: (t, v) => hiss(fx, t - 0.12, 0.3, { gain: 0.5 * v, f: 400, f2: 3500, q: 1.2, a: 0.15 }),
    click: (t, v) => (tone(fx, t, 1800, 0.03, { gain: 0.22 * v, type: "square" }), hiss(fx, t, 0.02, { gain: 0.2 * v, type: "highpass", f: 3000 })),
    key: (t, v) => hiss(fx, t, 0.025, { gain: 0.25 * v, f: 3000, q: 2 }),
    pop: (t, v) => tone(fx, t, 380, 0.16, { gain: 0.4 * v, f2: 900, glide: 0.08 }),
    scratch: (t, v) => (tone(fx, t, 900, 0.32, { type: "sawtooth", gain: 0.22 * v, f2: 120, glide: 0.3 }), hiss(fx, t, 0.3, { gain: 0.35 * v, f: 2500, f2: 400, q: 2 })),
    drop: (t, v) => tone(fx, t, 1600, 0.55, { gain: 0.12 * v, f2: 300, glide: 0.55 }),
    splash: (t, v) => (hiss(fx, t, 0.5, { gain: 0.7 * v, type: "lowpass", f: 3000, f2: 300 }), tone(fx, t, 160, 0.4, { gain: 0.6 * v, f2: 50, glide: 0.3 })),
    boom: (t, v) => (tone(drums, t, 70, 1.6, { gain: v, f2: 32, glide: 1.2 }), hiss(fx, t, 1.4, { gain: 0.3 * v, type: "highpass", f: 2500 })),
    hit: (t, v) => (tone(drums, t, 100, 0.5, { gain: 0.8 * v, f2: 40, glide: 0.3 }), hiss(fx, t, 0.5, { gain: 0.3 * v, type: "highpass", f: 3000 })),
    tick: (t, v) => tone(fx, t, 2200, 0.05, { gain: 0.2 * v }),
    evm: (t, v) => {
      // the long beep of an Indian voting machine after the button press
      const o = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = "square";
      o.frequency.value = 1250;
      f.type = "lowpass";
      f.frequency.value = 2600;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16 * v, t + 0.01);
      g.gain.setValueAtTime(0.16 * v, t + 1.1);
      g.gain.linearRampToValueAtTime(0, t + 1.15);
      o.connect(f).connect(g).connect(fx);
      o.start(t);
      o.stop(t + 1.2);
    },
    stamp: (t, v) => (tone(drums, t, 140, 0.3, { gain: 0.9 * v, f2: 45, glide: 0.12 }), hiss(fx, t, 0.12, { gain: 0.5 * v, type: "lowpass", f: 1500 })),
    ding: (t, v) => (tone(fx, t, 1318.5, 1.2, { gain: 0.22 * v }), tone(fx, t, 1975.5, 0.9, { gain: 0.12 * v }), tone(fx, t + 0.09, 2637, 0.8, { gain: 0.08 * v })),
    sparkle: (t, v) => {
      for (let i = 0; i < 9; i++) tone(fx, t + i * 0.055, 2000 + R() * 2500, 0.12, { gain: 0.06 * v });
    },
    send: (t, v) => tone(fx, t, 500, 0.18, { gain: 0.3 * v, f2: 1400, glide: 0.12 }),
    notif: (t, v) => (tone(fx, t, 1046.5, 0.12, { gain: 0.2 * v }), tone(fx, t + 0.09, 1568, 0.2, { gain: 0.18 * v })),
    lock: (t, v) => (hiss(fx, t, 0.03, { gain: 0.5 * v, f: 2200, q: 3 }), tone(fx, t, 900, 0.06, { gain: 0.22 * v, type: "square" })),
    deny: (t, v) => (tone(fx, t, 220, 0.18, { gain: 0.25 * v, type: "square" }), tone(fx, t + 0.14, 180, 0.22, { gain: 0.25 * v, type: "square" })),
    scan: (t, v) => tone(fx, t, 600, 0.7, { gain: 0.12 * v, f2: 1800, glide: 0.7, type: "triangle" }),
    swipe: (t, v) => hiss(fx, t, 0.16, { gain: 0.3 * v, f: 1200, f2: 4000, q: 1.5, a: 0.04 }),
    shimmer: (t, v) => {
      for (let i = 0; i < 14; i++) tone(fx, t + i * 0.07, mtof(86 + [0, 2, 4, 7, 9][i % 5] + (i > 6 ? 12 : 0)), 0.5, { gain: 0.05 * v });
    },
  };
  for (const [t, name, v] of window.CUES || []) {
    if (!SFX[name]) throw new Error(`unknown sound cue: ${name}`);
    SFX[name](t, v);
  }
  return ctx.startRendering();
}

/* The score as a 16-bit WAV, base64-encoded (render.mjs pulls it out of the page). */
async function renderAudioWav() {
  const b = await renderAudio();
  const n = b.length;
  const ch = b.numberOfChannels;
  const buf = new ArrayBuffer(44 + n * ch * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * ch * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, b.sampleRate, true);
  v.setUint32(28, b.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => b.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++)
    for (let c = 0; c < ch; c++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true);
  return new Promise((res) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result.split(",")[1]);
    fr.readAsDataURL(new Blob([buf]));
  });
}
