// Builds a game's pxl sprites and writes src/gen/art-data.js (sheet PNG as a data URI plus frame
// boxes). Reads the source file, sheet name and variable name from game.json.
// Run: node scripts/build-art.mjs <game>
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const game = process.argv[2], dir = join(root, "games", game), cfg = JSON.parse(readFileSync(join(dir, "game.json"), "utf8")).art;
const out = join(dir, "art/out");
process.stdout.write(execFileSync(process.execPath, ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", join(root, "scripts/tool.mjs"), "pxl", "build", join(dir, "art", cfg.file), "--out", out], { encoding: "utf8" }));
const json = JSON.parse(readFileSync(join(out, cfg.sheet + ".json"), "utf8")), frames = {};
for (const [k, v] of Object.entries(json.frames)) frames[k] = [v.frame.x, v.frame.y, v.frame.w, v.frame.h];
mkdirSync(join(dir, "src/gen"), { recursive: true });
writeFileSync(join(dir, "src/gen/art-data.js"), "var " + cfg.var + " = " + JSON.stringify({ png: "data:image/png;base64," + readFileSync(join(out, cfg.sheet + ".png")).toString("base64"), frames }) + ";\n");
console.log(`${Object.keys(frames).length} sprites -> games/${game}/src/gen/art-data.js`);
