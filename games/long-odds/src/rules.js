// Long Odds rules. No DOM, no audio, no timers: the UI and the Node bot simulation both drive this.
// The game pushes what happened onto G.events; the caller drains that list to draw effects and play sounds.
//
// A turn: the rival plays risk cards (n = times in the last 10 it happened, imp = life lost if it hits).
// The player holds a hand of move cards. A sure move always lands for its power; a long shot lands n times
// in 10 for its power. Each move either blocks one risk (a block always works) or attacks the rival.
// A move's worth is its power times its odds. The right call is the assignment with the most expected
// value: block the likeliest costs with the cheapest moves while the risk's expected hit beats the move's
// worth, and attack with the rest. The dealer only deals turns where that call wins by a wide margin.
// Two exceptions: when the sure cards alone would knock the rival out, attacking with enough of them is
// right; and some turns are not graded at all (see R.grade: guided turns, long shots that could land a
// knockout, and risks that could end the duel).
// The rival has his life and a last-stand reserve. Before the finale, damage past his floor comes off the
// reserve; emptying it knocks him out on the spot. Otherwise he enters the finale on the floor plus the
// reserve left.
var LORules = (function () {
  "use strict";
  var GUIDED = [
    { guided: { risks: [{ n: 9, imp: 8, hit: true }], hand: [{ pow: 3 }] } },                         // block a likely risk
    { guided: { risks: [{ n: 1, imp: 4, hit: false }], hand: [{ pow: 3 }] } },                        // attack past an unlikely one
    // turns 3 and 4 hold the same long shot (the first bold move, printed 9); only its odds change
    { guided: { risks: [{ n: 8, imp: 7, hit: true }], hand: [{ pow: 3 }, { pow: 9, n: 2 }] } },           // the long shot is the right blocker
    { guided: { risks: [{ n: 8, imp: 7, hit: true }], hand: [{ pow: 3 }, { pow: 9, n: 8, land: true }] } }  // the long shot is the right attacker
  ];
  var GRADED = [{ k: 2, t: 1 }, { k: 2, t: 2 }, { k: 3, t: 2 }, { k: 3, t: 2 }, { k: 3, t: 3 }, { k: 4, t: 3 }];
  var R = {
    // A mode is plain data. To make the duel run to the death, set DEFAULT_MODE to "death".
    //   plan     one entry per turn: k risks, t cards in hand. "guided" turns teach one move and are not graded.
    //   drafts   a draft follows the plan turns at these indexes.
    //   loop     death mode only: after the plan, repeat this turn until the rival is on the floor.
    //   finale   quick turns. pShield is the chance a finale turn holds a risk worth blocking.
    //            In death mode they repeat until one side is out.
    MODES: {
      turns: { type: "turns", drafts: [5, 7], finale: { turns: 3, fuse: 12, k: 3, t: 3, pShield: 0.4 }, plan: GUIDED.concat(GRADED) },
      death: { type: "death", drafts: [5, 7], finale: { turns: 3, fuse: 11, k: 2, t: 3, pShield: 0.4 }, loop: { k: 4, t: 2 }, plan: GUIDED.concat(GRADED) }
    },
    DEFAULT_MODE: "turns",
    LIFE: 30,              // the player's life
    RIVAL_LIFE: 30,        // the rival's life
    FLOOR: 1,              // the rival cannot drop below this before the finale; damage past it comes off his reserve
    LAST_STAND: 36,        // his last-stand reserve. Emptied before the finale: knocked out on the spot (an early
                           // knockout). Otherwise he enters the finale on the floor plus what is left of it.
    RISK_GAP: 2,           // a blocked risk beats an open one by at least 1.5x or by this much
    START_LEVEL: 2, MAX_LEVEL: 5,   // deck tier
    POW: [2, 3, 4, 5, 6],           // sure power dealt at each tier
    FUSE: [0, 0, 12, 15, 18],       // seconds to decide, by number of risks. Guided turns have none.
    LS_FUSE: 3,            // extra seconds when the hand holds a long shot
    LS_MAX_RISKS: 3,       // a hand with a long shot faces at most this many risks
    P_LS: 0.95,            // chance a dealt hand of 2 or more cards holds a long shot
    LS_BAG: [true, false], // dealt long shots come from a shuffled bag: true = below the sure cards (the right blocker)
    LOW: 0.6, HIGH: 1.5,   // card and risk comparisons are at most 0.6x or at least 1.5x (risk against risk may pass on RISK_GAP instead)
    LS_HIGH: [1.5, 2.2],   // a long shot dealt above the sure cards is worth this many times their power
    GAP: 0.4,              // the best call beats every other call by this share of the cheapest card's worth
    IMP_MAX: 16,           // largest risk cost
    PLAIN: 0.12,           // share of dealt risks that are obvious rather than look-alikes
    SKIP_EV_CAP: 2.4,      // a risk worth leaving open never costs more than this on average
    SKIP_IMP_MAX: 6,       // and never costs more than this when it hits
    LUCK_BAND: 1.5,        // rolls are independent; a roll that would push the run's luck past this is turned
    TRIES: 400,            // dealer attempts before the fallback (the validator asserts it never fires)
    SCORE: { card: 50, clean: 300, strike: 20, pick: 400, win: 2500, life: 50 },
    RANKS: [{ min: 10500, name: "Odds Master" }, { min: 7000, name: "Sharp Read" }, { min: 5000, name: "Steady Hand" }, { min: 3500, name: "Hedger" }, { min: 0, name: "Long Shot" }],
    // Rank needs both halves: score sets it, the share of clean decisions caps it. The top rank needs a
    // flawless run; the second survives one slip in a run of 7 or more graded decisions (early-knockout runs
    // are shorter, so there one slip can drop a player two ranks).
    RANK_CAP: [1, 0.85, 0.55, 0.3, 0],
    MIN_CALLS: [6, 6],    // graded decisions a run needs for the top rank and for the second; fewer caps it one rank lower
    // Drafts: a sure move against a long shot. The one worth more is the right pick.
    DRAFTS: [
      { sure: 3, pow: 13, n: 5 }, { sure: 5, pow: 9, n: 3 }, { sure: 4, pow: 14, n: 4 }, { sure: 6, pow: 11, n: 4 },
      { sure: 3, pow: 8, n: 6 }, { sure: 5, pow: 16, n: 2 }, { sure: 4, pow: 21, n: 3 }, { sure: 6, pow: 12, n: 3 }
    ]
  };

  R.rankIndex = function (score) { for (var i = 0; i < R.RANKS.length; i++) if (score >= R.RANKS[i].min) return i; return R.RANKS.length - 1; };
  R.capIndex = function (right, total) { var s = total ? right / total : 0; for (var i = 0; i < R.RANK_CAP.length; i++) if (s >= R.RANK_CAP[i]) return i; return R.RANK_CAP.length - 1; };
  // win (required): a loss is capped at the second rank, however flawless the run. A run with fewer graded
  // decisions than MIN_CALLS asks for a rank is capped one rank lower. lost / short say which cap applied.
  R.rank = function (score, right, total, win) {
    if (win === undefined) throw new Error("R.rank(score, right, total, win): win is required; pass G.win");
    var byScore = R.rankIndex(score), byCalls = R.capIndex(right, total), lo = Math.max(byScore, byCalls);
    var shortCap = total < R.MIN_CALLS[1] ? 2 : total < R.MIN_CALLS[0] ? 1 : 0, lossCap = win ? 0 : 1;
    var i = Math.max(lo, shortCap, lossCap);
    return { name: R.RANKS[i].name, earned: R.RANKS[byScore].name, capped: i > byScore, lost: i > lo && lossCap >= i, short: i > lo && shortCap >= i, index: i };
  };

  function round(x) { return Math.round(x * 100) / 100; }
  R.worth = function (c) { return round(c.n ? c.pow * c.n / 10 : c.pow); };
  R.ev = function (c) { return round(c.n * c.imp / 10); };
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pickOne(a, rnd) { return a[Math.floor(rnd() * a.length)]; }

  // Every (n, imp) a risk may carry.
  var RISKS = [];
  for (var rn = 1; rn <= 9; rn++) for (var ri = 2; ri <= R.IMP_MAX; ri++) RISKS.push({ n: rn, imp: ri, ev: round(rn * ri / 10) });
  // Long shots a tier may deal: "low" are worth at most 0.6x the sure power, "high" at least 1.5x.
  // The printed power is always above the sure power, so the biggest number on the hand is the long shot.
  var lsTables = {};
  R.lsTable = function (s) {
    if (lsTables[s]) return lsTables[s];
    var low = [], high = [];
    for (var n = 2; n <= 8; n++) for (var pow = s + 2; pow <= 4 * s + 6; pow++) {
      var w = round(pow * n / 10);
      if (n <= 5 && w <= s * R.LOW && w >= Math.max(0.8, s * 0.3)) low.push({ pow: pow, n: n, worth: w });
      else if (w >= s * R.LS_HIGH[0] && w <= s * R.LS_HIGH[1]) high.push({ pow: pow, n: n, worth: w });
    }
    return (lsTables[s] = { low: low, high: high });
  };
  // Risks on each side of the margin are dealt mostly from their look-alikes: a long row of pips with a small
  // number, or a big number with a short row. Only a few are obvious, so neither "biggest number" nor
  // "most pips" finds the answer.
  function look(c) { var hiN = c.n >= 5, hiI = c.imp >= 7; return hiN === hiI ? "plain" : hiN ? "pips" : "impact"; }
  function draw(list, rnd) {
    var x = rnd(), cls = x < R.PLAIN ? "plain" : x < R.PLAIN + (1 - R.PLAIN) / 2 ? "pips" : "impact";
    var sub = list.filter(function (c) { return look(c) === cls; });
    return pickOne(sub.length ? sub : list, rnd);
  }

  // Every (blockers, blocked risks) pair of equal size has a value: the risks' expected hits saved plus the
  // attackers' worth. Blockers are compared by worth, so two equal cards count as one choice.
  // True when the best pair beats every other pair by the gap, and its weakest blocked risk is clearly above
  // its strongest open one (at least 1.5x, or 2 more), so no call comes down to two close risks.
  function clearCall(hand, risks) {
    var h = hand.length, k = risks.length, all = 0, minW = Infinity, groups = {}, cm, rm, i;
    hand.forEach(function (c) { all += c.worth; minW = Math.min(minW, c.worth); });
    for (cm = 0; cm < (1 << h); cm++) for (rm = 0; rm < (1 << k); rm++) {
      var v = all, ws = [], nr = 0;
      for (i = 0; i < h; i++) if (cm & (1 << i)) { v -= hand[i].worth; ws.push(hand[i].worth); }
      for (i = 0; i < k; i++) if (rm & (1 << i)) { v += risks[i].ev; nr++; }
      if (nr === ws.length) groups[ws.sort().join(",") + "|" + rm] = { v: v, rm: rm };
    }
    var vals = Object.keys(groups).map(function (key) { return groups[key]; }).sort(function (a, b) { return b.v - a.v; });
    if (vals.length > 1 && vals[0].v - vals[1].v < R.GAP * minW - 1e-9) return false;
    var lo = Infinity, hi = 0;
    for (i = 0; i < k; i++) { if (vals[0].rm & (1 << i)) lo = Math.min(lo, risks[i].ev); else hi = Math.max(hi, risks[i].ev); }
    return lo === Infinity || hi === 0 || lo >= hi * R.HIGH - 1e-9 || lo - hi >= R.RISK_GAP - 1e-9;
  }

  R.newGame = function (banks, rnd, mode, rolls) {   // banks: { risks, moves }. rolls: optional { risk, attack } roll sources (tests)
    mode = mode || R.MODES[R.DEFAULT_MODE]; rnd = rnd || Math.random; rolls = rolls || {};
    var phases = [];
    mode.plan.forEach(function (spec, i) { phases.push({ type: "turn", spec: spec }); if (mode.drafts.indexOf(i) >= 0) phases.push({ type: "draft" }); });
    return {
      mode: mode, rnd: rnd, riskRnd: rolls.risk || rnd, atkRnd: rolls.attack || rolls.risk || rnd,
      bank: banks.risks, moves: banks.moves, deck: [], sureDeck: [], boldDeck: [], drafts: shuffle(R.DRAFTS, rnd), drafted: [],
      phases: phases, pi: -1, state: "idle", turn: null, draft: null, turnNo: 0, finaleNo: 0,
      life: R.LIFE, mlife: R.RIVAL_LIFE, banked: 0, lvl: R.START_LEVEL, score: 0, luck: 0, aluck: 0, fallbacks: 0, lsBag: [],
      right: 0, graded: 0, cardsRight: 0, cardsGraded: 0, log: [], win: null, ko: null, unplayedScore: 0, events: []
    };
  };

  function nextTitle(G, deckKey, pool, used) {
    var free = function (c) { return used.indexOf(c.art) < 0; };
    if (!G[deckKey].some(free)) G[deckKey] = G[deckKey].concat(shuffle(pool, G.rnd));
    for (var i = 0; i < G[deckKey].length; i++) if (free(G[deckKey][i])) break;
    var c = G[deckKey].splice(i, 1)[0];
    used.push(c.art);
    return c;
  }
  function riskCard(G, o, used) { var t = nextTitle(G, "deck", G.bank, used); return { title: t.title, art: t.art, n: o.n, imp: o.imp, by: null }; }
  function moveCard(G, o, used, fixedTitle) {   // fixedTitle: a bank entry to use instead of drawing one
    var bold = !!o.n, t = fixedTitle || nextTitle(G, bold ? "boldDeck" : "sureDeck", G.moves.filter(function (m) { return m.bold === bold; }), used);
    var c = { title: t.title, art: t.art, pow: o.pow, on: null };
    if (bold) c.n = o.n;
    c.worth = R.worth(c);
    return c;
  }
  function copyCard(c) { var o = { title: c.title, art: c.art, pow: c.pow, worth: c.worth, drafted: true, on: null }; if (c.n) o.n = c.n; return o; }

  function dealTurn(G, spec, finale) {
    var s = R.POW[G.lvl - 1], used = [], usedMoves = [], i;
    if (spec.guided) {
      var gh = spec.guided.hand.map(function (o) {
        var c = moveCard(G, o, usedMoves, o.n ? G.moves.filter(function (m) { return m.bold; })[0] : null);
        if (o.land !== undefined) c.land = o.land;
        return c;
      });
      var gr = spec.guided.risks.map(function (o) { var c = riskCard(G, o, used); c.forced = o.hit; return c; });
      return { cards: gr, hand: gh, tier: G.lvl, fuse: 0, guided: true, finale: false, chance: gh.some(function (c) { return !!c.n; }) };
    }
    // Drafted cards take their slots first. A hand holds at most one long shot: when both drafts are long
    // shots, hands alternate between them.
    var h = spec.t, fixed = [], lsDrafted = G.drafted.filter(function (c) { return !!c.n; });
    G.drafted.forEach(function (c) { if (!c.n || c === lsDrafted[(G.turnNo + G.finaleNo) % lsDrafted.length]) fixed.push(c); });
    fixed = fixed.slice(0, h);
    var hasLS = fixed.some(function (c) { return !!c.n; });
    var addLS = !hasLS && !finale && h - fixed.length >= 1 && h >= 2 && G.rnd() < R.P_LS;
    if (addLS && !G.lsBag.length) G.lsBag = shuffle(R.LS_BAG, G.rnd);
    var lsLow = addLS && G.lsBag.shift();
    var k = spec.k; if ((hasLS || addLS) && !finale) k = Math.min(k, R.LS_MAX_RISKS);
    var lsTab = R.lsTable(s), pick = null;
    for (var guard = 0; guard < R.TRIES && !pick; guard++) {
      var hand = fixed.slice();
      if (addLS) hand.push(pickOne(lsLow ? lsTab.low : lsTab.high, G.rnd));
      while (hand.length < h) hand.push({ pow: s, worth: s });
      var ws = hand.map(function (c) { return c.worth; }).sort(function (a, b) { return a - b; });
      // W = risks worth blocking. Usually no more than the cards, sometimes one more (the weakest stays open).
      var maxW = Math.min(k, h + 1), W = Math.floor(G.rnd() * (maxW + 1));
      if (W === h + 1 && G.rnd() < 0.5) W = h;
      if (spec.pShield !== undefined) W = G.rnd() < spec.pShield ? 1 : 0;
      if (addLS && lsLow && W < 1) W = 1;               // a low long shot has a risk to block
      if (addLS && !lsLow && W > h - 1) W = h - 1;      // a high long shot has nothing that needs it
      var b = Math.min(W, h), risks = [], seen = {}, ok = true;
      var hiList = RISKS.filter(function (o) { return b && o.ev >= ws[b - 1] * R.HIGH && o.ev <= s * 3 + 2; });
      if (b && !hiList.length) continue;
      for (i = 0; i < b; i++) risks.push(draw(hiList, G.rnd));
      // open risks sit clearly below the next free card, or below the weakest blocked risk when every card blocks
      var cap = b < h ? ws[b] : Math.min.apply(null, risks.map(function (x) { return x.ev; }));
      if (W > h) {   // one more risk worth blocking than there are cards: it is clearly the weakest of them
        var extra = RISKS.filter(function (o) { return o.ev >= ws[0] * R.HIGH && o.ev <= cap * R.LOW; });
        if (!extra.length) continue;
        risks.push(draw(extra, G.rnd));
      }
      var loList = RISKS.filter(function (o) { return o.ev <= cap * R.LOW && o.ev <= Math.max(R.SKIP_EV_CAP, ws[0] * R.LOW) && o.imp <= R.SKIP_IMP_MAX; });
      if (!loList.length) continue;
      while (risks.length < k) risks.push(draw(loList, G.rnd));
      risks.forEach(function (x) { var key = x.n + "x" + x.imp; if (seen[key]) ok = false; seen[key] = 1; });
      if (!ok || !clearCall(hand, risks)) continue;
      pick = { hand: hand, risks: shuffle(risks, G.rnd) };
    }
    if (!pick) {   // never expected: every card attacks and every risk is tiny
      G.fallbacks++;
      var fh = fixed.slice(); while (fh.length < h) fh.push({ pow: s, worth: s });
      var fr = []; for (i = 0; i < k; i++) fr.push(RISKS[i]);
      pick = { hand: fh, risks: fr };
    }
    var cards = pick.risks.map(function (o) { return riskCard(G, o, used); });
    pick.hand.forEach(function (c) { if (c.drafted) usedMoves.push(c.art); });
    var handOut = shuffle(pick.hand, G.rnd).map(function (c) { return c.drafted ? copyCard(c) : moveCard(G, c, usedMoves); });
    var chance = handOut.some(function (c) { return !!c.n; });
    return { cards: cards, hand: handOut, tier: G.lvl, fuse: (finale ? spec.fuse : R.FUSE[cards.length]) + (chance ? R.LS_FUSE : 0), guided: false, finale: !!finale, chance: chance };
  }

  function makeDraft(G, d) {
    var used = G.drafted.map(function (c) { return c.art; }), D = { sure: moveCard(G, { pow: d.sure }, used), chance: moveCard(G, { pow: d.pow, n: d.n }, used) };
    D.sure.drafted = D.chance.drafted = true;
    return D;
  }

  // Moves to the next phase and sets G.state to "turn", "draft" or "over".
  R.advance = function (G) {
    if (G.state === "over") return;
    if (G.life <= 0) return end(G, false);
    if (G.turn && G.turn.finale && G.mlife <= 0) return end(G, true, "finale");
    if (G.turn && !G.turn.finale && R.reserve(G) <= 0) return end(G, true, "early");
    G.pi++;
    var ph = G.phases[G.pi];
    if (!ph) {
      var m = G.mode;
      if (m.type === "death" && G.finaleNo === 0 && G.mlife > R.FLOOR) ph = { type: "turn", spec: m.loop };
      else if (G.finaleNo < m.finale.turns || m.type === "death") ph = { type: "finale" };
      else return end(G, G.life > G.mlife);
    }
    G.draft = null; G.turn = null;
    if (ph.type === "draft") {
      var d = G.drafts.shift(); G.drafts.push(d);
      G.draft = makeDraft(G, d); G.state = "draft";
      G.events.push({ type: "draft", draft: G.draft });
    } else if (ph.type === "finale") {
      if (G.finaleNo === 0) {
        var was = G.mlife; G.mlife += R.reserve(G);
        G.events.push({ type: "finale", gained: G.mlife - was, banked: G.banked, mlife: G.mlife });
      }
      G.finaleNo++; G.turn = dealTurn(G, G.mode.finale, true); G.state = "turn";
      G.events.push({ type: "deal", turn: G.turn, finaleNo: G.finaleNo });
    } else {
      G.turnNo++; G.turn = dealTurn(G, ph.spec, false); G.state = "turn";
      G.events.push({ type: "deal", turn: G.turn, turnNo: G.turnNo });
    }
  };
  // ko: "early" | "finale" | undefined. A knockout also pays every decision it left unplayed, as if made right:
  // each remaining plan or finale turn as a clean turn at the current tier (no tier climb), each remaining
  // draft as a right pick. These add score only, never graded decisions.
  function end(G, win, ko) {
    G.state = "over"; G.win = win; G.ko = ko || null;
    if (ko && G.mode.type === "turns") {
      var S = R.SCORE, bonus = 0, i;
      for (i = G.pi + 1; i < G.phases.length; i++) bonus += G.phases[i].type === "draft" ? S.pick : (S.clean + S.card * G.phases[i].spec.t) * G.lvl;
      for (i = G.finaleNo; i < G.mode.finale.turns; i++) bonus += (S.clean + S.card * G.mode.finale.t) * G.lvl;
      G.unplayedScore = bonus; G.score += bonus;
    }
    if (win) G.score += R.SCORE.win + Math.max(0, G.life) * R.SCORE.life;
    G.events.push({ type: "over", win: win, ko: G.ko, score: G.score });
  }

  // Sends hand card c to block risk r, or back to attacking when r is null. A risk takes one blocker: a card
  // sent to a risk that already has one sends that one back to attacking.
  R.assign = function (G, c, r) {
    var T = G.turn, card = T && T.hand[c];
    if (G.state !== "turn" || !card || (r !== null && !T.cards[r])) return false;
    if (card.on !== null) T.cards[card.on].by = null;
    card.on = null;
    if (r !== null) {
      if (T.cards[r].by !== null) T.hand[T.cards[r].by].on = null;
      T.cards[r].by = c; card.on = r;
    }
    return true;
  };

  // What is left of the rival's last-stand reserve.
  R.reserve = function (G) { return Math.max(0, R.LAST_STAND - G.banked); };
  // Damage that would knock him out now: in the finale his life; before it, down to the floor plus the reserve.
  R.toKnockout = function (G, finale) { return finale ? G.mlife : G.mlife - R.FLOOR + R.reserve(G); };

  // The right call: { cards, risks, graded, reason, exposure, finish }.
  //   cards[i] = "block" | "attack", risks[i] = true (blocked) | false (open); all null when the turn is not
  //   graded (guided turns keep the taught roles but are never graded).
  //   reason: null (graded), "guided", "finale-longshot", "knockout-longshot", "kill-risk" or "open-risks".
  //   exposure: summed cost of the risks the expected-value call leaves open, on every turn.
  //   finish: the knockout distance when the sure cards alone knock him out (any assignment whose sure
  //   attackers still reach it is right), otherwise null.
  // Equal cards and equal risks are matched to the current assignment, so swapping two identical sure cards
  // is never marked wrong. Whether a turn is graded never depends on the assignment. banked (required): G.banked.
  R.grade = function (T, life, mlife, banked) {
    if (banked === undefined) throw new Error("R.grade(T, life, mlife, banked): banked is required; pass G.banked");
    var wc = T.hand.map(function () { return null; }), wr = T.cards.map(function () { return null; });
    var sure = 0, pow = 0, ko = R.toKnockout({ mlife: mlife, banked: banked }, T.finale);
    T.hand.forEach(function (c) { pow += c.pow; if (!c.n) sure += c.pow; });
    var rs = T.cards.map(function (c, i) { return { i: i, v: R.ev(c), on: c.by !== null ? 1 : 0, imp: c.imp }; }).sort(function (a, b) { return b.v - a.v || b.on - a.on || a.i - b.i; });
    var cs = T.hand.map(function (c, i) { return { i: i, v: c.worth, on: c.on !== null ? 1 : 0 }; }).sort(function (a, b) { return a.v - b.v || b.on - a.on || a.i - b.i; });
    var b = 0; while (b < rs.length && b < cs.length && rs[b].v > cs[b].v + 1e-9) b++;
    // Must not depend on the assignment, so ties are broken toward the larger open cost.
    var open = 0;
    rs.slice().sort(function (x, y) { return y.v - x.v || x.imp - y.imp; }).forEach(function (o, j) { if (j >= b) open += o.imp; });
    function out(graded, reason) {
      if (graded || reason === "guided") { cs.forEach(function (o, j) { wc[o.i] = j < b ? "block" : "attack"; }); rs.forEach(function (o, j) { wr[o.i] = j < b; }); }
      return { cards: wc, risks: wr, graded: graded, reason: reason, exposure: open, finish: null };
    }
    if (T.guided) return out(false, "guided");
    // the sure cards alone knock him out: attack (attacks land before any risk flips)
    if (sure >= ko) return { cards: T.hand.map(function () { return "attack"; }), risks: T.cards.map(function () { return false; }), graded: true, reason: null, exposure: open, finish: ko };
    // a long shot that could land the knockout is never a bad call (every finale long shot, and before the
    // finale one whose landing would empty the reserve)
    if (T.chance && (T.finale || pow >= ko)) return out(false, T.finale ? "finale-longshot" : "knockout-longshot");
    if (T.cards.some(function (c) { return c.imp >= life; })) return out(false, "kill-risk");   // a hit would end the duel
    if (open >= life) return out(false, "open-risks");                                         // the open risks could end it together
    return out(true, null);
  };

  function roll(G, key, src, p, forced) {
    if (forced !== undefined) return forced;
    var hit = src() < p;
    if (hit && G[key] + (1 - p) > R.LUCK_BAND) hit = false;
    else if (!hit && G[key] - p < -R.LUCK_BAND) hit = true;
    G[key] += (hit ? 1 : 0) - p;
    return hit;
  }
  // Damage scores up to the knockout; past the floor it comes off the reserve. An early knockout also scores
  // the floor point, so both kinds of knockout score the same damage total (life + reserve).
  function hurt(G, dmg, finale) {
    var ko = R.toKnockout(G, finale), counts = ko <= 0 ? 0 : dmg >= ko ? ko + (finale ? 0 : R.FLOOR) : dmg, before = G.mlife;
    G.mlife = Math.max(finale ? 0 : R.FLOOR, G.mlife - dmg);
    if (!finale) G.banked = Math.min(R.LAST_STAND, G.banked + dmg - (before - G.mlife));
    G.score += counts * R.SCORE.strike;
  }

  // Resolves the current turn: attacks first, then the risks flip. timedOut = the fuse ran out: cards
  // left in hand attack, but the turn is not counted as a clean one and does not move the tier.
  R.resolve = function (G, timedOut) {
    if (G.state !== "turn") return null;
    var T = G.turn, g = R.grade(T, G.life, G.mlife, G.banked), S = R.SCORE, lvl = G.lvl;
    G.state = "resolving";
    T.hand.forEach(function (c, i) {
      if (c.on !== null) return;
      c.landed = c.n ? roll(G, "aluck", G.atkRnd, c.n / 10, c.land) : true;
      if (c.landed) hurt(G, c.pow, T.finale);
      G.events.push({ type: "attack", i: i, landed: c.landed, chance: !!c.n, dmg: c.landed ? c.pow : 0, mlife: G.mlife, banked: G.banked, reserve: R.reserve(G) });
    });
    var dead = T.finale ? G.mlife <= 0 : R.reserve(G) <= 0, clean = true;
    T.cards.forEach(function (c, i) {
      if (dead || G.life <= 0) return;
      c.hit = roll(G, "luck", G.riskRnd, c.n / 10, c.forced);
      if (c.hit && c.by === null) G.life = Math.max(0, G.life - c.imp);
      G.events.push({ type: "flip", i: i, hit: c.hit, blocked: c.hit && c.by !== null, by: c.by, imp: c.imp, life: G.life });
    });
    // On a knockout by the sure cards, a spare card blocking is not wrong as long as the sure attackers still
    // reach the knockout.
    var sureAtk = 0; T.hand.forEach(function (c) { if (c.on === null && !c.n) sureAtk += c.pow; });
    var finished = g.finish !== null && sureAtk >= g.finish;
    T.hand.forEach(function (c, i) {
      c.want = g.cards[i];
      c.ok = c.want === null ? null : finished ? true : c.want === "attack" ? c.on === null : c.on !== null && g.risks[c.on] === true;
      if (c.ok === false) clean = false;
    });
    T.cards.forEach(function (c, i) {
      c.want = g.risks[i]; c.ok = c.want === null ? null : finished ? true : c.want === (c.by !== null);
      if (c.ok === false) clean = false;
    });
    var counts = !T.guided && g.graded, quiet = T.guided || timedOut;
    if (counts) {
      G.graded++; G.cardsGraded += T.hand.length;
      T.hand.forEach(function (c) { if (c.ok && !timedOut) { G.cardsRight++; G.score += S.card * lvl; } });
      if (clean && !timedOut) { G.right++; G.score += S.clean * lvl; }
    }
    T.hand.forEach(function (c) { G.log.push({ kind: "move", title: c.title, art: c.art, pow: c.pow, n: c.n, worth: c.worth, drafted: !!c.drafted, on: c.on, landed: c.landed, ok: quiet ? null : c.ok, want: c.want, tier: lvl }); });
    T.cards.forEach(function (c) { G.log.push({ kind: "risk", title: c.title, art: c.art, n: c.n, imp: c.imp, by: c.by, hit: c.hit, ok: quiet ? null : c.ok, want: c.want, tier: lvl }); });
    var was = G.lvl;
    if (counts && !timedOut && !T.finale) G.lvl = Math.max(1, Math.min(R.MAX_LEVEL, G.lvl + (clean ? 1 : -1)));
    G.events.push({ type: "calls", hand: T.hand, cards: T.cards, clean: clean, graded: counts, reason: g.reason, timedOut: !!timedOut, guided: T.guided, lvl: G.lvl, was: was });
    return { clean: clean, graded: counts, lvl: G.lvl, was: was };
  };

  // Draft. choice: "sure" or "chance". The chosen card joins every later hand.
  R.draftWant = function (D) { return D.chance.worth > D.sure.worth ? "chance" : "sure"; };
  R.choose = function (G, choice) {
    if (G.state !== "draft" || !G.draft[choice]) return null;
    var D = G.draft, want = R.draftWant(D), ok = want === choice;
    G.drafted.push(D[choice]);
    G.graded++; if (ok) { G.right++; G.score += R.SCORE.pick; }
    G.state = "resolving";
    G.events.push({ type: "drafted", choice: choice, card: D[choice], ok: ok, want: want });
    return { ok: ok, want: want };
  };

  // Up to three calls worth showing afterward: bad calls first, then good calls that broke badly
  // (a risk rightly left open that hit, or a long shot rightly sent to attack that whiffed).
  R.debrief = function (G) {
    var out = [];
    G.log.forEach(function (c) {
      if (c.ok !== false) return;
      var lucky = c.kind === "risk" ? (c.by === null ? !c.hit : true) : (c.on === null && c.n && c.landed);
      out.push({ c: c, kind: lucky ? "lucky" : "bad" });
    });
    G.log.forEach(function (c) {
      if (c.ok === true && (c.kind === "risk" ? c.hit && c.by === null : c.on === null && c.n && !c.landed)) out.push({ c: c, kind: "unlucky" });
    });
    return out.slice(0, 3);
  };

  return R;
})();
if (typeof module !== "undefined") module.exports = { LORules: LORules };
