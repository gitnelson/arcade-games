// Checks the card bank, the odds tables and the dealer. Run: node scripts/validate.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { LORules: R } = require("../src/rules.js");
const { LO_CARDS } = require("../src/cards.js");

let fails = 0;
const check = (ok, label, got) => { console.log((ok ? "PASS  " : "FAIL  ") + label + (got !== undefined ? " (got " + got + ")" : "")); if (!ok) fails++; };
function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- bank ----
const arts = {}; LO_CARDS.forEach((c) => { arts[c.art] = (arts[c.art] || 0) + 1; });
check(Object.keys(arts).length === 12, "12 risk paintings are used", Object.keys(arts).length);
check(Object.values(arts).every((n) => n === 3), "every painting has 3 titles", JSON.stringify(Object.values(arts)));
check(new Set(LO_CARDS.map((c) => c.title)).size === LO_CARDS.length, "no title is repeated");
const long = LO_CARDS.filter((c) => c.title.length > 36).map((c) => c.title);
check(!long.length, "titles are 36 characters or fewer", long.join(" | ") || "ok");
const bad = LO_CARDS.filter((c) => /[^\x20-\x7E]|!|  /.test(c.title)).map((c) => c.title);
check(!bad.length, "titles are plain ASCII with no exclamation marks", bad.join(" | ") || "ok");

// ---- odds tables: both sides of the margin exist at every strike value, with look-alikes on each ----
for (let s = 1; s <= R.MAX_LEVEL; s++) {
  const t = R.table(s), worstSkip = Math.max(...t.skip.map((c) => c.ev)), weakShield = Math.min(...t.shield.map((c) => c.ev));
  check(t.skip.length >= 8 && t.shield.length >= 8, `strike ${s}: at least 8 odds on each side`, t.skip.length + " skip, " + t.shield.length + " shield");
  check(worstSkip <= s * 0.6 + 1e-9 && weakShield >= s * 1.5 - 1e-9, `strike ${s}: no card is dealt between 0.6x and 1.5x the strike value`, worstSkip.toFixed(1) + " and " + weakShield.toFixed(1));
}

// ---- dealer: every dealt turn has exactly one right answer with room to spare ----
let turns = 0, tight = 0, dupArt = 0, overTok = 0, shieldTurns = 0, cardsShield = 0, cards = 0;
for (let seed = 1; seed <= 400; seed++) {
  const G = R.newGame(LO_CARDS, rng(seed)); G.lvl = 1 + (seed % R.MAX_LEVEL);
  R.advance(G);
  let guard = 0;
  while (G.state !== "over" && guard++ < 60) {
    if (G.state === "turn") {
      const T = G.turn;
      if (!T.guided) {
        turns++;
        const evs = T.cards.map((c) => c.n * c.imp / 10).sort((a, b) => b - a), worth = evs.filter((e) => e > T.strike);
        if (evs.some((e) => e > T.strike * 0.6 + 1e-9 && e < T.strike * 1.5 - 1e-9)) tight++;
        if (worth.length > T.tokens) { overTok++; if (evs[T.tokens - 1] - evs[T.tokens] < R.GAP - 1e-9) tight++; }
        if (new Set(T.cards.map((c) => c.art)).size !== T.cards.length) dupArt++;
        if (worth.length) shieldTurns++;
        cards += T.cards.length; cardsShield += Math.min(worth.length, T.tokens);
      }
      R.grade(T, 99, 99).forEach((w, i) => w && R.toggle(G, i)); R.resolve(G, false);
    } else R.choose(G, "sure");
    G.life = 30; G.lvl = 1 + ((seed + guard) % R.MAX_LEVEL); G.events.length = 0; R.advance(G);
  }
}
check(turns > 2000, "dealer sample is large", turns + " turns");
check(tight === 0, "no dealt turn has an arguable call", tight);
check(dupArt === 0, "no painting appears twice in one turn", dupArt);
check(overTok > turns * 0.03 && overTok < turns * 0.25, "sometimes more cards deserve a shield than there are tokens", (overTok / turns * 100).toFixed(0) + "% of turns");
const share = cardsShield / cards;
check(share > 0.3 && share < 0.6, "shield is the right call on roughly 30 to 60% of cards", (share * 100).toFixed(0) + "%");
check(shieldTurns < turns * 0.92, "some turns have nothing worth shielding", ((1 - shieldTurns / turns) * 100).toFixed(0) + "% of turns");

// ---- gamble picks ----
const want = R.PICKS.map((p) => (p.n * p.big / 10 > p.sure ? "chance" : "sure"));
check(R.PICKS.every((p) => Math.abs(p.n * p.big / 10 - p.sure) >= 1), "every pick has a margin of at least 1 between the two sides");
check(want.filter((w) => w === "sure").length === want.filter((w) => w === "chance").length, "sure and chancy are right equally often", want.join(","));
check(["heal", "hit"].every((k) => { const w = R.PICKS.filter((p) => p.kind === k).map((p) => (p.n * p.big / 10 > p.sure ? 1 : 0)); return w.includes(0) && w.includes(1); }), "each pick kind has both answers");

// ---- modes ----
for (const [name, m] of Object.entries(R.MODES)) check(m.plan.every((t) => t.guided || (t.k <= 4 && t.t <= t.k && R.FUSE[t.k] > 0)) && m.picks.every((i) => i < m.plan.length), `mode "${name}" is well formed`);
check(R.RANKS.length === R.RANK_CAP.length, "ranks and rank caps line up");

console.log(fails ? `\n${fails} check(s) failed` : "\nAll checks passed");
process.exit(fails ? 1 : 0);
