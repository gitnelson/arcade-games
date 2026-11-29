// Plays five bots through the real run API (newRun, place, stamp, nextPage, summary) on 1000 books each and
// checks the difficulty bars. Run from the repo root: node games/floor-plan/scripts/simulate.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const R = require("../src/rules.js");

const BOOKS = 1000, STAMP_CAP = 400;
function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const permutations = (list) => (list.length <= 1 ? [list.slice()] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((p) => [x, ...p])));
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const choose = (a, rnd) => a[Math.floor(rnd() * a.length)];

// Moves everyone not pinned to the lobby, then seats the target arrangement (desk -> id) with place().
function seat(state, target) {
  state.book.pages[state.pageIndex].roles.forEach((id) => R.place(state, id, -1));
  target.forEach((id, d) => R.place(state, id, d));
  if (state.desks.join() !== target.join()) throw new Error("bot could not seat its arrangement (pins in the way)");
  state.events.length = 0;
}
// Every full arrangement with the pinned figures on their true desks, not yet stamped, passing pred.
function options(ctx, pred) {
  const { pg, state } = ctx;
  const all = permutations(pg.roles).filter((p) => state.pinned.every((id) => p[pg.solution.indexOf(id)] === id) && pred(p));
  const fresh = all.filter((p) => !ctx.visited.has(p.join()));
  return fresh.length ? fresh : all;
}
function randomSeating(ctx) {
  const { pg, state } = ctx, free = [], out = [];
  pg.solution.forEach((id, d) => { if (state.pinned.includes(id)) out[d] = id; else free.push(id); });
  shuffle(free, ctx.rnd);
  for (let d = 0; d < pg.n; d++) if (out[d] === undefined) out[d] = free.pop();
  return out;
}

const DIRECT = ["AT_WINDOW", "AT_DOOR", "END", "NOT_END"];
const BOTS = {
  "random": { pick: randomSeating },
  "direct-only": {
    init: (pg) => ({ n: pg.n, clues: pg.clues.filter((c) => DIRECT.includes(c.type)) }),
    pick: (ctx) => choose(options(ctx, (p) => !R.violations(ctx.mine, p).length), ctx.rnd)
  },
  "one-memo greedy": {
    init: (pg) => R.isolate(pg),
    pick: (ctx) => choose(options(ctx, (p) => p.every((id, d) => ctx.mine[id].includes(d))), ctx.rnd)
  },
  "feedback brute-forcer": {
    pick(ctx) {
      if (!ctx.last) return randomSeating(ctx);
      const { pg, state } = ctx, now = state.desks.slice(), first = pg.clues[ctx.last.broken[0]];
      const movable = [first.a, first.b, first.c].filter((id) => id && !state.pinned.includes(id)), slots = movable.map((id) => now.indexOf(id));
      const tries = permutations(movable).map((m) => { const p = now.slice(); slots.forEach((d, i) => { p[d] = m[i]; }); return p; }).filter((p) => !ctx.visited.has(p.join()));
      if (!tries.length) return choose(options(ctx, () => true), ctx.rnd);
      const fixes = tries.filter((p) => !R.violations(pg, p).includes(ctx.last.broken[0]));
      return choose(fixes.length ? fixes : tries, ctx.rnd);
    }
  },
  "solver": { pick: (ctx) => R.solve(ctx.pg)[0] }
};

function playBook(book, bot, rnd) {
  const state = R.newRun(book), tierClean = [];
  for (;;) {
    const pg = book.pages[state.pageIndex], ctx = { pg, state, rnd, visited: new Set(), last: null, mine: bot.init ? bot.init(pg) : null };
    for (let n = 0; !state.done; n++) {
      if (n > STAMP_CAP) throw new Error("bot is stuck on a page");
      const arr = bot.pick(ctx);
      seat(state, arr);
      ctx.visited.add(arr.join());
      ctx.last = R.stamp(state);
      state.events.length = 0;
    }
    tierClean[pg.tier] = state.stars.at(-1) === 3;
    if (!R.nextPage(state)) break;
  }
  return { tierClean, sum: R.summary(state) };
}

const books = [];
for (let seed = 1; seed <= BOOKS; seed++) books.push(R.makeBook(seed));
const out = {};
for (const [name, bot] of Object.entries(BOTS)) {
  const rnd = rng(12345), r = { clean: [0, 0, 0, 0, 0], stars: 0, rank: { s: 0, a: 0, b: 0, c: 0 } };
  for (const book of books) {
    const res = playBook(book, bot, rnd);
    res.tierClean.forEach((c, t) => { if (c) r.clean[t]++; });
    r.stars += res.sum.stars; r.rank[res.sum.rank.id]++;
  }
  out[name] = r;
}

const p = (x, d = 1) => (100 * x / BOOKS).toFixed(d).padStart(5);
console.log(`${BOOKS} books per bot (seeds 1..${BOOKS}); clean = solved on the first stamp\n`);
console.log("bot".padEnd(24) + "clean% t1    t2    t3    t4  | mean stars /12 | rank %  s     a     b     c");
for (const [name, r] of Object.entries(out)) {
  console.log(name.padEnd(24) + "       " + [1, 2, 3, 4].map((t) => p(r.clean[t])).join("  ") + "   |     " + (r.stars / BOOKS).toFixed(2).padStart(5) +
    "      |        " + ["s", "a", "b", "c"].map((k) => p(r.rank[k])).join("  "));
}

let fails = 0;
const bar = (ok, label, got) => { console.log((ok ? "PASS  " : "FAIL  ") + label + "  (got " + got + ")"); if (!ok) fails++; };
console.log("");
const sv = out["solver"], rd = out["random"];
bar([1, 2, 3, 4].every((t) => sv.clean[t] === BOOKS) && sv.rank.s === BOOKS, "solver: clean rate 100% on every tier and rank s in 100% of books", [1, 2, 3, 4].map((t) => sv.clean[t]).join("/") + ", rank s " + sv.rank.s);
bar(rd.clean[1] / BOOKS < 0.2, "random: clean rate under 20% on tier 1", p(rd.clean[1]) + "%");
for (const t of [2, 3, 4]) bar(rd.clean[t] / BOOKS < 0.06, `random: clean rate under 6% on tier ${t}`, p(rd.clean[t]) + "%");
for (const name of ["direct-only", "one-memo greedy"]) for (const t of [3, 4]) bar(out[name].clean[t] / BOOKS < 0.35, `${name}: clean rate under 35% on tier ${t}`, p(out[name].clean[t]) + "%");
for (const [name, r] of Object.entries(out)) if (name !== "solver") bar((r.rank.s + r.rank.a) / BOOKS <= 0.03, `${name}: rank s or a in at most 3% of books`, p(r.rank.s + r.rank.a, 2) + "%");
console.log(fails ? `\n${fails} bar(s) failed` : "\nAll bars passed");
process.exit(fails ? 1 : 0);
