// Builds the pxl sprites and writes src/gen/art-data.js (sheet PNG as a data URI plus frame boxes).
// Run: node scripts/build-art.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "art/out");
process.stdout.write(execFileSync(process.execPath, ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", join(root, "scripts/tool.mjs"), "pxl", "build", join(root, "art/sprites.px.js"), "--out", out], { encoding: "utf8" }));
const json = JSON.parse(readFileSync(join(out, "flagrush.json"), "utf8")), frames = {};
for (const [k, v] of Object.entries(json.frames)) frames[k] = [v.frame.x, v.frame.y, v.frame.w, v.frame.h];
mkdirSync(join(root, "src/gen"), { recursive: true });
writeFileSync(join(root, "src/gen/art-data.js"), "var FR_ART = " + JSON.stringify({ png: "data:image/png;base64," + readFileSync(join(out, "flagrush.png")).toString("base64"), frames }) + ";\n");
console.log(Object.keys(frames).length + " sprites -> src/gen/art-data.js");
