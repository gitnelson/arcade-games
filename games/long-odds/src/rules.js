// Long Odds rules. No DOM, no audio, no timers: the UI and the Node bot simulation both drive this.
// The game pushes what happened onto G.events; the caller drains that list to draw effects and play sounds.
//
// A turn: the rival plays risk cards (n = times in the last 10 it happened, imp = life lost if it hits).
// The player has tokens. A token on a card shields it; every token held back strikes the rival.
// The right call puts tokens where they are worth most: shield a card only when its expected hit
// (n * imp / 10) beats the strike value. The dealer only deals cards with a wide margin either side.
var LORules = (function () {
  "use strict";
  var R = {
    // A mode is plain data. To make the duel run to the death, set DEFAULT_MODE to "death".
    //   plan     one entry per turn: k cards, t tokens. "guided" turns teach one move and are not graded.
    //   picks    a gamble pick follows the plan turns at these indexes.
    //   loop     death mode only: after the plan, repeat this turn until the rival is on the floor.
    //   finale   quick mini-turns with one token. pShield is the chance a mini-turn holds a card worth
    //            shielding. In death mode they repeat until one side is out.
    MODES: {
      turns: { type: "turns", picks: [3, 5], finale: { turns: 3, fuse: 7, k: 1, t: 1, pShield: 0.34 },
        plan: [{ guided: { n: 9, imp: 8, hit: true } }, { guided: { n: 1, imp: 4, hit: false } },
               { k: 2, t: 1 }, { k: 2, t: 2 }, { k: 3, t: 2 }, { k: 3, t: 2 }, { k: 3, t: 3 }, { k: 4, t: 3 }] },
      death: { type: "death", picks: [3, 5], finale: { turns: 3, fuse: 9, k: 2, t: 1, pShield: 0.34 }, loop: { k: 4, t: 3 },
        plan: [{ guided: { n: 9, imp: 8, hit: true } }, { guided: { n: 1, imp: 4, hit: false } },
               { k: 2, t: 1 }, { k: 2, t: 2 }, { k: 3, t: 2 }, { k: 3, t: 2 }, { k: 3, t: 3 }, { k: 4, t: 3 }] }
    },
    DEFAULT_MODE: "turns",
    LIFE: 30,              // both sides start equal, so 1 damage = 1 life either way
    FLOOR: 1,              // the rival cannot drop below this before the finale, so the finale always plays
    LAST_STAND: 8,         // the rival enters the finale with at least this much
    START_LEVEL: 2, MAX_LEVEL: 5,   // strike value = ladder level
    FUSE: [0, 0, 12, 15, 18],       // seconds to decide, by number of cards. Guided turns have none.
    SKIP_MAX: 0.6, SHIELD_MIN: 1.5, // a card is dealt only if its expected hit is <= 0.6x or >= 1.5x the strike
    PLAIN: 0.12,           // share of dealt cards that are obvious rather than look-alikes
    SKIP_EV_CAP: 2.4,      // and never more than this, so letting a card ride stays cheap at high strike values
    GAP: 2,                // when more cards deserve a shield than there are tokens, the weakest is this far behind
    LUCK_BAND: 2.5,        // flips are independent rolls; a roll that would push the run's luck past this is turned
    PICK_UNGRADED_LIFE: 10,// a heal pick at or below this life accepts either answer
    SCORE: { card: 50, clean: 300, strike: 20, pick: 400, win: 2500, life: 50 },
    RANKS: [{ min: 14000, name: "Odds Master" }, { min: 10000, name: "Sharp Read" }, { min: 6500, name: "Steady Hand" }, { min: 3500, name: "Hedger" }, { min: 0, name: "Long Shot" }],
    // Rank needs both halves: score sets it, the share of clean decisions caps it.
    RANK_CAP: [0.9, 0.8, 0.55, 0.3, 0],
    // Gamble picks: a sure gain against a chancy bigger one. kind "heal" restores life, "hit" damages the rival.
    PICKS: [
      { kind: "heal", sure: 2, n: 5, big: 7 }, { kind: "heal", sure: 4, n: 3, big: 8 },
      { kind: "heal", sure: 3, n: 8, big: 6 }, { kind: "heal", sure: 5, n: 2, big: 12 },
      { kind: "hit", sure: 3, n: 4, big: 12 }, { kind: "hit", sure: 5, n: 3, big: 10 },
      { kind: "hit", sure: 2, n: 7, big: 5 }, { kind: "hit", sure: 6, n: 2, big: 14 }
    ]
  };

  R.rankIndex = function (score) { for (var i = 0; i < R.RANKS.length; i++) if (score >= R.RANKS[i].min) return i; return R.RANKS.length - 1; };
  R.capIndex = function (right, total) { var s = total ? right / total : 0; for (var i = 0; i < R.RANK_CAP.length; i++) if (s >= R.RANK_CAP[i]) return i; return R.RANK_CAP.length - 1; };
  R.rank = function (score, right, total) {
    var byScore = R.rankIndex(score), byCalls = R.capIndex(right, total), i = Math.max(byScore, byCalls);
    return { name: R.RANKS[i].name, earned: R.RANKS[byScore].name, capped: byCalls > byScore };
  };

  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pickOne(a, rnd) { return a[Math.floor(rnd() * a.length)]; }

  // Every (n, imp) the dealer may use at a strike value, split into the two sides of the margin.
  var tables = {};
  R.table = function (s) {
    if (tables[s]) return tables[s];
    var skip = [], shield = [];
    for (var n = 1; n <= 9; n++) for (var imp = 2; imp <= 14; imp++) {
      var ev = n * imp / 10;
      if (ev <= Math.min(s * R.SKIP_MAX, R.SKIP_EV_CAP)) skip.push({ n: n, imp: imp, ev: ev });
      else if (ev >= s * R.SHIELD_MIN && ev <= s * 3 + 2) shield.push({ n: n, imp: imp, ev: ev });
    }
    return (tables[s] = { skip: skip, shield: shield });
  };
  // Each side of the margin is dealt mostly from its look-alikes: a long row of pips with a small number,
  // or a big number with a short row. Only a few cards are obvious (both high, or both low), so neither
  // "biggest number" nor "most pips" finds the answer.
  function look(c) { var hiN = c.n >= 5, hiI = c.imp >= 7; return hiN === hiI ? "plain" : hiN ? "pips" : "impact"; }
  function draw(list, rnd) {
    var x = rnd(), cls = x < R.PLAIN ? "plain" : x < R.PLAIN + (1 - R.PLAIN) / 2 ? "pips" : "impact";
    var sub = list.filter(function (c) { return look(c) === cls; });
    return pickOne(sub.length ? sub : list, rnd);
  }

  R.newGame = function (bank, rnd, mode, flipRnd) {   // flipRnd: optional separate source for hit rolls (tests)
    mode = mode || R.MODES[R.DEFAULT_MODE]; rnd = rnd || Math.random;
    var phases = [];
    mode.plan.forEach(function (spec, i) { phases.push({ type: "turn", spec: spec }); if (mode.picks.indexOf(i) >= 0) phases.push({ type: "pick" }); });
    return {
      mode: mode, rnd: rnd, flipRnd: flipRnd || rnd, bank: bank, deck: [], picks: shuffle(R.PICKS, rnd), phases: phases, pi: -1,
      state: "idle", turn: null, pick: null, turnNo: 0, finaleNo: 0,
      life: R.LIFE, mlife: R.LIFE, lvl: R.START_LEVEL, score: 0, luck: 0,
      right: 0, graded: 0, cardsRight: 0, cardsGraded: 0, log: [], win: null, events: []
    };
  };

  function title(G, used) {
    for (var guard = 0; guard < 40; guard++) {
      if (!G.deck.length) G.deck = shuffle(G.bank, G.rnd);
      var c = G.deck.shift(); if (used.indexOf(c.art) < 0) return c;
      G.deck.push(c);
    }
    return G.deck.shift();
  }

  function dealTurn(G, spec, finale) {
    var s = G.lvl, cards = [], used = [], i, c, t;
    if (spec.guided) {
      c = title(G, used);
      cards.push({ title: c.title, art: c.art, n: spec.guided.n, imp: spec.guided.imp, sh: false, forced: spec.guided.hit });
      return { cards: cards, tokens: 1, strike: s, fuse: 0, guided: true, finale: false };
    }
    var tab = R.table(s), k = spec.k, tok = spec.t, picks = null;
    for (var guard = 0; guard < 60 && !picks; guard++) {
      // how many cards deserve a shield: usually no more than the tokens, sometimes one more
      var maxW = Math.min(k, tok + 1), w = Math.floor(G.rnd() * (maxW + 1)), list = [], seen = {};
      if (w === tok + 1 && G.rnd() < 0.5) w = tok;
      if (spec.pShield !== undefined) w = G.rnd() < spec.pShield ? 1 : 0;
      // one more shield-worthy card than tokens: one clearly weaker card, the rest clearly stronger
      var weak = null, strong = tab.shield;
      if (w > tok) {
        weak = draw(tab.shield, G.rnd);
        strong = tab.shield.filter(function (c) { return c.ev >= weak.ev + R.GAP; });
        if (!strong.length) continue;
      }
      for (i = 0; i < k; i++) {
        var o = i < w ? (weak && i === 0 ? weak : draw(strong, G.rnd)) : draw(tab.skip, G.rnd), key = o.n + "x" + o.imp;
        if (seen[key]) { list = null; break; } seen[key] = 1; list.push(o);
      }
      if (!list) continue;
      if (w > tok) { var evs = list.slice(0, w).map(function (x) { return x.ev; }).sort(function (a, b) { return b - a; }); if (evs[tok - 1] - evs[tok] < R.GAP) continue; }
      picks = shuffle(list, G.rnd);
    }
    if (!picks) picks = shuffle([pickOne(tab.shield, G.rnd)].concat(tab.skip.slice(0, k - 1)), G.rnd);
    for (i = 0; i < k; i++) { t = title(G, used); used.push(t.art); cards.push({ title: t.title, art: t.art, n: picks[i].n, imp: picks[i].imp, sh: false }); }
    return { cards: cards, tokens: tok, strike: s, fuse: finale ? spec.fuse : R.FUSE[k], guided: false, finale: !!finale };
  }

  // Moves to the next phase and sets G.state to "turn", "pick" or "over".
  R.advance = function (G) {
    if (G.state === "over") return;
    if (G.life <= 0) return end(G, false);
    if (G.turn && G.turn.finale && G.mlife <= 0) return end(G, true);
    G.pi++;
    var ph = G.phases[G.pi];
    if (!ph) {
      var m = G.mode;
      if (m.type === "death" && G.finaleNo === 0 && G.mlife > R.FLOOR) ph = { type: "turn", spec: m.loop };
      else if (G.finaleNo < m.finale.turns || m.type === "death") ph = { type: "finale" };
      else return end(G, G.life > G.mlife);
    }
    G.pick = null; G.turn = null;
    if (ph.type === "pick") {
      G.pick = G.picks.shift(); G.picks.push(G.pick); G.state = "pick";
      G.events.push({ type: "pick", pick: G.pick });
    } else if (ph.type === "finale") {
      if (G.finaleNo === 0) { var up = Math.max(0, R.LAST_STAND - G.mlife); G.mlife += up; G.events.push({ type: "finale", gained: up, mlife: G.mlife }); }
      G.finaleNo++; G.turn = dealTurn(G, G.mode.finale, true); G.state = "turn";
      G.events.push({ type: "deal", turn: G.turn, finaleNo: G.finaleNo });
    } else {
      G.turnNo++; G.turn = dealTurn(G, ph.spec, false); G.state = "turn";
      G.events.push({ type: "deal", turn: G.turn, turnNo: G.turnNo });
    }
  };
  function end(G, win) {
    G.state = "over"; G.win = win;
    if (win) G.score += R.SCORE.win + Math.max(0, G.life) * R.SCORE.life;
    G.events.push({ type: "over", win: win, score: G.score });
  }

  R.free = function (G) { var T = G.turn, n = 0; for (var i = 0; i < T.cards.length; i++) if (T.cards[i].sh) n++; return T.tokens - n; };
  R.toggle = function (G, i) {
    var c = G.turn && G.turn.cards[i]; if (G.state !== "turn" || !c) return false;
    if (!c.sh && R.free(G) <= 0) return false;
    c.sh = !c.sh; return true;
  };

  // The right call for each card: true = shield, false = leave it, null = either answer is accepted.
  R.grade = function (T, life, mlife) {
    var order = T.cards.map(function (c, i) { return { i: i, ev: c.n * c.imp / 10 }; }).sort(function (a, b) { return b.ev - a.ev; });
    var want = T.cards.map(function () { return false; }), left = T.tokens;
    order.forEach(function (o) { if (left > 0 && o.ev > T.strike) { want[o.i] = true; left--; } });
    if (T.finale && T.strike >= mlife) want = want.map(function () { return false; });   // a strike ends it
    T.cards.forEach(function (c, i) { if (c.imp >= life) want[i] = null; });               // a hit would end it: no wrong answer
    return want;
  };

  function flip(G, c) {
    if (c.forced !== undefined) return c.forced;
    var p = c.n / 10, hit = G.flipRnd() < p;
    if (hit && G.luck + (1 - p) > R.LUCK_BAND) hit = false;
    else if (!hit && G.luck - p < -R.LUCK_BAND) hit = true;
    G.luck += (hit ? 1 : 0) - p;
    return hit;
  }

  // Resolves the current turn. timedOut = the fuse ran out: tokens not placed still strike, but the turn
  // is not counted as a clean one and does not move the ladder.
  R.resolve = function (G, timedOut) {
    if (G.state !== "turn") return null;
    var T = G.turn, want = R.grade(T, G.life, G.mlife), held = R.free(G), i, S = R.SCORE, lvl = G.lvl;
    G.state = "resolving";
    for (i = 0; i < held; i++) {
      var before = G.mlife; G.mlife = Math.max(T.finale ? 0 : R.FLOOR, G.mlife - T.strike);
      G.score += (before - G.mlife) * S.strike;
      G.events.push({ type: "strike", dmg: T.strike, mlife: G.mlife });
    }
    var dead = T.finale && G.mlife <= 0, clean = true, anyGraded = false;
    T.cards.forEach(function (c, idx) {
      if (!dead && G.life > 0) {
        c.hit = flip(G, c);
        if (c.hit && !c.sh) G.life = Math.max(0, G.life - c.imp);
        G.events.push({ type: "flip", i: idx, hit: c.hit, blocked: c.hit && c.sh, imp: c.imp, life: G.life });
      }
      c.want = want[idx]; c.ok = want[idx] === null ? null : want[idx] === c.sh;
      if (c.ok === false) clean = false;
      if (c.ok !== null) anyGraded = true;
    });
    var counts = !T.guided && anyGraded;
    if (counts) {
      G.graded++; G.cardsGraded += T.cards.length;
      T.cards.forEach(function (c) { if (c.ok !== false && !timedOut) { G.cardsRight++; G.score += S.card * lvl; } });
      if (clean && !timedOut) { G.right++; G.score += S.clean * lvl; }
    }
    T.cards.forEach(function (c) { G.log.push({ title: c.title, art: c.art, n: c.n, imp: c.imp, sh: c.sh, hit: c.hit, ok: T.guided || timedOut ? null : c.ok, want: c.want, strike: T.strike }); });
    var was = G.lvl;
    if (counts && !timedOut && !T.finale) G.lvl = Math.max(1, Math.min(R.MAX_LEVEL, G.lvl + (clean ? 1 : -1)));
    G.events.push({ type: "calls", cards: T.cards, clean: clean, timedOut: !!timedOut, guided: T.guided, lvl: G.lvl, was: was });
    return { clean: clean, lvl: G.lvl, was: was };
  };

  // Gamble pick. choice: "sure" or "chance".
  R.pickWant = function (p, life) { if (p.kind === "heal" && life <= R.PICK_UNGRADED_LIFE) return null; return p.n * p.big / 10 > p.sure ? "chance" : "sure"; };
  R.choose = function (G, choice) {
    if (G.state !== "pick") return null;
    var p = G.pick, want = R.pickWant(p, G.life), amt = p.sure, won = true;
    if (choice === "chance") { won = G.rnd() < p.n / 10; amt = won ? p.big : 0; }
    if (p.kind === "heal") G.life = Math.min(R.LIFE, G.life + amt);
    else { var before = G.mlife; G.mlife = Math.max(R.FLOOR, G.mlife - amt); G.score += (before - G.mlife) * R.SCORE.strike; }
    var ok = want === null ? null : want === choice;
    if (ok !== null) { G.graded++; if (ok) { G.right++; G.score += R.SCORE.pick; } }
    G.state = "resolving";
    G.events.push({ type: "picked", pick: p, choice: choice, won: won, amt: amt, ok: ok, want: want, life: G.life, mlife: G.mlife });
    return { ok: ok, won: won, amt: amt };
  };

  // Up to three calls worth showing afterward: bad calls first, then good calls that broke badly.
  R.debrief = function (G) {
    var out = [];
    G.log.forEach(function (c) { if (c.ok === false) out.push({ c: c, kind: (c.hit && !c.sh) ? "bad" : (c.want && !c.hit) || (!c.want) ? "lucky" : "bad" }); });
    G.log.forEach(function (c) { if (c.ok === true && c.hit && !c.sh) out.push({ c: c, kind: "unlucky" }); });
    return out.slice(0, 3);
  };

  return R;
})();
if (typeof module !== "undefined") module.exports = { LORules: LORules };
