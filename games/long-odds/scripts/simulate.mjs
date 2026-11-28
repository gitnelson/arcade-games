// Plays bots against the real rules and card bank. Run: node scripts/simulate.mjs [runs]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { LORules: R } = require("../src/rules.js");
const { LO_CARDS } = require("../src/cards.js");
const RUNS = +process.argv[2] || 500;

function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- turn policies: return the card indexes to shield (the rules cap it at the tokens) ----
const ev = (c) => c.n * c.imp / 10;
const top = (T, key, n) => T.cards.map((c, i) => ({ i, v: key(c) })).sort((a, b) => b.v - a.v).slice(0, n).map((o) => o.i);
// Follows the graded call. Where either answer is accepted (a hit would end the duel) it shields a card that is 4 in 10 or likelier.
// mult shifts its threshold: below 1 is more cautious, above 1 bolder.
const byEV = (mult) => (T, G) => {
  const want = R.grade(T, G.life, G.mlife), out = [];
  T.cards.forEach((c, i) => { if ((want[i] === null && c.n >= 4) || (want[i] !== false && want[i] !== null && ev(c) > T.strike * mult) || (want[i] === false && !(T.finale && T.strike >= G.mlife) && ev(c) > T.strike * mult)) out.push(i); });
  return out.sort((a, b) => ev(T.cards[b]) - ev(T.cards[a])).slice(0, T.tokens);
};
const noisy = (acc) => (T, G, rnd) => { const want = byEV(1)(T, G); return T.cards.map((_, i) => i).filter((i) => (rnd() < acc ? want.includes(i) : !want.includes(i))).slice(0, T.tokens); };
const turnBots = {
  "biggest impact first": (T) => top(T, (c) => c.imp, T.tokens),
  "most pips first": (T) => top(T, (c) => c.n, T.tokens),
  "impact 7 or more": (T) => T.cards.map((c, i) => i).filter((i) => T.cards[i].imp >= 7).slice(0, T.tokens),
  "5 pips or more": (T) => T.cards.map((c, i) => i).filter((i) => T.cards[i].n >= 5).slice(0, T.tokens),
  "shield everything": (T) => T.cards.map((_, i) => i).slice(0, T.tokens),
  "strike everything": () => [],
  "random": (T, G, rnd) => T.cards.map((_, i) => i).filter(() => rnd() < 0.5).slice(0, T.tokens),
  "expected value 100%": byEV(1),
  "expected value 90%": noisy(0.9),
  "expected value 75%": noisy(0.75),
  "cautious (shields at 0.7x)": byEV(0.7),
  "bold (shields at 1.4x)": byEV(1.4)
};
const pickBot = (name) => (p, G, rnd) => {
  const best = p.n * p.big / 10 > p.sure ? "chance" : "sure";
  if (name.startsWith("expected value")) { const acc = name.includes("90") ? 0.9 : name.includes("75") ? 0.75 : 1; return rnd() < acc ? best : best === "sure" ? "chance" : "sure"; }
  if (name.startsWith("cautious") || name.startsWith("bold")) return best;
  if (name === "shield everything") return "sure";
  if (name === "strike everything" || name === "biggest impact first") return "chance";
  return rnd() < 0.5 ? "sure" : "chance";
};

function run(name, seed, mode, luckBias) {
  const rnd = rng(seed), gr = rng(seed * 7 + 1);
  const fr = rng(seed * 13 + 5), G = R.newGame(LO_CARDS, gr, mode, luckBias ? () => Math.pow(fr(), luckBias) : fr);
  let guard = 0, turns = 0;
  R.advance(G);
  while (G.state !== "over" && guard++ < 400) {
    if (G.state === "turn") { turns++; turnBots[name](G.turn, G, rnd).forEach((i) => R.toggle(G, i)); R.resolve(G, false); }
    else if (G.state === "pick") R.choose(G, pickBot(name)(G.pick, G, rnd));
    G.events.length = 0; R.advance(G);
  }
  const rank = R.rank(G.score, G.right, G.graded);
  return { win: G.win, score: G.score, share: G.graded ? G.right / G.graded : 0, cards: G.cardsGraded ? G.cardsRight / G.cardsGraded : 0, rank: R.rankIndex(G.score) > R.capIndex(G.right, G.graded) ? R.rankIndex(G.score) : R.capIndex(G.right, G.graded), rankName: rank.name, life: G.life, mlife: G.mlife, lvl: G.lvl, turns, stuck: guard >= 400 };
}
function stats(name, mode, luckBias) {
  const rs = []; for (let s = 1; s <= RUNS; s++) rs.push(run(name, s, mode, luckBias));
  const avg = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  const med = (f) => rs.map(f).sort((a, b) => a - b)[rs.length >> 1];
  return { name, win: avg((r) => (r.win ? 1 : 0)), share: avg((r) => r.share), cards: avg((r) => r.cards), score: med((r) => r.score), top2: avg((r) => (r.rank <= 1 ? 1 : 0)), bottom2: avg((r) => (r.rank >= 3 ? 1 : 0)), rank: med((r) => r.rank), lvl: avg((r) => r.lvl), mlife: avg((r) => r.mlife), life: avg((r) => r.life), turns: avg((r) => r.turns), stuck: rs.some((r) => r.stuck) };
}

const pct = (x) => (x * 100).toFixed(0).padStart(3) + "%";
const S = {}; for (const name of Object.keys(turnBots)) S[name] = stats(name);
console.log(`Long Odds simulation, ${RUNS} runs per bot, mode "${R.DEFAULT_MODE}"\n`);
console.log("bot".padEnd(28) + " win  clean cards  score  top2 bot2  lvl  life mlife");
for (const s of Object.values(S)) console.log(s.name.padEnd(28) + pct(s.win) + "  " + pct(s.share) + " " + pct(s.cards) + String(s.score).padStart(7) + " " + pct(s.top2) + " " + pct(s.bottom2) + s.lvl.toFixed(1).padStart(5) + s.life.toFixed(0).padStart(6) + s.mlife.toFixed(0).padStart(6));

let fails = 0;
const check = (ok, label, got) => { console.log((ok ? "PASS  " : "FAIL  ") + label + " (got " + got + ")"); if (!ok) fails++; };
console.log("");
const e100 = S["expected value 100%"], e90 = S["expected value 90%"], e75 = S["expected value 75%"];
for (const n of ["biggest impact first", "most pips first", "impact 7 or more", "5 pips or more"]) {
  check(S[n].share <= 0.5, `"${n}" calls under half its turns clean`, pct(S[n].share));
  check(S[n].cards >= 0.35 && S[n].cards <= 0.7, `"${n}" is right on 35 to 70% of cards`, pct(S[n].cards));
  check(S[n].top2 <= 0.02 && S[n].bottom2 >= 0.8, `"${n}" almost never reaches a top-two rank and usually lands in the bottom two`, pct(S[n].top2) + " top, " + pct(S[n].bottom2) + " bottom");
}
check(S["shield everything"].win <= 0.35 && S["shield everything"].top2 <= 0.01 && S["shield everything"].bottom2 >= 0.9, "shielding everything mostly loses and ranks at the bottom", pct(S["shield everything"].win) + " wins");
check(S["strike everything"].win <= 0.25 && S["strike everything"].top2 <= 0.01, "striking everything loses and never ranks high", pct(S["strike everything"].win) + " wins");
check(S["random"].bottom2 >= 0.9, "random play lands in the bottom two ranks", pct(S["random"].bottom2));
check(e100.win >= 0.9, "a perfect caller wins nearly every duel", pct(e100.win));
check(e100.top2 >= 0.95, "a perfect caller reaches a top-two rank", pct(e100.top2));
check(e100.win > e90.win && e90.win > e75.win && e100.score > e90.score && e90.score > e75.score, "accuracy orders both win rate and score", [e100, e90, e75].map((s) => pct(s.win)).join(" >"));
check(e75.top2 <= 0.1, "a 75% caller rarely reaches a top-two rank", pct(e75.top2));
const bestAlt = Math.max(...Object.values(S).filter((s) => !s.name.startsWith("expected value 100") && !s.name.startsWith("cautious") && !s.name.startsWith("bold")).map((s) => s.win));
check(e100.win >= bestAlt + 0.05, "the graded policy wins more often than every other bot", pct(e100.win) + " vs best other " + pct(bestAlt));
check(S["cautious (shields at 0.7x)"].share >= 0.99 && S["bold (shields at 1.4x)"].share >= 0.99, "margins are wide: a caller 30% too cautious or 40% too bold still calls every turn clean", pct(S["bold (shields at 1.4x)"].share));
const unlucky = stats("expected value 100%", undefined, 1.5);   // rolls skewed low: risks hit far more often than their odds
check(unlucky.top2 >= 0.8, "a perfect caller with bad luck still reaches a top-two rank", pct(unlucky.top2) + ", wins " + pct(unlucky.win));
const death = stats("expected value 100%", R.MODES.death), deathBad = stats("random", R.MODES.death);
check(!death.stuck && !deathBad.stuck, "death mode always ends", "avg " + death.turns.toFixed(0) + " turns perfect, " + deathBad.turns.toFixed(0) + " random");
console.log(fails ? `\n${fails} check(s) failed` : "\nAll checks passed");
process.exit(fails ? 1 : 0);
