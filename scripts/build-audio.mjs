// Builds a game's chirp sources to WAV, encodes each to mono MP3, and writes src/gen/audio-data.js
// (var <NAME> = { sound: "<base64 mp3>" }). Reads the file list and variable name from game.json.
// Run: node scripts/build-audio.mjs <game>
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { resolve, dirname, basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const game = process.argv[2], dir = join(root, "games", game), cfg = JSON.parse(readFileSync(join(dir, "game.json"), "utf8")).audio;
const out = join(dir, "audio/out"), mp3 = join(out, "mp3"), gen = join(dir, "src/gen");
mkdirSync(mp3, { recursive: true }); mkdirSync(gen, { recursive: true });

const tool = ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", join(root, "scripts/tool.mjs"), "chirp", "build"];
for (const f of cfg.files) {
  const log = execFileSync(process.execPath, [...tool, join(dir, "audio", f), "--out", out, "--no-preview"], { encoding: "utf8" });
  process.stdout.write(log);
  if (/CLIPPED/.test(log)) { console.error("A sound clipped. Lower its vol."); process.exit(1); }
}

const data = {};
let total = 0;
for (const [sub, kbps] of [["sfx", "96k"], ["music", "80k"]]) {
  for (const f of readdirSync(join(out, sub)).filter((n) => n.endsWith(".wav")).sort()) {
    const name = basename(f, ".wav"), dst = join(mp3, name + ".mp3");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(out, sub, f), "-ac", "1", "-codec:a", "libmp3lame", "-b:a", kbps, dst]);
    data[name] = readFileSync(dst).toString("base64");
    total += statSync(dst).size;
  }
}
writeFileSync(join(gen, "audio-data.js"), "var " + cfg.var + " = " + JSON.stringify(data) + ";\n");
console.log(`${Object.keys(data).length} sounds, ${(total / 1024).toFixed(0)} KB of MP3 -> games/${game}/src/gen/audio-data.js`);
