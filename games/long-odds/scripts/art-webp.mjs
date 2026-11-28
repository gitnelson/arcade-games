// One-off: shrinks the full-size paintings in art/raw (not in the repo) to the WebP files in art/webp
// (in the repo). Needs ffmpeg. Run only when a painting changes: node games/long-odds/scripts/art-webp.mjs
import { execFileSync } from "node:child_process";
import { readdirSync, mkdirSync, statSync } from "node:fs";
import { resolve, dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), ".."), raw = join(dir, "art/raw"), out = join(dir, "art/webp");
mkdirSync(out, { recursive: true });
let total = 0;
for (const f of readdirSync(raw).filter((n) => /\.(jpe?g|png)$/i.test(n)).sort()) {
  const name = basename(f).replace(/\.\w+$/, ""), dst = join(out, name + ".webp");
  const [w, q] = name === "board" ? [1920, 74] : name.startsWith("risk-") ? [640, 80] : [640, 82];
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(raw, f), "-vf", `scale=${w}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", String(q), "-compression_level", "6", dst]);
  total += statSync(dst).size;
  console.log(name.padEnd(22) + (statSync(dst).size / 1024).toFixed(0).padStart(5) + " KB");
}
console.log("total".padEnd(22) + (total / 1024).toFixed(0).padStart(5) + " KB");
