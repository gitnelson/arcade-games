// Plays bots against the real rules and card bank. Run: node scripts/simulate.mjs [runs]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { FRRules: R } = require("../src/rules.js");
const { FR_PATTERNS } = require("../src/cards.js");
const RUNS = +process.argv[2] || 500, DT = 1 / 60;

function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- shooting policies: return a lane to fire at, or -1 ----
const shooters = {
  // Looks at the arena, fires at the lane holding the closest enemy, about four times a second.
  aimer: (G, m, rnd) => {
    if (G.state === "finale") {                      // sees the weak point move, reacts, then keeps firing at it
      if (m.weak !== G.boss.weak) { m.weak = G.boss.weak; m.cool = 0.25 + rnd() * 0.1; }
      if ((m.cool -= DT) > 0) return -1; m.cool = 0.2 + rnd() * 0.05; return G.boss.weak;
    }
    if ((m.cool -= DT) > 0 || !G.en.length) return -1; m.cool = 0.22 + rnd() * 0.08; return G.en.reduce((a, b) => (a.r < b.r ? a : b)).d; },
  // Hammers random arrows as fast as fingers go.
  masher: (G, m, rnd) => { if ((m.cool -= DT) > 0) return -1; m.cool = 0.08; return Math.floor(rnd() * 4); }
};

// ---- card policies: return true to flag ----
// The surface bot reads only cues that do not need the rule: digits, repeated text, shared words.
function surface(card, pat) {
  const v = (i) => card.rows[i][1];
  if (pat.id === "limit") return Math.floor(+v(2).replace(/[$,]/g, "")) % 100 >= 90;                         // "ends in ninety-something"
  if (pat.id === "duplicate") return card.ctx.includes(v(2));                                                // same amount as before
  if (pat.id === "period") return !card.ctx.includes(v(1).split(" ")[0]);                                    // month name not in the period line
  if (pat.id === "self") return v(0).split(",")[0] === v(1).split(",")[0];                                   // same job title
  return true;
}
const readers = {
  flag: () => true, clear: () => false, coin: (c, p, rnd) => rnd() < 0.5, surface: (c, p) => surface(c, p),
  r100: (c) => c.a, r90: (c, p, rnd) => (rnd() < 0.9 ? c.a : !c.a), r75: (c, p, rnd) => (rnd() < 0.75 ? c.a : !c.a)
};

function run(shoot, read, seed) {
  const rnd = rng(seed), G = R.newGame(FR_PATTERNS, rng(seed * 7 + 1)), m = { cool: 0 };
  let guard = 0;
  while (G.state !== "end" && guard++ < 60 * 600) {
    if (G.state === "wave" || G.state === "finale") { const d = shooters[shoot](G, m, rnd); if (d >= 0) R.fire(G, d); }
    else if (G.state === "boss" && G.lockT <= 0 && G.whyT <= 0) R.answer(G, readers[read](G.card, G.pattern, rnd));
    R.step(G, DT); G.events.length = 0;
  }
  return G;
}

const BOTS = [
  ["mash + coin flip", "masher", "coin"], ["mash + reads 90%", "masher", "r90"],
  ["aims + always flag", "aimer", "flag"], ["aims + always clear", "aimer", "clear"],
  ["aims + coin flip", "aimer", "coin"], ["aims + surface cues", "aimer", "surface"],
  ["aims + reads 75%", "aimer", "r75"], ["aims + reads 90%", "aimer", "r90"], ["aims + reads 100%", "aimer", "r100"]
];
const res = {}, games = {};
console.log(`${RUNS} runs each\n`);
console.log("bot                     mean   p10   p50   p90  cards  kills  breach  endLvl  bossDown");
for (const [name, s, r] of BOTS) {
  const g = []; for (let i = 0; i < RUNS; i++) g.push(run(s, r, i + 1));
  const sc = g.map((x) => x.score).sort((a, b) => a - b), q = (p) => sc[Math.floor(p * (RUNS - 1))], avg = (f) => g.reduce((n, x) => n + f(x), 0) / RUNS;
  res[name] = g.map((x) => x.score); games[name] = g;
  console.log(name.padEnd(22), String(Math.round(avg((x) => x.score))).padStart(5), String(q(0.1)).padStart(5), String(q(0.5)).padStart(5), String(q(0.9)).padStart(5),
    (avg((x) => x.right) / 8 * 100).toFixed(0).padStart(5) + "%", avg((x) => x.kills).toFixed(0).padStart(6), avg((x) => x.breaches).toFixed(1).padStart(7), avg((x) => x.lvl).toFixed(1).padStart(7), (avg((x) => (x.bossDown ? 1 : 0)) * 100).toFixed(0).padStart(8) + "%");
}

// Surface bot accuracy on the whole bank (should sit near a coin flip).
let hit = 0, n = 0; const per = [];
for (const p of FR_PATTERNS) { let h = 0; for (const c of p.cards) { n++; if (surface(c, p) === c.a) { hit++; h++; } } per.push(`${p.id} ${Math.round(h / p.cards.length * 100)}%`); }
const surf = hit / n * 100;

const mean = (k) => res[k].reduce((a, b) => a + b, 0) / RUNS;
const beats = (a, b) => res[a].filter((v, i) => v > res[b][i]).length / RUNS * 100;
const target = mean("aims + reads 90%");
const checks = [
  ["mash + coin flip scores below aims + reads 90%", mean("mash + coin flip") < target],
  ["always flag scores below aims + reads 90%", mean("aims + always flag") < target],
  ["always clear scores below aims + reads 90%", mean("aims + always clear") < target],
  ["surface bot scores below aims + reads 90%", mean("aims + surface cues") < target],
  [`surface bot accuracy on the bank is 45 to 55% (got ${surf.toFixed(0)}%: ${per.join(", ")})`, surf >= 45 && surf <= 55],
  [`a coin-flip guesser beats a 90% reader in under 5% of runs (got ${beats("aims + coin flip", "aims + reads 90%").toFixed(1)}%)`, beats("aims + coin flip", "aims + reads 90%") < 5],
  [`a masher who reads 90% loses to an aimer who reads 90% (wins ${beats("mash + reads 90%", "aims + reads 90%").toFixed(1)}%)`, mean("mash + reads 90%") < target]
];
const top2 = (k, runsOf) => runsOf.filter((x) => ["Flag Master", "Flag Hunter"].includes(R.rank(x.score, x.right, 8).name)).length / RUNS * 100;
checks.push([`a good shooter who guesses reaches the top two ranks in under 5% of runs (got ${top2("c", games["aims + coin flip"]).toFixed(1)}%)`, top2("c", games["aims + coin flip"]) < 5]);
checks.push([`a 90% reader who aims reaches the top two ranks in most runs (got ${top2("r", games["aims + reads 90%"]).toFixed(0)}%)`, top2("r", games["aims + reads 90%"]) > 60]);
const all = Object.values(games).flat(), byLvl = [1, 2, 3, 4, 5].map((l) => { const g = all.filter((x) => x.lvl === l); return `L${l} ${g.length ? Math.round(g.filter((x) => x.bossDown).length / g.length * 100) : "-"}%`; });
console.log("\nboss beaten, by weapon level at the finale (all bots pooled): " + byLvl.join("  "));
const aimers = Object.entries(games).filter(([k]) => k.startsWith("aims")).flatMap(([, g]) => g), rate = (l) => { const g = aimers.filter((x) => x.lvl === l); return g.length ? g.filter((x) => x.bossDown).length / g.length * 100 : 0; };
checks.push([`an aimer at level 5 beats the boss in most runs (got ${rate(5).toFixed(0)}%)`, rate(5) > 85]);
checks.push([`an aimer at level 2 or below almost never beats the boss (got ${Math.max(rate(1), rate(2)).toFixed(0)}%)`, Math.max(rate(1), rate(2)) < 10]);
console.log(); let bad = 0;
for (const [label, ok] of checks) { console.log((ok ? "PASS  " : "FAIL  ") + label); if (!ok) bad++; }
process.exit(bad ? 1 : 0);
