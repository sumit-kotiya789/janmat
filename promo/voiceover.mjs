// Voice-over for the promo: Sarvam AI TTS, one clip per line placed at its caption time, music ducked
// under the voice, then muxed into promo/out/janmat-promo.mp4 and janmat-promo-share.mp4 (video copied).
// Needs SARVAM_API_KEY in .env (or the environment). Run after render.mjs: `node promo/voiceover.mjs`.
// Clips are cached in promo/out/vo/ by text + voice, so a re-run only pays for changed lines.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "promo/out");
const VO = path.join(OUT, "vo");
const MODEL = "bulbul:v4-flash";
const SPEAKER = process.env.VO_SPEAKER || "ishita_hi_ads";
const PACE = Number(process.env.VO_PACE || 1.05);
const MAX_TEMPO = 1.25;

// [start in seconds (the caption's), text]. Hindi in Devanagari, English words as they are (Sarvam reads
// romanised Hindi badly). A line too long for the gap before the next one is sped up, at most MAX_TEMPO.
const LINES = [
  [8.3, "हर कोई अंदाज़ा लगाता है।"],
  [10.2, "बड़े surveys पूरे राज्य की बात करते हैं।"],
  [13.1, "पर आपकी अपनी सीट?"],
  [15.0, "उसका mood कोई नहीं पूछता।"],
  [19.25, "अब हम पूछेंगे। पेश है, जनमत।"],
  [22.2, "देश की हर विधानसभा सीट के लिए public opinion poll।"],
  [26.1, "पूरी चार हज़ार एक सौ तेईस।"],
  [28.3, "कैसे? बस चार step।"],
  [31.4, "पहला: अपनी सीट ढूँढो। राज्य चुनो, या सीधा नाम लिखो।"],
  [36.3, "Map पे अपनी सीट की सीमा भी देख लो।"],
  [41.2, "दूसरा: candidates को जानो।"],
  [44.2, "कौन खड़ा है, सब एक जगह।"],
  [50.3, "तीसरा: एक tap, और vote हो गया।"],
  [54.4, "इस बार स्याही उँगली पे नहीं, screen पे लगेगी!"],
  [59.3, "और चौथा: देखो, आपकी सीट क्या सोच रही है।"],
  [67.1, "फिर link भेजो: family group, दोस्त, मोहल्ला।"],
  [70.6, "जितनी ज़्यादा राय, उतनी साफ़ तस्वीर।"],
  [73.4, "अब सवाल: भरोसा क्यों करें?"],
  [76.3, "ना app, ना signup, ना कोई fees।"],
  [80.8, "नाम, नंबर, कुछ नहीं माँगा जाता। Vote गुमनाम रहता है।"],
  [85.3, "फ़र्ज़ी vote रोकने के लिए तीन ताले: browser, device और network।"],
  [89.8, "एक बार पड़ा vote, बदला नहीं जा सकता।"],
  [94.3, "हर सीट पे एक ही poll। कोई confusion नहीं।"],
  [98.8, "और चुनाव के silence period में voting और नतीजे बंद, क़ानून के हिसाब से।"],
  [103.4, "किसान हो या student, दुकानदार हो या दादी-माँ।"],
  [107.6, "चुनाव आपका है, तो राय भी आपकी।"],
  [113.95, "जनमत। आपकी सीट, आपकी राय।"],
];
const END = 119.6;

const key =
  process.env.SARVAM_API_KEY ||
  readFileSync(path.join(ROOT, ".env"), "utf8").match(/^SARVAM_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
if (!key) throw new Error("SARVAM_API_KEY missing: add a line SARVAM_API_KEY=... to .env");

const ff = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
const duration = (f) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]));
const lufs = (f) => {
  const err = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", f, "-af", "ebur128", "-f", "null", "-"], {
    encoding: "utf8",
  }).stderr;
  return Number(err.match(/Integrated loudness:\s*I:\s*(-?[\d.]+)/)[1]);
};

async function tts(text, file) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      language_code: "hi-IN",
      model: MODEL,
      speaker: SPEAKER,
      pace: PACE,
      speech_sample_rate: 48000,
      output_audio_codec: "wav",
      enable_preprocessing: true,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Sarvam ${res.status}: ${body.error?.message ?? JSON.stringify(body)}`);
  if (body.audios?.length !== 1) throw new Error(`Sarvam: expected 1 audio, got ${body.audios?.length}`);
  writeFileSync(file, Buffer.from(body.audios[0], "base64"));
}

// 1. Clips: fetch (cached), trim silence, fit into the gap before the next line.
mkdirSync(VO, { recursive: true });
const clips = [];
for (const [i, [start, text]] of LINES.entries()) {
  const id = createHash("sha1").update([MODEL, SPEAKER, PACE, text].join("|")).digest("hex").slice(0, 12);
  const raw = path.join(VO, `${id}.wav`);
  const trimmed = path.join(VO, `${id}.trim.wav`);
  if (!existsSync(raw)) await tts(text, raw);
  const trimSilence = "silenceremove=start_periods=1:start_threshold=-45dB";
  if (!existsSync(trimmed))
    ff("-i", raw, "-af", `${trimSilence},areverse,${trimSilence},areverse`, "-ar", "48000", "-ac", "1", trimmed);
  const room = (LINES[i + 1]?.[0] ?? END) - start - 0.12;
  const d = duration(trimmed);
  const tempo = Math.max(1, d / room);
  const flag = tempo > MAX_TEMPO ? `  OVERLAPS NEXT LINE by ${(d / MAX_TEMPO - room).toFixed(2)} s` : "";
  console.log(`${start.toFixed(2).padStart(6)}s  ${d.toFixed(2)}s / ${room.toFixed(2)}s  x${tempo.toFixed(2)}${flag}`);
  clips.push({ file: trimmed, start, tempo: Math.min(tempo, MAX_TEMPO) });
}

// 2. Voice track: clips at their times, normalised to -16 LUFS.
const voRaw = path.join(OUT, "vo-raw.wav");
ff(
  ...clips.flatMap((c) => ["-i", c.file]),
  "-filter_complex",
  clips
    .map((c, i) => `[${i}:a]${c.tempo > 1 ? `atempo=${c.tempo.toFixed(4)},` : ""}adelay=${Math.round(c.start * 1000)}[v${i}]`)
    .join(";") +
    `;${clips.map((_, i) => `[v${i}]`).join("")}amix=inputs=${clips.length}:normalize=0,apad=whole_dur=120,atrim=0:120`,
  "-ac", "1", "-ar", "48000", "-c:a", "pcm_f32le", voRaw,
);
const voGain = -16 - lufs(voRaw);

// 3. Mix: music (render.mjs's audio.wav) ducked under the voice, then -14 LUFS with a -2 dB peak ceiling.
const mix = path.join(OUT, "mix-vo.wav");
const final = path.join(OUT, "audio-vo.wav");
ff(
  "-i", path.join(OUT, "audio.wav"), "-i", voRaw,
  "-filter_complex",
  `[1:a]volume=${voGain.toFixed(2)}dB,aformat=channel_layouts=stereo,asplit=2[sc][vo];` +
    `[0:a][sc]sidechaincompress=threshold=0.03:ratio=4:attack=15:release=400[duck];` +
    `[duck][vo]amix=inputs=2:normalize=0`,
  "-ar", "48000", "-c:a", "pcm_f32le", mix, // float: the sum may pass 0 dBFS before the limiter
);
ff("-i", mix, "-af", `volume=${(-14.5 - lufs(mix)).toFixed(2)}dB,alimiter=limit=0.79:attack=3:release=60:level=false`, final);
console.log(`voice ${voGain.toFixed(1)} dB, final ${lufs(final)} LUFS`);

// 4. Mux into both videos, video stream copied.
for (const [name, kbps] of [["janmat-promo.mp4", 192], ["janmat-promo-share.mp4", 160]]) {
  const video = path.join(OUT, name);
  if (!existsSync(video)) continue;
  const tmp = `${video}.tmp.mp4`;
  ff("-i", video, "-i", final, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", `${kbps}k`, "-movflags", "+faststart", tmp);
  renameSync(tmp, video);
  console.log(`wrote ${video}`);
}
