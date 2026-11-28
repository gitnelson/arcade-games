// Flag Rush rules. No DOM, no audio, no timers: the UI and the Node bot simulation both drive this.
// Distances are in arena units (0 = scanner, 1 = wall). The game pushes what happened onto G.events;
// the caller drains that list to draw effects and play sounds.
var FRRules = (function () {
  "use strict";
  var R = {
    // A mode is plain data so another can be added without touching the loop.
    // "lives" is a hook for a later endless mode: set lives and waves: Infinity.
    // finale: the boss after the last record. Its weak point hops between lanes; a shot that covers the
    // weak lane does damage equal to weapon level (double when aimed straight at it), so the calls
    // made during the run decide whether it can be beaten in time. Set finale: null to skip it.
    MODES: { clock: { type: "clock", seconds: 60, waves: 8, finale: { seconds: 12, hp: 240, hop: 0.85, cool: 0.16, bonus: 4000, perSec: 250, outro: 1.5 } } },
    BLOCK: 4,              // cards per pattern before the pattern changes
    LOCK: 0.7,             // seconds a new card ignores input, so a wave reflex cannot answer it
    JAM: 0.33,             // seconds the weapon locks after firing at an empty lane
    CHAIN_CAP: 20,         // each unbroken kill adds to the next kill, up to this many
    WHY_HOLD: 2.4,         // seconds a wrong card stays up showing why
    START_LEVEL: 2, MAX_LEVEL: 5,
    KILL: 10, CARD: 150, BREACH: 50, WRONG_SPAWN: 6,
    BREACH_R: 0.09,
    WEAPONS: [null, "Pulse", "Double pulse", "Lane beam", "Cross beam", "Overdrive"],
    RANKS: [{ min: 36000, name: "Flag Master" }, { min: 31000, name: "Flag Hunter" }, { min: 22000, name: "Sharp Eye" }, { min: 12000, name: "Spotter" }, { min: 0, name: "Rookie Scanner" }]
  };
  // Rank needs both halves. Score sets the rank your play earned; the share of records called right
  // caps it, so strong shooting alone cannot buy a top rank. RANK_CAP[i] = share needed for RANKS[i].
  R.RANK_CAP = [0.99, 0.85, 0.6, 0.35, 0];   // 8 of 8, 7 of 8, 5 of 8, 3 of 8
  R.rankIndex = function (score) { for (var i = 0; i < R.RANKS.length; i++) if (score >= R.RANKS[i].min) return i; return R.RANKS.length - 1; };
  R.capIndex = function (right, total) { var s = total ? right / total : 0; for (var i = 0; i < R.RANK_CAP.length; i++) if (s >= R.RANK_CAP[i]) return i; return R.RANK_CAP.length - 1; };
  // Returns { name, earned, capped }: earned is what the score alone would give.
  R.rank = function (score, right, total) {
    var byScore = R.rankIndex(score), byCalls = R.capIndex(right, total), i = Math.max(byScore, byCalls);
    return { name: R.RANKS[i].name, earned: R.RANKS[byScore].name, capped: byCalls > byScore };
  };

  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  R.newGame = function (patterns, rnd, mode) {
    mode = mode || R.MODES.clock;
    return {
      mode: mode, rnd: rnd || Math.random, patterns: patterns, order: shuffle(patterns.map(function (_, i) { return i; }), rnd || Math.random),
      state: "wave", t: mode.seconds, wave: 0, waveT: 0, waveLen: mode.seconds / mode.waves, spawnT: 0.4,
      en: [], nextId: 1, lvl: R.START_LEVEL, score: 0, chain: 0, bestChain: 0, jam: 0,
      card: null, pattern: null, lockT: 0, whyT: 0, topics: [], lastAns: [],
      boss: null, bossDown: null, cool: 0, outroT: 0, right: 0, answered: 0, kills: 0, breaches: 0, missed: [], lastSec: mode.seconds, events: []
    };
  };

  // One card per wave. Patterns change every BLOCK cards; within a pattern each topic is used once,
  // the flag/near-miss side is a coin flip, and the same answer never comes three times running.
  function deal(G) {
    var pi = G.order[Math.floor(G.wave / R.BLOCK) % G.order.length], p = G.patterns[pi];
    if (G.wave % R.BLOCK === 0 || !G.topics.length) { G.topics = []; for (var i = 0; i < p.cards.length / 2; i++) G.topics.push(i); G.topics = shuffle(G.topics, G.rnd); }
    var topic = G.topics.shift(), want = G.rnd() < 0.5, n = G.lastAns.length;
    if (n >= 2 && G.lastAns[n - 1] === G.lastAns[n - 2]) want = !G.lastAns[n - 1];
    G.lastAns.push(want); G.pattern = p;
    return p.cards[topic * 2 + (want ? 0 : 1)];
  }

  function spawn(G, n) {
    for (var i = 0; i < n; i++) G.en.push({ id: G.nextId++, d: Math.floor(G.rnd() * 4), r: 1 + G.rnd() * 0.15, v: 0.26 + Math.min(G.wave, 12) * 0.018 + G.rnd() * 0.08, type: Math.floor(G.rnd() * 4) });
  }

  // Which lanes a shot in direction d covers, by weapon level.
  R.lanes = function (lvl, d) { return lvl >= 5 ? [0, 1, 2, 3] : lvl === 4 ? [d, (d + 2) % 4] : [d]; };

  function fireBoss(G, d) {
    var B = G.boss, F = G.mode.finale;
    if (G.jam > 0 || G.cool > 0) return false;
    G.cool = F.cool;
    var lanes = R.lanes(G.lvl, d);
    if (lanes.indexOf(B.weak) < 0) { G.jam = R.JAM; G.chain = 0; G.events.push({ e: "jam", d: d }); return true; }
    var direct = d === B.weak, dmg = G.lvl * (direct ? 2 : 1), pts = dmg * R.KILL;
    B.hp = Math.max(0, B.hp - dmg); G.score += pts; G.chain++; G.bestChain = Math.max(G.bestChain, G.chain);
    G.events.push({ e: "fire", d: d, lanes: lanes, lvl: G.lvl, n: 0 });
    G.events.push({ e: "hit", d: B.weak, dmg: dmg, direct: direct, pts: pts, hp: B.hp });
    if (B.hp <= 0) {
      var bonus = F.bonus + Math.ceil(B.t) * F.perSec; G.score += bonus; G.bossDown = true;
      G.events.push({ e: "bosskill", bonus: bonus }); G.state = "outro"; G.outroT = F.outro;
    }
    return true;
  }

  R.fire = function (G, d) {
    if (G.state === "finale") return fireBoss(G, d);
    if (G.state !== "wave" || G.jam > 0) return false;
    var lanes = R.lanes(G.lvl, d), killed = [];
    lanes.forEach(function (ln) {
      var inLane = G.en.filter(function (e) { return e.d === ln; }).sort(function (a, b) { return a.r - b.r; });
      var take = G.lvl >= 3 ? inLane.length : Math.min(inLane.length, G.lvl);
      for (var i = 0; i < take; i++) killed.push(inLane[i]);
    });
    if (!killed.length) { G.jam = R.JAM; G.chain = 0; G.events.push({ e: "jam", d: d }); return true; }
    G.events.push({ e: "fire", d: d, lanes: lanes, lvl: G.lvl, n: killed.length });
    killed.forEach(function (k) {
      G.chain++; G.kills++; G.bestChain = Math.max(G.bestChain, G.chain);
      var pts = (R.KILL + Math.min(G.chain, R.CHAIN_CAP)) * G.lvl; G.score += pts;
      G.events.push({ e: "kill", d: k.d, r: k.r, type: k.type, chain: G.chain, pts: pts });
    });
    G.en = G.en.filter(function (e) { return killed.indexOf(e) < 0; });
    return true;
  };

  R.answer = function (G, flag) {
    if (G.state !== "boss" || G.lockT > 0 || G.whyT > 0) return false;
    var c = G.card, ok = flag === c.a; G.answered++;
    if (ok) {
      var pts = R.CARD * G.lvl; G.right++; G.score += pts;
      G.events.push({ e: "right", pts: pts, cleared: G.en.slice() }); G.en = [];
      if (G.lvl < R.MAX_LEVEL) { G.lvl++; G.events.push({ e: "levelup", lvl: G.lvl }); }
      nextWave(G);
    } else {
      G.missed.push({ card: c, pattern: G.pattern, said: flag }); G.chain = 0;
      G.events.push({ e: "wrong", card: c });
      if (G.lvl > 1) { G.lvl--; G.events.push({ e: "leveldown", lvl: G.lvl }); }
      G.whyT = R.WHY_HOLD;
    }
    return true;
  };

  function nextWave(G) {
    G.card = null; G.wave++; G.waveT = 0; G.spawnT = 0.3;
    if (G.wave >= G.mode.waves) {
      var F = G.mode.finale;
      if (!F) { G.state = "end"; G.events.push({ e: "end" }); return; }
      G.en = []; G.jam = 0; G.cool = 0.6; G.state = "finale";
      G.boss = { hp: F.hp, max: F.hp, t: F.seconds, total: F.seconds, weak: Math.floor(G.rnd() * 4), hopT: F.hop + 0.6, lastSec: F.seconds };
      G.events.push({ e: "finale", weak: G.boss.weak }); return;
    }
    G.state = "wave"; G.events.push({ e: "wave", n: G.wave });
  }

  R.step = function (G, dt) {
    if (G.state === "end") return;
    if (G.state === "wave") {
      G.t -= dt; G.waveT += dt; G.jam = Math.max(0, G.jam - dt);
      var sec = Math.ceil(G.t);
      if (sec !== G.lastSec) { G.lastSec = sec; if (sec <= 10 && sec > 0) G.events.push({ e: "warn", sec: sec }); }
      G.spawnT -= dt;
      if (G.spawnT <= 0 && G.waveT < G.waveLen - 0.8) {
        spawn(G, 1 + (G.rnd() < 0.2 + Math.min(G.wave, 12) * 0.05 ? 1 : 0));
        G.spawnT = Math.max(0.16, 0.55 - Math.min(G.wave, 12) * 0.04) * (0.7 + G.rnd() * 0.6);
      }
      if (G.waveT >= G.waveLen) {
        G.state = "boss"; G.card = deal(G); G.lockT = R.LOCK; G.whyT = 0;
        G.events.push({ e: "boss", card: G.card, pattern: G.pattern });
      }
    } else if (G.state === "boss") {
      if (G.lockT > 0) { G.lockT -= dt; if (G.lockT <= 0) G.events.push({ e: "unlock" }); }
      if (G.whyT > 0) { G.whyT -= dt; if (G.whyT <= 0) { spawn(G, R.WRONG_SPAWN); nextWave(G); } }
    } else if (G.state === "finale") {
      var B = G.boss, F = G.mode.finale;
      B.t -= dt; B.hopT -= dt; G.jam = Math.max(0, G.jam - dt); G.cool = Math.max(0, G.cool - dt);
      var bs = Math.ceil(B.t);
      if (bs !== B.lastSec) { B.lastSec = bs; if (bs <= 3 && bs > 0) G.events.push({ e: "warn", sec: bs }); }
      if (B.hopT <= 0) { B.weak = (B.weak + 1 + Math.floor(G.rnd() * 3)) % 4; B.hopT = F.hop * (0.75 + G.rnd() * 0.5); G.events.push({ e: "weak", d: B.weak }); }
      if (B.t <= 0) { G.bossDown = false; G.events.push({ e: "bossout" }); G.state = "outro"; G.outroT = F.outro; }
    } else if (G.state === "outro") {
      G.outroT -= dt; if (G.outroT <= 0) { G.state = "end"; G.events.push({ e: "end" }); }
    }
    var ts = G.state === "wave" ? 1 : 0.04;                // slow motion while a card is up
    for (var i = G.en.length - 1; i >= 0; i--) {
      var e = G.en[i]; e.r -= e.v * dt * ts;
      if (e.r < R.BREACH_R) {
        G.en.splice(i, 1); G.breaches++; G.chain = 0; G.score = Math.max(0, G.score - R.BREACH * G.lvl);
        G.events.push({ e: "breach", d: e.d });
      }
    }
  };

  return R;
})();
if (typeof module !== "undefined") module.exports = { FRRules: FRRules };
