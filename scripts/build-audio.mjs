// Builds the chirp sources to WAV, encodes each to mono MP3, and writes src/gen/audio-data.js
// (var FR_AUDIO = { name: "<base64 mp3>" }). Run: node scripts/build-audio.mjs
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { resolve, dirname, basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "audio/out"), mp3 = join(out, "mp3"), gen = join(root, "src/gen");
mkdirSync(mp3, { recursive: true }); mkdirSync(gen, { recursive: true });

const tool = ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", join(root, "scripts/tool.mjs"), "chirp", "build"];
for (const f of ["kit.cx.js", "music.cx.js"]) {
  const log = execFileSync(process.execPath, [...tool, join(root, "audio", f), "--out", out, "--no-preview"], { encoding: "utf8" });
  process.stdout.write(log);
  if (/CLIPPED/.test(log)) { console.error("A sound clipped. Lower its vol."); process.exit(1); }
}

const data = {};
let total = 0;
for (const [dir, kbps] of [["sfx", "96k"], ["music", "80k"]]) {
  for (const f of readdirSync(join(out, dir)).filter((n) => n.endsWith(".wav")).sort()) {
    const name = basename(f, ".wav"), dst = join(mp3, name + ".mp3");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(out, dir, f), "-ac", "1", "-codec:a", "libmp3lame", "-b:a", kbps, dst]);
    data[name] = readFileSync(dst).toString("base64");
    total += statSync(dst).size;
  }
}
writeFileSync(join(gen, "audio-data.js"), "var FR_AUDIO = " + JSON.stringify(data) + ";\n");
console.log(`${Object.keys(data).length} sounds, ${(total / 1024).toFixed(0)} KB of MP3 -> src/gen/audio-data.js`);
