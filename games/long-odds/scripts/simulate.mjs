// Plays bots against the real rules and card banks, then checks the graded call against rollouts of the
// rest of the game. Run: node scripts/simulate.mjs [runs] [perfect-play turns] [75%-play turns]
// The number of record for the objective check is 400 turns per sample; the default samples are smaller for
// speed. The rollout count is part of the bar's definition and is always 400.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { LORules: R } = require("../src/rules.js");
const { LO_CARDS, LO_MOVES } = require("../src/cards.js");
const RUNS = +process.argv[2] || 500, SAMPLE = +process.argv[3] || 60, NOISY_SAMPLE = +process.argv[4] || 80, ROLL = 400;
const KO_RUNS = 4000;   // the early-knockout bar and the weak-bot rank bars are gated on this many runs
const banks = { risks: LO_CARDS, moves: LO_MOVES };
// Objective-check bars, set by the lead after seeing the reviewer's independent 400 x 400 figures (1.5% on
// perfect play, 2.8% on 75% play): at most 3% and at most 5%.
const PERFECT_BAR = 0.03, NOISY_BAR = 0.05;

function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- turn policies: return one entry per hand card, the risk index it blocks or null to attack ----
const ev = (c) => R.ev(c);
const order = (list, key, dir) => list.map((x) => ({ i: x, v: key(x) })).sort((a, b) => dir * (a.v - b.v) || a.i - b.i).map((o) => o.i);
// Pairs the given cards (cheapest first) with the given risks (by key, biggest first) while keep(card, risk) holds.
function pair(T, cards, risks, rkey, keep) {
  const out = T.hand.map(() => null), cs = order(cards, (i) => T.hand[i].worth, 1), rs = order(risks, (r) => rkey(T.cards[r]), -1);
  for (let j = 0; j < Math.min(cs.length, rs.length); j++) { if (!keep(T.hand[cs[j]], T.cards[rs[j]])) break; out[cs[j]] = rs[j]; }
  return out;
}
const all = (n) => [...Array(n).keys()];
const blockAll = (key) => (T) => pair(T, all(T.hand.length), all(T.cards.length), key, () => true);
// The sure cards alone knock him out (before the finale: empty the reserve; in it: reach 0).
const finishes = (T, G) => T.hand.reduce((a, c) => a + (c.n ? 0 : c.pow), 0) >= R.toKnockout(G, T.finale);
// Expected value: block while the risk's expected hit beats mult times the card's worth. It attacks with
// everything when the sure cards alone knock him out (a graded override). On ungraded turns where a risk
// could end the duel it blocks that risk first.
const byEV = (mult) => (T, G) => {
  if (finishes(T, G)) return T.hand.map(() => null);
  return pair(T, all(T.hand.length), all(T.cards.length), (c) => (c.imp >= G.life ? 1000 : ev(c)), (h, c) => ev(c) > h.worth * mult || (c.imp >= G.life));
};
const best = byEV(1);
// Follows the right call on each card with probability acc; otherwise flips that card's role.
const noisy = (acc) => (T, G, rnd) => {
  const out = best(T, G);
  return out.map((r) => {
    if (rnd() < acc) return r;
    if (r !== null) return null;
    const free = all(T.cards.length).filter((j) => !out.includes(j)).sort((a, b) => ev(T.cards[b]) - ev(T.cards[a]));
    return free.length ? free[0] : null;
  }).map((r, i, a) => (r !== null && a.indexOf(r) !== i ? null : r));
};
// Plays the right call after fixing one card's role (a knockout by the sure cards still attacks with everything).
function bestWithout(T, G, fixedCard, fixedRisk) {
  if (finishes(T, G)) return T.hand.map(() => null);
  const cards = all(T.hand.length).filter((i) => i !== fixedCard), risks = all(T.cards.length).filter((r) => r !== fixedRisk);
  const out = pair(T, cards, risks, ev, (h, c) => ev(c) > h.worth);
  out[fixedCard] = fixedRisk;
  return out;
}
// Follows R.grade literally: plays the graded call, and on an ungraded turn leaves every card attacking
// (the default when nothing is assigned).
function gradeLiteral(T, G) {
  const g = R.grade(T, G.life, G.mlife, G.banked), rs = g.risks.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
  return g.cards.map((c) => (c === "block" ? rs.shift() : null));
}
const turnBots = {
  "biggest cost blocked first": blockAll((c) => c.imp),
  "most pips blocked first": blockAll((c) => c.n),
  "attacks with biggest number": (T, G) => { const i = T.hand.findIndex((c) => c.n); return i < 0 ? best(T, G) : bestWithout(T, G, i, null); },
  "blocks with the long shot": (T, G) => { const i = T.hand.findIndex((c) => c.n); return i < 0 ? best(T, G) : bestWithout(T, G, i, order(all(T.cards.length), (r) => ev(T.cards[r]), -1)[0]); },
  "block everything": blockAll(ev),
  "attack everything": (T) => T.hand.map(() => null),
  "blocks all near the floor": (T, G) => (!T.finale && G.mlife <= 6 ? blockAll(ev)(T) : best(T, G)),
  "values life at 2x damage": byEV(0.5),
  "follows grade, drafts right": gradeLiteral,
  "follows grade, drafts long shot": gradeLiteral,
  "follows grade, drafts wrong": gradeLiteral,
  "attacks unless a hit kills": (T, G) => pair(T, all(T.hand.length), all(T.cards.length), (c) => c.imp, (h, c) => c.imp >= G.life),
  "random": (T, G, rnd) => { const used = []; return T.hand.map(() => { const free = all(T.cards.length).filter((r) => !used.includes(r)); if (!free.length || rnd() < 0.5) return null; const r = free[Math.floor(rnd() * free.length)]; used.push(r); return r; }); },
  "right call 100%": best,
  "right call 90%": noisy(0.9),
  "right call 75%": noisy(0.75),
  "cautious (blocks at 0.7x)": byEV(0.7),
  "bold (blocks at 1.4x)": byEV(1.4)
};
const draftBot = (name) => (D, G, rnd) => {
  const right = R.draftWant(D), other = right === "sure" ? "chance" : "sure";
  if (name.endsWith("drafts long shot")) return "chance";
  if (name.endsWith("drafts wrong")) return other;
  if (name.startsWith("right call")) { const acc = name.includes("90") ? 0.9 : name.includes("75") ? 0.75 : 1; return rnd() < acc ? right : other; }
  if (["block everything", "biggest cost blocked first", "most pips blocked first", "random"].includes(name)) return name === "block everything" ? "sure" : rnd() < 0.5 ? "sure" : "chance";
  if (name === "attack everything" || name === "attacks with biggest number" || name === "attacks unless a hit kills") return "chance";
  return right;
};

function run(name, seed, mode, unlucky) {
  const rnd = rng(seed), gr = rng(seed * 7 + 1), fr = rng(seed * 13 + 5), ar = rng(seed * 17 + 3);
  // unlucky: risk rolls skewed low (they hit more often) and attack rolls skewed high (long shots land less often)
  const rolls = unlucky ? { risk: () => Math.pow(fr(), unlucky), attack: () => 1 - Math.pow(ar(), unlucky) } : { risk: fr, attack: ar };
  const G = R.newGame(banks, gr, mode, rolls);
  let guard = 0, turns = 0, diedOn = null;
  R.advance(G);
  while (G.state !== "over" && guard++ < 400) {
    if (G.state === "turn") {
      turns++;
      const T = G.turn, reason = R.grade(T, G.life, G.mlife, G.banked).reason || "graded";
      turnBots[name](T, G, rnd).forEach((r, i) => { if (r !== null) R.assign(G, i, r); }); R.resolve(G, false);
      if (G.life <= 0) diedOn = reason;
    } else if (G.state === "draft") R.choose(G, draftBot(name)(G.draft, G, rnd));
    G.events.length = 0; R.advance(G);
  }
  const rank = R.rank(G.score, G.right, G.graded, !!G.win).index;
  return { win: G.win ? 1 : 0, score: G.score, share: G.graded ? G.right / G.graded : 0, cards: G.cardsGraded ? G.cardsRight / G.cardsGraded : 0, rank, life: G.life, mlife: G.mlife, lvl: G.lvl, turns, ko: G.ko, diedOn, stuck: guard >= 400 };
}
function stats(name, mode, unlucky) {
  const rs = []; for (let s = 1; s <= RUNS; s++) rs.push(run(name, s, mode, unlucky));
  const avg = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  const med = (f) => rs.map(f).sort((a, b) => a - b)[rs.length >> 1];
  return { name, rs, win: avg((r) => r.win), share: avg((r) => r.share), cards: avg((r) => r.cards), score: med((r) => r.score), top1: avg((r) => (r.rank === 0 ? 1 : 0)), top2: avg((r) => (r.rank <= 1 ? 1 : 0)), bottom2: avg((r) => (r.rank >= 3 ? 1 : 0)), lvl: avg((r) => r.lvl), mlife: avg((r) => r.mlife), life: avg((r) => r.life), turns: avg((r) => r.turns), stuck: rs.some((r) => r.stuck) };
}

const pct = (x) => (x * 100).toFixed(0).padStart(3) + "%";
const S = {}; for (const name of Object.keys(turnBots)) S[name] = stats(name);
console.log(`Long Odds simulation, ${RUNS} runs per bot, mode "${R.DEFAULT_MODE}"\n`);
console.log("bot".padEnd(32) + " win  clean cards  score  top1 top2 bot2  tier life mlife");
for (const s of Object.values(S)) console.log(s.name.padEnd(32) + pct(s.win) + "  " + pct(s.share) + " " + pct(s.cards) + String(s.score).padStart(7) + " " + pct(s.top1) + " " + pct(s.top2) + " " + pct(s.bottom2) + s.lvl.toFixed(1).padStart(5) + s.life.toFixed(0).padStart(6) + s.mlife.toFixed(0).padStart(6));

let fails = 0;
const check = (ok, label, got) => { console.log((ok ? "PASS  " : "FAIL  ") + label + " (got " + got + ")"); if (!ok) fails++; };
console.log("");
const e100 = S["right call 100%"], e90 = S["right call 90%"], e75 = S["right call 75%"];
for (const n of ["biggest cost blocked first", "most pips blocked first"]) {
  check(S[n].share < 0.5, `"${n}" calls under half its turns clean`, pct(S[n].share));
  check(S[n].top2 <= 0.02 && S[n].bottom2 >= 0.8, `"${n}" almost never reaches a top-two rank and usually lands in the bottom two`, pct(S[n].top2) + " top, " + pct(S[n].bottom2) + " bottom");
}
// The two trap bots play the right call except for the trap, so they are judged on clean share and rank,
// not on wins. All of these bars were set after seeing the results. The second rank forgives one slip, so a
// run that deals the long-shot blocker a single trap can still reach it; the top rank never forgives one.
const lsb = S["blocks with the long shot"], big = S["attacks with biggest number"];
check(lsb.share < 0.8 && lsb.top2 <= 0.25 && lsb.top1 <= 0.05, "always blocking with the long shot costs clean calls and rank", pct(lsb.share) + " clean, " + pct(lsb.top1) + " top, " + pct(lsb.top2) + " top-two");
// Top two at most 7% on KO_RUNS runs (moved by the lead from 5% after seeing 5.9% on 4,000 runs: the bot
// plays the right call but for one habit, and the second rank forgives one slip by design).
const rankRuns = (n) => { const rs = []; for (let s = 1; s <= KO_RUNS; s++) rs.push(run(n, s)); return rs; };
const bigTop2 = rankRuns("attacks with biggest number").filter((r) => r.rank <= 1).length / KO_RUNS;
check(big.share < 0.8 && bigTop2 <= 0.07, `always attacking with the long shot (the biggest number) costs clean calls and rank (top two on ${KO_RUNS} runs)`, pct(big.share) + " clean, " + (bigTop2 * 100).toFixed(1) + "% top-two");
// Near-right bots may reach the second rank. They reach the top rank only on runs where they made no wrong
// graded call, which play the same as the perfect caller's, so the bar (set after seeing the results) is
// relative: at most 65% of the perfect caller's top-rank share.
for (const n of ["values life at 2x damage", "blocks all near the floor"]) check(S[n].top1 <= 0.65 * e100.top1, `"${n}" reaches the top rank clearly less often than the perfect caller`, pct(S[n].top1) + " vs " + pct(e100.top1) + ", second rank or better " + pct(S[n].top2));
check(S["block everything"].win <= 0.35 && S["block everything"].top2 <= 0.01 && S["block everything"].bottom2 >= 0.9, "blocking everything mostly loses and ranks at the bottom", pct(S["block everything"].win) + " wins, " + pct(S["block everything"].bottom2) + " bottom");
check(S["attack everything"].win <= 0.25 && S["attack everything"].top2 <= 0.01, "attacking with everything loses and never ranks high", pct(S["attack everything"].win) + " wins, " + pct(S["attack everything"].top2) + " top-two");
// The graded-decision minimum stops short early-knockout runs farming the top rank, on KO_RUNS runs each.
// Random may reach it at most 2 times in 4,000 (moved by the lead from 0 after seeing 1 genuinely flawless
// six-decision run; a higher minimum would cost the perfect caller 7% or more of its top ranks).
for (const [n, most] of [["attack everything", 0], ["attacks unless a hit kills", 0], ["random", 2]]) {
  const rs = rankRuns(n), t1 = rs.filter((r) => r.rank === 0).length, t2 = rs.filter((r) => r.rank <= 1).length;
  check(t1 <= most && t2 < KO_RUNS * 0.005, `"${n}" reaches the top rank in at most ${most} of ${KO_RUNS} runs and the top two in under 0.5%`, t1 + " top, " + t2 + " top two");
}
check(S["random"].bottom2 >= 0.9, "random play lands in the bottom two ranks", pct(S["random"].bottom2));
check(e100.win >= 0.9, "a perfect caller wins nearly every duel", pct(e100.win));
check(e100.top2 >= 0.95, "a perfect caller reaches a top-two rank", pct(e100.top2));
// Set after seeing the results: the Odds Master score floor sits below the 5th percentile of flawless wins.
const fw = e100.rs.filter((r) => r.win && r.share === 1);
const lostTop = Object.values(S).reduce((a, s) => a + s.rs.filter((r) => !r.win && r.rank === 0).length, 0);
check(lostTop === 0, "a losing run never earns the top rank, however flawless (capped at the second)", lostTop + " losing runs at the top rank across all bots");
check(fw.filter((r) => r.rank === 0).length >= fw.length * 0.9,"a flawless winning run reaches the top rank in at least 90% of runs", pct(fw.filter((r) => r.rank === 0).length / fw.length) + " of " + fw.length);
check(e100.win > e90.win && e90.win > e75.win && e100.score > e90.score && e90.score > e75.score, "accuracy orders both win rate and score", [e100, e90, e75].map((s) => pct(s.win) + "/" + s.score).join(" >"));
check(e75.top2 <= 0.1, "a 75% caller rarely reaches a top-two rank", pct(e75.top2));
// Paired runs (same seeds): a bot beats the perfect caller only if its win-rate lead is more than 2 standard
// errors of the paired difference.
let worst = null;
for (const s of Object.values(S)) {
  if (s === e100) continue;
  const d = s.rs.map((r, i) => r.win - e100.rs[i].win), m = d.reduce((a, b) => a + b, 0) / d.length;
  const se = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (d.length - 1) / d.length);
  const z = { name: s.name, m, se, beats: m > 2 * se };
  if (!worst || m - 2 * se > worst.m - 2 * worst.se) worst = z;
}
check(!worst.beats, "no bot wins more often than the perfect caller by more than 2 paired standard errors (exploit bots included)", worst.name + " " + (worst.m * 100).toFixed(1) + " +/- " + (worst.se * 100).toFixed(1) + " points");
for (const n of ["values life at 2x damage", "blocks all near the floor"]) check(S[n].win <= e100.win + 0.02, `"${n}" does not beat the perfect caller`, pct(S[n].win) + " vs " + pct(e100.win));
// Early knockouts: the reserve emptied before the finale. Gated on KO_RUNS perfect-play runs so the pass is
// not sampling noise (the bar is the brief's 35%; the reserve was chosen to sit under 33% on this sample).
const koShare = (s) => s.rs.filter((r) => r.ko === "early").length / s.rs.length;
const koRs = []; for (let s = 1; s <= KO_RUNS; s++) koRs.push(run("right call 100%", s));
const koP = koRs.filter((r) => r.ko === "early").length / KO_RUNS, koSe = Math.sqrt(koP * (1 - koP) / KO_RUNS);
check(koP < 0.35, `under perfect play under 35% of runs end in an early knockout (${KO_RUNS} runs)`, (koP * 100).toFixed(1) + "% +/- " + (koSe * 100).toFixed(1) + "; finale knockouts " + (koRs.filter((r) => r.ko === "finale").length / KO_RUNS * 100).toFixed(1) + "%");
for (const s of [e90, e75]) console.log(`INFO  "${s.name}": early knockouts in ${pct(koShare(s)).trim()} of runs`);
// The bots that follow R.grade literally (every card attacks on ungraded turns). Reported, not gated, as
// ruled: the screen warns on ungraded turns. Deaths are broken down by R.grade's reason for the turn.
for (const n of ["follows grade, drafts right", "follows grade, drafts long shot", "follows grade, drafts wrong"]) {
  const s = S[n], deaths = {};
  s.rs.forEach((r) => { if (r.diedOn) deaths[r.diedOn] = (deaths[r.diedOn] || 0) + 1; });
  console.log(`INFO  "${n}" wins ${pct(s.win).trim()} against ${pct(e100.win).trim()} for the perfect caller; early knockouts ${pct(koShare(s)).trim()}; deaths by the turn they happened on: ${JSON.stringify(deaths)}`);
}
check(S["cautious (blocks at 0.7x)"].share >= 0.99 && S["bold (blocks at 1.4x)"].share >= 0.99, "regression guard: a caller 30% too cautious or 40% too bold still calls every turn clean", pct(S["cautious (blocks at 0.7x)"].share) + ", " + pct(S["bold (blocks at 1.4x)"].share));
const unlucky = stats("right call 100%", undefined, 1.5);
check(unlucky.top2 >= 0.8, "a perfect caller with bad luck still reaches a top-two rank", pct(unlucky.top2) + ", wins " + pct(unlucky.win));
const death = stats("right call 100%", R.MODES.death), deathBad = stats("random", R.MODES.death), deathBlock = stats("block everything", R.MODES.death);
check(!death.stuck && !deathBad.stuck && !deathBlock.stuck, "death mode always ends", "avg " + death.turns.toFixed(0) + " turns perfect, " + deathBad.turns.toFixed(0) + " random, " + deathBlock.turns.toFixed(0) + " block everything");

// ---- objective check: is the graded call the play that wins most often? ----
// Two samples of graded turns, each taken across many seeds (every eligible turn is kept with a small
// probability, not the first N). Perfect play: finale turns, turns with the rival within 5 of the floor and
// turns within two hands of a knockout are kept 4 times as often as the rest. 75% play (noisy(0.75) on graded
// turns; guided turns are played as taught, since the screen holds every player to them). A knockout is
// "within two hands" when its distance is at most twice the hand's expected damage (long shots at worth).
// From each sampled turn the rest of the game is rolled out 400 times for the graded call and for every other
// set of blockers and blocked risks, with the same random numbers for each candidate and the perfect caller
// playing on. A turn fails when another play wins at least 3 points more often than the graded call by more
// than 3 standard errors.
function cloneG(G, seed) {
  const H = structuredClone(Object.assign({}, G, { rnd: null, riskRnd: null, atkRnd: null, events: [] }));
  H.rnd = rng(seed); H.riskRnd = rng(seed * 3 + 1); H.atkRnd = rng(seed * 5 + 2);
  return H;
}
function finish(G) {
  let guard = 0;
  while (G.state !== "over" && guard++ < 200) {
    if (G.state === "turn") { best(G.turn, G).forEach((r, i) => { if (r !== null) R.assign(G, i, r); }); R.resolve(G, false); }
    else if (G.state === "draft") R.choose(G, R.draftWant(G.draft));
    G.events.length = 0; R.advance(G);
  }
  return G.win ? 1 : 0;
}
function candidates(T) {   // one assignment per (blocker worths, blocked risks) class
  const out = new Map(), h = T.hand.length, k = T.cards.length;
  const walk = (i, used, a) => {
    if (i === h) { const key = a.map((r, j) => (r === null ? null : T.hand[j].worth)).filter((x) => x !== null).sort((x, y) => x - y).join(",") + "|" + a.filter((r) => r !== null).sort().join(","); if (!out.has(key)) out.set(key, a.slice()); return; }
    a.push(null); walk(i + 1, used, a); a.pop();
    for (let r = 0; r < k; r++) if (!(used & (1 << r))) { a.push(r); walk(i + 1, used | (1 << r), a); a.pop(); }
  };
  walk(0, 0, []);
  return [...out.values()];
}
function collect(policy, take, seedBase, size) {
  const sample = [];
  for (let seed = 1; sample.length < size && seed <= 40000; seed++) {
    const s0 = seed + seedBase, G = R.newGame(banks, rng(s0 * 101 + 9), R.MODES.turns, { risk: rng(s0 * 103 + 1), attack: rng(s0 * 107 + 3) }), pr = rng(s0 * 109 + 5);
    let guard = 0; R.advance(G);
    while (G.state !== "over" && guard++ < 200 && sample.length < size) {
      if (G.state === "turn") {
        const T = G.turn, g = R.grade(T, G.life, G.mlife, G.banked), floor = G.mlife <= R.FLOOR + 5;
        const near = R.toKnockout(G, T.finale) <= 2 * T.hand.reduce((a, c) => a + c.worth, 0);   // a knockout is within two hands
        if (!T.guided && g.graded && take(T, floor || near, pr)) sample.push({ G: cloneG(G, 1), g, finale: T.finale, floor, near, seed });
        (T.guided ? best : policy)(T, G, pr).forEach((r, i) => { if (r !== null) R.assign(G, i, r); }); R.resolve(G, false);
      } else if (G.state === "draft") R.choose(G, R.draftWant(G.draft));
      G.events.length = 0; R.advance(G);
    }
  }
  return sample;
}
function objective(label, sample, bar) {
  const bad = [];
  sample.forEach((s, n) => {
  const T = s.G.turn, rs = s.g.risks.map((b, i) => (b ? i : -1)).filter((i) => i >= 0), graded = s.g.cards.map((c) => (c === "block" ? rs.shift() : null));
  const gkey = JSON.stringify(graded), cands = [graded].concat(candidates(T).filter((a) => JSON.stringify(a) !== gkey));
  const wins = cands.map((a) => { const w = []; for (let r = 0; r < ROLL; r++) { const H = cloneG(s.G, 7 + n * 7919 + r * 104729); a.forEach((x, i) => { if (x !== null) R.assign(H, i, x); }); R.resolve(H, false); H.events.length = 0; R.advance(H); w.push(finish(H)); } return w; });
  let worstTurn = null;
  wins.slice(1).forEach((w, j) => {
    const d = w.map((x, r) => x - wins[0][r]), m = d.reduce((a, b) => a + b, 0) / ROLL, se = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (ROLL - 1) / ROLL);
    if (m >= 0.03 && m > 3 * se && (!worstTurn || m > worstTurn.m)) worstTurn = { m, se, alt: cands[j + 1] };
  });
  if (worstTurn) bad.push({ finale: s.finale, floor: s.floor, life: s.G.life, mlife: s.G.mlife, banked: s.G.banked, tier: T.tier, hand: T.hand.map((c) => (c.n ? c.pow + "@" + c.n : c.pow)).join(" "), risks: T.cards.map((c) => c.n + "x" + c.imp).join(" "), graded: gkey, better: JSON.stringify(worstTurn.alt), by: (worstTurn.m * 100).toFixed(1) + " +/- " + (worstTurn.se * 100).toFixed(1) });
  });
  const nF = sample.filter((s) => s.finale).length, nFl = sample.filter((s) => s.floor).length, nK = sample.filter((s) => s.near).length;
  bad.slice(0, 5).forEach((b) => console.log("      " + JSON.stringify(b)));
  const p = bad.length / sample.length, half = 1.96 * Math.sqrt(Math.max(p * (1 - p), 1 / sample.length) / sample.length);
  check(p <= bar, `the graded call wins as often as any other play on rollouts, ${label}: another play wins 3+ points more often on at most ${(bar * 100).toFixed(0)}% (${sample.length} graded turns from ${new Set(sample.map((s) => s.seed)).size} games: ${nF} finale, ${nFl} near the floor, ${nK} within two hands of a knockout; ${ROLL} rollouts per play)`, bad.length + " turns, " + (p * 100).toFixed(1) + "% +/- " + (half * 100).toFixed(1));
}
objective("on turns reached by perfect play", collect(best, (T, special, pr) => pr() < (T.finale || special ? 0.04 : 0.01), 0, SAMPLE), PERFECT_BAR);
objective("on turns reached by 75% play", collect(noisy(0.75), (T, special, pr) => pr() < 0.03, 50000, NOISY_SAMPLE), NOISY_BAR);
console.log(fails ? `\n${fails} check(s) failed` : "\nAll checks passed");
process.exit(fails ? 1 : 0);
