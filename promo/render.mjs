// Renders promo/index.html to promo/out/janmat-promo.mp4 (1080x1920, 30 fps, H.264 + AAC).
//
//   node promo/render.mjs                      full video (about 10-15 minutes)
//   node promo/render.mjs --from 50 --to 60    one slice, in seconds, for quick checks
//   node promo/render.mjs --still 5,20,53      PNG frames in promo/out/
//   node promo/render.mjs --serve              live preview: http://127.0.0.1:4321/promo/index.html?play
//                                              (click the page to start; add &t=50 to start at 50 s)
// Needs ffmpeg on PATH and the Playwright Chromium that the e2e tests use.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "promo", "out");
const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? undefined : process.argv[i + 1];
};
const has = (k) => process.argv.includes(`--${k}`);

// Serve only what the page loads, never the rest of the repo (.env and friends).
const ALLOW = ["promo/", "public/geo/", "node_modules/gsap/dist/", "node_modules/d3-array/dist/", "node_modules/d3-geo/dist/", "node_modules/topojson-client/dist/"];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const rel = path.posix.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^\/+/, "");
  if (rel.includes("..") || !ALLOW.some((p) => rel.startsWith(p))) return res.writeHead(404).end();
  fs.readFile(path.join(root, rel), (err, body) =>
    err ? res.writeHead(404).end() : res.writeHead(200, { "content-type": TYPES[path.extname(rel)] ?? "application/octet-stream" }).end(body),
  );
});
server.listen(has("serve") ? 4321 : 0, "127.0.0.1");
await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}/promo/index.html`;

if (has("serve")) {
  console.log(`Preview: ${base}?play  (click to start, add &t=50 to jump)`);
} else {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    page.on("pageerror", (e) => console.error("page error:", e.message));
    await page.goto(`${base}?render`);
    await page.waitForFunction(() => window.ready === true || window.readyError, null, { timeout: 180_000 });
    const failed = await page.evaluate(() => window.readyError);
    if (failed) throw new Error(failed);
    const fps = 30;
    const dur = await page.evaluate(() => window.DURATION);
    const seek = (t) => page.evaluate((x) => window.seek(x), t);

    if (arg("still")) {
      for (const s of arg("still").split(",")) {
        await seek(+s);
        await page.screenshot({ path: path.join(out, `still-${s}.png`) });
      }
      console.log("stills in", out);
    } else {
      const from = +(arg("from") ?? 0);
      const to = Math.min(+(arg("to") ?? dur), dur);
      console.log("rendering audio…");
      const size = await page.evaluate(async () => (window._wav = await renderAudioWav()).length);
      let b64 = "";
      for (let i = 0; i < size; i += 4e6) b64 += await page.evaluate(([a, b]) => window._wav.slice(a, b), [i, i + 4e6]);
      const wav = path.join(out, "audio.wav");
      fs.writeFileSync(wav, Buffer.from(b64, "base64"));

      const file = path.join(out, has("from") || has("to") ? `janmat-promo-${from}-${to}.mp4` : "janmat-promo.mp4");
      const ff = spawn(
        "ffmpeg",
        ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-",
          "-ss", String(from), "-t", String(to - from), "-i", wav,
          "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", file],
        { stdio: ["pipe", "inherit", "inherit"] },
      );
      const n0 = Math.round(from * fps);
      const n1 = Math.round(to * fps);
      const started = Date.now();
      for (let i = n0; i < n1; i++) {
        await seek(i / fps);
        const img = await page.screenshot({ type: "jpeg", quality: 94 });
        if (!ff.stdin.write(img)) await once(ff.stdin, "drain");
        if ((i - n0) % 150 === 0) console.log(`frame ${i - n0}/${n1 - n0}  ${((Date.now() - started) / 1000).toFixed(0)} s`);
      }
      ff.stdin.end();
      const [code] = await once(ff, "close");
      if (code) throw new Error(`ffmpeg exited with ${code}`);
      console.log("wrote", file);
    }
  } finally {
    await browser.close();
    server.close();
  }
}
