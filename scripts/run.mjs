// Builds or checks one game, or every game when none is named. Each game describes itself in
// games/<name>/game.json. Run: node scripts/run.mjs <build|check> [game]
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), [task, only] = process.argv.slice(2);
const games = only ? [only] : readdirSync(join(root, "games")).filter((g) => existsSync(join(root, "games", g, "game.json")));
const node = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: "inherit" });

for (const game of games) {
  const cfg = JSON.parse(readFileSync(join(root, "games", game, "game.json"), "utf8"));
  console.log(`\n== ${task} ${game}`);
  if (task === "build") {
    if (cfg.audio) node("scripts/build-audio.mjs", game);
    if (cfg.art) node("scripts/build-art.mjs", game);
    for (const script of cfg.prebuild || []) node(join("games", game, script));
    for (const [tpl, out] of cfg.pages) node("scripts/build.mjs", game, tpl, out);
  } else if (task === "check") {
    for (const script of cfg.checks || []) node(join("games", game, script));
  } else { console.error("Usage: node scripts/run.mjs <build|check> [game]"); process.exit(2); }
}
