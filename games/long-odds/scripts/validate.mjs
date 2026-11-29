// Checks the two card banks, the long-shot tables, the dealer, the grade on real game states, the drafts and
// the modes. Run: node scripts/validate.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { LORules: R } = require("../src/rules.js");
const { LO_CARDS, LO_MOVES } = require("../src/cards.js");

let fails = 0;
const check = (ok, label, got) => { console.log((ok ? "PASS  " : "FAIL  ") + label + (got !== undefined ? " (got " + got + ")" : "")); if (!ok) fails++; };
function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const banks = { risks: LO_CARDS, moves: LO_MOVES };

// ---- banks: same title rules for both; <, > and & are banned because titles are written as markup ----
function bankRules(name, bank, paintings) {
  const arts = {}; bank.forEach((c) => { arts[c.art] = (arts[c.art] || 0) + 1; });
  check(Object.keys(arts).length === paintings, `${name}: ${paintings} paintings are used`, Object.keys(arts).length);
  check(Object.values(arts).every((n) => n === 3), `${name}: every painting has 3 titles`, JSON.stringify(Object.values(arts)));
  check(new Set(bank.map((c) => c.title)).size === bank.length, `${name}: no title is repeated`);
  const long = bank.filter((c) => c.title.length > 36).map((c) => c.title);
  check(!long.length, `${name}: titles are 36 characters or fewer`, long.join(" | ") || "ok");
  const bad = bank.filter((c) => /[^\x20-\x7E]|[!<>&]|  /.test(c.title)).map((c) => c.title);
  check(!bad.length, `${name}: titles are plain ASCII with no exclamation marks and no < > &`, bad.join(" | ") || "ok");
}
bankRules("risks", LO_CARDS, 12);
bankRules("moves", LO_MOVES, 8);
const sureArts = ["dry-run", "reviewer", "buffer", "early-draft", "check-in"], boldArts = ["favor", "shortcut", "pitch"];
check(LO_MOVES.every((c) => (c.bold ? boldArts : sureArts).includes(c.art)), "moves: 5 sure paintings and 3 bold paintings, each flagged to match");

// ---- long shots: both sides exist at every tier, clear of the sure power, printed bigger ----
for (let t = 1; t <= R.MAX_LEVEL; t++) {
  const s = R.POW[t - 1], L = R.lsTable(s);
  check(L.low.length >= 3 && L.high.length >= 3, `tier ${t}: long shots on both sides of the sure power ${s}`, L.low.length + " low, " + L.high.length + " high");
  check(L.low.every((c) => c.worth <= s * 0.6 + 1e-9 && c.pow > s) && L.high.every((c) => c.worth >= s * 1.5 - 1e-9 && c.pow > s), `tier ${t}: worth at most 0.6x or at least 1.5x, printed power above ${s}`);
}
check(R.POW[0] >= 2, "sure powers start at 2", R.POW[0]);

// ---- dealer: brute force over every assignment equals the graded call, with the gap ----
// Blockers are compared by worth (equal cards are interchangeable) and the blocked risks by index.
function brute(T) {
  const h = T.hand.length, k = T.cards.length, groups = new Map();
  const walk = (i, used, v, ws, rs) => {
    if (i === h) { const key = ws.slice().sort((a, b) => a - b).join(",") + "|" + rs.slice().sort().join(","); groups.set(key, v); return; }
    walk(i + 1, used, v + T.hand[i].worth, ws, rs);
    for (let r = 0; r < k; r++) if (!(used & (1 << r))) walk(i + 1, used | (1 << r), v + R.ev(T.cards[r]), ws.concat(T.hand[i].worth), rs.concat(r));
  };
  walk(0, 0, 0, [], []);
  const vals = [...groups.entries()].sort((a, b) => b[1] - a[1]);
  return { key: vals[0][0], gap: vals.length > 1 ? vals[0][1] - vals[1][1] : Infinity };
}
const gradeKey = (T, g) => T.hand.map((c, i) => (g.cards[i] === "block" ? c.worth : null)).filter((x) => x !== null).sort((a, b) => a - b).join(",") + "|" + g.risks.map((b, i) => (b ? i : -1)).filter((i) => i >= 0).sort().join(",");
let turns = 0, wrong = 0, tight = 0, riskGap = 0, dupArt = 0, lsRule = 0, lsHands = 0, lsBlock = 0, ratio = 0, fuse = 0, blocks = 0, cards = 0, extra = 0;
const fallbacks = [0, 0, 0, 0, 0, 0], dealtAt = [0, 0, 0, 0, 0, 0];
for (let seed = 1; seed <= 500; seed++) {
  const G = R.newGame(banks, rng(seed), seed % 3 ? R.MODES.turns : R.MODES.death);
  const pickRnd = rng(seed * 31);
  G.lvl = 1 + (seed % R.MAX_LEVEL);
  let guard = 0, fb = 0, tier = G.lvl;
  R.advance(G);
  while (G.state !== "over" && guard++ < 80) {
    if (G.fallbacks > fb) { fallbacks[tier] += G.fallbacks - fb; fb = G.fallbacks; }
    if (G.state === "turn") {
      const T = G.turn;
      dealtAt[tier]++;
      if (!T.guided) {
        turns++;
        const b = brute(T), g = R.grade(T, 99, 99, 0), s = R.POW[T.tier - 1], ls = T.hand.filter((c) => c.n);
        if (g.graded && b.key !== gradeKey(T, g)) wrong++;
        if (b.gap < R.GAP * Math.min(...T.hand.map((c) => c.worth)) - 1e-9) tight++;
        if (new Set(T.cards.map((c) => c.art)).size !== T.cards.length || new Set(T.hand.map((c) => c.art)).size !== T.hand.length) dupArt++;
        if (ls.length > 1 || (!T.finale && ls.length && T.cards.length > R.LS_MAX_RISKS)) lsRule++;
        const [, rk] = b.key.split("|"), blocked = rk ? rk.split(",").map(Number) : [];
        const lo = Math.min(...blocked.map((r) => R.ev(T.cards[r]))), hi = Math.max(0, ...T.cards.filter((_, r) => !blocked.includes(r)).map((c) => R.ev(c)));
        if (blocked.length && hi > 0 && lo < hi * 1.5 - 1e-9 && lo - hi < 2 - 1e-9) riskGap++;
        if (T.fuse !== (T.finale ? G.mode.finale.fuse : R.FUSE[T.cards.length]) + (ls.length ? R.LS_FUSE : 0)) fuse++;
        ls.filter((c) => !c.drafted).forEach((c) => { if (c.worth > s * 0.6 + 1e-9 && c.worth < s * 1.5 - 1e-9) ratio++; });
        if (ls.length && !T.finale) { lsHands++; if (g.cards[T.hand.indexOf(ls[0])] === "block") lsBlock++; }
        const nb = g.cards.filter((c) => c === "block").length;
        if (T.cards.filter((c) => R.ev(c) > Math.min(...T.hand.map((x) => x.worth))).length > T.hand.length) extra++;
        blocks += nb; cards += T.hand.length;
        const rs = g.risks.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
        g.cards.forEach((c, i) => { if (c === "block") R.assign(G, i, rs.shift()); });
      }
      R.resolve(G, false);
    } else R.choose(G, pickRnd() < 0.5 ? "sure" : "chance");
    G.life = 30; tier = G.lvl = 1 + ((seed + guard) % R.MAX_LEVEL); G.events.length = 0; R.advance(G);
  }
}
check(turns > 2000, "dealer sample is large", turns + " turns");
check(wrong === 0, "brute force over every assignment matches the graded call on every dealt turn", wrong);
check(tight === 0, "the graded call beats every other set of blockers or blocked risks by the gap", tight);
check(riskGap === 0, "every blocked risk beats every open risk by at least 1.5x or by 2", riskGap);
for (let t = 1; t <= R.MAX_LEVEL; t++) check(fallbacks[t] === 0, `tier ${t}: zero fallback deals`, fallbacks[t] + " in " + dealtAt[t] + " deals");
check(dupArt === 0, "no painting appears twice among a turn's risks or its hand", dupArt);
check(lsRule === 0, "a hand holds at most one long shot and then faces at most 3 risks", lsRule);
check(ratio === 0, "every dealt long shot is worth at most 0.6x or at least 1.5x the sure power", ratio);
check(fuse === 0, "fuse matches the risk count, plus 3 seconds with a long shot", fuse);
const lsShare = lsBlock / lsHands;
check(lsShare >= 0.35 && lsShare <= 0.65, "the long shot is the right blocker in 35 to 65% of the hands that hold one", (lsShare * 100).toFixed(0) + "% of " + lsHands);
check(lsHands > turns * 0.2, "long shots are common enough to matter", (lsHands / turns * 100).toFixed(0) + "% of turns");
const share = blocks / cards;
check(share > 0.25 && share < 0.65, "block is the right call for roughly 25 to 65% of cards", (share * 100).toFixed(0) + "%");
check(extra > 0, "some turns have more risks worth blocking than cards", extra);

// ---- real state: unreset games, graded with the real life, rival life and banked damage ----
// An independent reading of the exceptions, checked against R.grade, with equal cards shuffled when played.
function myCall(T, G) {
  const sure = T.hand.reduce((a, c) => a + (c.n ? 0 : c.pow), 0), all = T.hand.reduce((a, c) => a + c.pow, 0);
  // The damage that knocks him out, derived here from the reserve rule rather than read from R.toKnockout,
  // on purpose, so the check stays independent of the code it checks.
  const ko = T.finale ? G.mlife : (G.mlife - R.FLOOR) + (R.LAST_STAND - G.banked);
  if (sure >= ko) return { why: T.finale ? "finale finish" : "early knockout finish", key: "|" };
  if (T.hand.some((c) => c.n) && (T.finale || all >= ko)) return { why: "long shot could knock him out" };
  if (T.cards.some((c) => c.imp >= G.life)) return { why: "kill risk" };
  const key = brute(T).key, rk = key.split("|")[1], blocked = rk ? rk.split(",").map(Number) : [];
  if (T.cards.reduce((a, c, r) => a + (blocked.includes(r) ? 0 : c.imp), 0) >= G.life) return { why: "open risks could end the duel" };
  return { why: "graded", key };
}
const seen = { "finale finish": 0, "early knockout finish": 0, "long shot could knock him out": 0, "kill risk": 0, "open risks could end the duel": 0, graded: 0 };
let realWrong = 0, realUnclean = 0, realFinale = 0, early = 0, badKo = 0, badStand = 0, reasonWrong = 0, exposureWrong = 0, spareTried = 0;
for (let seed = 1; seed <= 1500; seed++) {
  const G = R.newGame(banks, rng(seed * 17 + 2), seed % 4 ? R.MODES.turns : R.MODES.death, { risk: rng(seed * 19 + 1), attack: rng(seed * 23 + 4) });
  const pr = rng(seed * 29 + 3), noisy = seed % 3 === 0;
  let guard = 0; R.advance(G);
  while (G.state !== "over" && guard++ < 200) {
    if (G.state === "turn") {
      const T = G.turn;
      let played = null;
      if (!T.guided) {
        const mine = myCall(T, G), g = R.grade(T, G.life, G.mlife, G.banked);
        seen[mine.why]++;
        if ((mine.key !== undefined) !== g.graded || (g.graded && mine.key !== gradeKey(T, g))) realWrong++;
        const wantReason = { "long shot could knock him out": T.finale ? "finale-longshot" : "knockout-longshot", "kill risk": "kill-risk", "open risks could end the duel": "open-risks" }[mine.why] || null;
        if (g.reason !== wantReason) reasonWrong++;
        const rk = brute(T).key.split("|")[1], blocked = rk ? rk.split(",").map(Number) : [];
        if (g.exposure !== T.cards.reduce((a, c, r) => a + (blocked.includes(r) ? 0 : c.imp), 0)) exposureWrong++;
        if (g.graded && T.finale) realFinale++;
        if (g.graded && !(noisy && pr() < 0.3)) {
          const rs = g.risks.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
          played = g.cards.map((c) => (c === "block" ? rs.shift() : null));
          for (let i = played.length - 1; i > 0; i--) { const j = Math.floor(pr() * (i + 1)); if (T.hand[i].worth === T.hand[j].worth) { const t = played[i]; played[i] = played[j]; played[j] = t; } }
          // knockout by the sure cards: let a card they do not need block a risk; that is still a clean call
          if (g.finish !== null && T.cards.length) {
            const sure = T.hand.reduce((a, c) => a + (c.n ? 0 : c.pow), 0);
            const spare = T.hand.findIndex((c) => c.n || sure - c.pow >= g.finish);
            if (spare >= 0) { played[spare] = 0; spareTried++; }
          }
        }
      }
      if (played) played.forEach((r, i) => { if (r !== null) R.assign(G, i, r); });
      else T.hand.forEach((c, i) => { if (pr() < 0.5 && T.cards.length) R.assign(G, i, Math.floor(pr() * T.cards.length)); });
      const res = R.resolve(G, false);
      if (played && res.graded && !res.clean) realUnclean++;
    } else R.choose(G, pr() < 0.5 ? "sure" : "chance");
    const banked = G.banked, mlife = G.mlife;
    G.events.length = 0; R.advance(G);
    G.events.forEach((e) => {
      if (e.type === "finale" && e.mlife !== mlife + (R.LAST_STAND - banked)) badStand++;
      if (e.type === "over") { if (e.ko === "early") { early++; if (!e.win || banked < R.LAST_STAND) badKo++; } if (e.ko === "finale" && !e.win) badKo++; }
    });
  }
}
check(realWrong === 0, "real state: R.grade matches an independent brute force with every exception", realWrong + " mismatches; " + JSON.stringify(seen) + ", " + realFinale + " graded finale turns");
check(Object.values(seen).every((n) => n > 0), "real state: every exception and finish is exercised (finale finish, early knockout finish, long shot that could knock him out, kill risk, open risks that could end the duel)", JSON.stringify(seen));
check(early > 0 && badKo === 0, "real state: an emptied reserve before the finale is an immediate win, reported as an early knockout", early + " early knockouts, " + badKo + " wrong");
check(badStand === 0, "real state: the rival enters the finale on his life plus the reserve left, with no minimum", badStand);
check(realUnclean === 0 && spareTried > 0, "real state: the right call is never stamped unclean, with equal cards swapped and with a spare card blocking on a knockout by the sure cards", realUnclean + " unclean; " + spareTried + " spare-block knockouts tried");
check(reasonWrong === 0 && exposureWrong === 0, "real state: R.grade reports the ungraded reason and the expected-value call's exposure correctly", reasonWrong + " wrong reasons, " + exposureWrong + " wrong exposures");
let threw = false; try { R.grade({ hand: [], cards: [], finale: false }, 30, 30); } catch (e) { threw = /banked/.test(e.message); }
check(threw, "R.grade without the banked argument throws instead of grading");
// An early knockout and a finale knockout from the same distance score the same: same hand, same tier, rival
// 10 short of a knockout either way (floor + 9 of reserve before the finale; life 10 in it).
const koScore = (finale) => {
  const G = R.newGame(banks, rng(5)); R.advance(G);
  while (G.turn.guided) { R.resolve(G); G.events.length = 0; R.advance(G); }
  G.turn.finale = finale; G.turn.chance = false; G.turn.hand = [{ title: "x", art: "x", pow: 50, worth: 50, on: null }];
  G.turn.cards.forEach((c) => { c.by = null; });
  if (finale) { G.mlife = 10; G.banked = 0; } else { G.mlife = R.FLOOR; G.banked = R.LAST_STAND - (10 - R.FLOOR); }
  const before = G.score; R.resolve(G); return G.score - before;
};
check(koScore(false) === koScore(true), "an early knockout scores the same damage as a finale knockout from the same distance", koScore(false) + " vs " + koScore(true));
let threwRank = false; try { R.rank(20000, 8, 8); } catch (e) { threwRank = /win/.test(e.message); }
const rl = R.rank(20000, 8, 8, false), rs4 = R.rank(20000, R.MIN_CALLS[0] - 1, R.MIN_CALLS[0] - 1, true), rs2 = R.rank(20000, R.MIN_CALLS[1] - 1, R.MIN_CALLS[1] - 1, true), rw = R.rank(20000, 8, 8, true);
check(threwRank && rl.index === 1 && rl.lost && rs4.index === (R.MIN_CALLS[0] - 1 < R.MIN_CALLS[1] ? 2 : 1) && rs4.short && rs2.index === 2 && rs2.short && rw.index === 0 && !rw.lost && !rw.short,
  `R.rank: win is required; a loss caps at the second rank; a run needs ${R.MIN_CALLS[0]} graded decisions for the top rank and ${R.MIN_CALLS[1]} for the second, and is capped one rank lower otherwise`);

// ---- drafts ----
const dw = (d) => ({ sure: d.sure, chance: Math.round(d.pow * d.n * 10) / 100 });
check(R.DRAFTS.every((d) => Math.abs(dw(d).chance - d.sure) >= 1), "every draft has a margin of at least 1 between the two worths");
const dwant = R.DRAFTS.map((d) => (dw(d).chance > d.sure ? "chance" : "sure"));
check(dwant.filter((w) => w === "sure").length === dwant.filter((w) => w === "chance").length, "sure and long shot are the right pick equally often", dwant.join(","));
check(R.DRAFTS.every((d) => d.pow > d.sure), "the long shot always prints the bigger number");

// ---- modes ----
for (const [name, m] of Object.entries(R.MODES)) {
  const graded = m.plan.filter((t) => !t.guided);
  check(m.plan.length === 10 && graded.length === 6 && m.plan.slice(0, 4).every((t) => t.guided) && graded.every((t) => t.k <= 4 && t.t <= t.k && R.FUSE[t.k] > 0) && m.drafts.join() === "5,7", `mode "${name}": 4 guided turns, 6 graded, drafts after turns 6 and 8`);
  if (m.type === "death") check(m.finale.t > m.finale.k && m.loop.t < m.loop.k && m.loop.t < R.LS_MAX_RISKS, `mode "${name}": every finale hand attacks and every loop turn leaves a risk open, so the duel ends`);
  // guided turns teach: block, attack, long shot blocks, long shot attacks
  const G = R.newGame(banks, rng(7), m), roles = [], hands = [];
  for (let i = 0; i < 4; i++) {
    R.advance(G); const T = G.turn, g = R.grade(T, 99, 99, 0), ls = T.hand.findIndex((c) => c.n);
    roles.push(ls >= 0 ? "long shot " + g.cards[ls] : g.cards[0]);
    hands.push(T.hand);
    T.hand.forEach((c, j) => g.cards[j] === "block" && R.assign(G, j, 0)); R.resolve(G); G.events.length = 0;
  }
  check(roles.join() === "block,attack,long shot block,long shot attack", `mode "${name}": guided turns teach block, attack, long shot blocks, long shot attacks`, roles.join(" / "));
  const [l3, l4] = [hands[2], hands[3]].map((h) => h.find((c) => c.n)), [s3, s4] = [hands[2], hands[3]].map((h) => h.find((c) => !c.n));
  const firstBold = LO_MOVES.find((c) => c.bold);
  check(l3.title === firstBold.title && l4.title === firstBold.title && l3.art === l4.art && l3.pow === 9 && l4.pow === 9 && l3.n === 2 && l4.n === 8 && s3.pow === s4.pow && l4.land === true,
    `mode "${name}": guided turns 3 and 4 hold the same long shot (printed 9, 2 then 8 in 10, forced to land on turn 4) beside the same sure power`, l3.title + " " + l3.pow + "@" + l3.n + " / " + l4.pow + "@" + l4.n);
}
check(R.RANKS.length === R.RANK_CAP.length, "ranks and rank caps line up");

console.log(fails ? `\n${fails} check(s) failed` : "\nAll checks passed");
process.exit(fails ? 1 : 0);
