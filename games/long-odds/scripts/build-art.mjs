// Writes src/gen/art-data.js: var LO_ART = { name: "data:image/webp;base64,..." } from art/webp.
// Run by the build (see "prebuild" in game.json).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), ".."), src = join(dir, "art/webp"), gen = join(dir, "src/gen");
mkdirSync(gen, { recursive: true });
const data = {};
let total = 0;
for (const f of readdirSync(src).filter((n) => n.endsWith(".webp")).sort()) {
  const buf = readFileSync(join(src, f)); total += buf.length;
  data[basename(f, ".webp")] = "data:image/webp;base64," + buf.toString("base64");
}
writeFileSync(join(gen, "art-data.js"), "var LO_ART = " + JSON.stringify(data) + ";\n");
console.log(`${Object.keys(data).length} paintings, ${(total / 1024).toFixed(0)} KB of WebP -> games/long-odds/src/gen/art-data.js`);
