// Floor Plan rules. No DOM, no audio, no timers, no clock: the screen and the Node bots both drive this.
// A page is a row of N desks (0 = window end, N-1 = door end), N figures and a few memos. Exactly one seating
// satisfies every memo. The run API pushes what happened onto state.events; the caller drains that list.
// Internally the generator works on role indexes 0..N-1; ids are attached when the page is finished.
var FPRules = (function () {
  "use strict";
  var ROLES = [
    { id: "partner", name: "Partner" }, { id: "director", name: "Director" }, { id: "manager", name: "Manager" },
    { id: "senior", name: "Senior" }, { id: "associate", name: "Associate" }, { id: "analyst", name: "Analyst" }
  ];
  var TYPES = ["AT_WINDOW", "AT_DOOR", "NOT_END", "END", "NEARER_WINDOW", "NEXT_TO", "NOT_NEXT", "ONE_BETWEEN", "BETWEEN"];
  var ARITY = { AT_WINDOW: 1, AT_DOOR: 1, NOT_END: 1, END: 1, NEARER_WINDOW: 2, NEXT_TO: 2, NOT_NEXT: 2, ONE_BETWEEN: 2, BETWEEN: 3 };
  var WORDING = {
    AT_WINDOW: "The {a} sits at the window desk.",
    AT_DOOR: "The {a} sits at the door desk.",
    NOT_END: "The {a} is not at either end.",
    END: "The {a} sits at one of the ends.",
    NEARER_WINDOW: "The {a} sits nearer the window than the {b}.",
    NEXT_TO: "The {a} sits next to the {b}.",
    NOT_NEXT: "The {a} is not next to the {b}.",
    ONE_BETWEEN: "Exactly one desk separates the {a} and the {b}.",
    BETWEEN: "The {a} sits directly between the {b} and the {c}."
  };
  var AT = { AT_WINDOW: 1, AT_DOOR: 1 };
  var NEGATIVE = { NOT_END: 1, NOT_NEXT: 1, BETWEEN: 1 };
  // One entry per page of the book: desks, memo count range, most AT_* memos allowed.
  // teach: exactly one memo leaves a single desk for someone (the page-1 prompt asks which).
  // need: at least one memo must be a negative or BETWEEN.
  // slack: seatings the one-memo-at-a-time propagator still allows (at least). A player who only uses memos
  // one at a time then guesses among them wins about 1 time in slack; the bot bars in simulate.mjs set these.
  var LADDER = [
    { n: 3, memos: [2, 2], at: 1, teach: true },
    { n: 4, memos: [3, 3], at: 1, slack: 8 },
    { n: 4, memos: [3, 4], at: 0, slack: 8 },
    { n: 5, memos: [4, 5], at: 0, need: true, slack: 20 }
  ];
  var RANKS = { s: "Master planner", a: "Sharp planner", b: "Steady planner", c: "Apprentice planner" };

  // Does the clue hold for these desk positions? (pb and pc are ignored by clues that do not use them.)
  function holds(type, pa, pb, pc, n) {
    switch (type) {
      case "AT_WINDOW": return pa === 0;
      case "AT_DOOR": return pa === n - 1;
      case "NOT_END": return pa !== 0 && pa !== n - 1;
      case "END": return pa === 0 || pa === n - 1;
      case "NEARER_WINDOW": return pa < pb;
      case "NEXT_TO": return Math.abs(pa - pb) === 1;
      case "NOT_NEXT": return Math.abs(pa - pb) !== 1;
      case "ONE_BETWEEN": return Math.abs(pa - pb) === 2;
      default: return Math.abs(pb - pc) === 2 && pa * 2 === pb + pc;   // BETWEEN
    }
  }

  function prng(seed) {
    var a = Math.imul(seed >>> 0, 2654435761) ^ 0x9E3779B9;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(list, rng) {
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
    return list;
  }
  function nameOf(id) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i].id === id) return ROLES[i].name; return id; }
  function clueText(c) {
    return WORDING[c.type].replace("{a}", nameOf(c.a)).replace("{b}", nameOf(c.b)).replace("{c}", nameOf(c.c));
  }

  // ---- what a single memo allows, in isolation ----
  // For each named role, the set of desks (bitmask) it could occupy if this memo were the only memo.
  var SUP = {};
  function supports(type, n) {
    var key = type + n;
    if (SUP[key]) return SUP[key];
    var ar = ARITY[type], rb = ar > 1 ? n : 1, rc = ar > 2 ? n : 1, sup = [0, 0, 0];
    for (var a = 0; a < n; a++) for (var b = 0; b < rb; b++) for (var c = 0; c < rc; c++) {
      if ((ar > 1 && b === a) || (ar > 2 && (c === a || c === b))) continue;
      if (holds(type, a, b, c, n)) { sup[0] |= 1 << a; sup[1] |= 1 << b; sup[2] |= 1 << c; }
    }
    return (SUP[key] = sup);
  }
  // The "one memo at a time" propagator: every role starts with every desk, each memo narrows only the roles
  // it names using nothing but its own text, then a desk taken by a role with one desk left is struck from the
  // rest (repeat). No memo is ever combined with another. Returns role key -> bitmask of desks left.
  function domains(n, keys, clues) {
    var dom = {}, full = (1 << n) - 1;
    keys.forEach(function (k) { dom[k] = full; });
    clues.forEach(function (c) {
      var sup = supports(c.type, n), ks = [c.a, c.b, c.c];
      for (var j = 0; j < ARITY[c.type]; j++) dom[ks[j]] &= sup[j];
    });
    for (var changed = true; changed;) {
      changed = false;
      keys.forEach(function (k) {
        var m = dom[k];
        if (m && !(m & (m - 1))) keys.forEach(function (o) { if (o !== k && (dom[o] & m)) { dom[o] &= ~m; changed = true; } });
      });
    }
    return dom;
  }
  function single(m) { return m !== 0 && (m & (m - 1)) === 0; }
  // Public form of the propagator: role id -> desks still possible after it has run.
  function isolate(page) {
    var dom = domains(page.n, page.roles, page.clues), out = {};
    page.roles.forEach(function (id) { var d = []; for (var i = 0; i < page.n; i++) if (dom[id] & (1 << i)) d.push(i); out[id] = d; });
    return out;
  }

  // ---- generator ----
  // Per size: every seating, and every clue instance (canonical, so mirrored duplicates cannot exist) with the
  // seatings it holds on. Built once, independent of any seed.
  var UNI = {};
  function universe(n) {
    if (UNI[n]) return UNI[n];
    var perms = [], pos = [], inst = [], byType = {};
    (function walk(cur, used) {
      if (cur.length === n) { perms.push(cur.slice()); return; }
      for (var r = 0; r < n; r++) if (!((used >> r) & 1)) { cur.push(r); walk(cur, used | (1 << r)); cur.pop(); }
    })([], 0);
    perms.forEach(function (p) { var q = []; p.forEach(function (r, d) { q[r] = d; }); pos.push(q); });
    TYPES.forEach(function (t) { byType[t] = []; });
    function add(type, a, b, c) {
      var mask = new Uint8Array(perms.length);
      for (var i = 0; i < perms.length; i++) mask[i] = holds(type, pos[i][a], pos[i][b], pos[i][c], n) ? 1 : 0;
      byType[type].push(inst.length);
      inst.push({ type: type, a: a, b: b, c: c, mask: mask });
    }
    for (var a = 0; a < n; a++) {
      ["AT_WINDOW", "AT_DOOR", "NOT_END", "END"].forEach(function (t) { add(t, a); });
      for (var b = 0; b < n; b++) {
        if (b === a) continue;
        add("NEARER_WINDOW", a, b);
        if (a < b) ["NEXT_TO", "NOT_NEXT", "ONE_BETWEEN"].forEach(function (t) { add(t, a, b); });
        for (var c = b + 1; c < n; c++) if (c !== a) add("BETWEEN", a, b, c);
      }
    }
    return (UNI[n] = { perms: perms, pos: pos, inst: inst, byType: byType });
  }

  // One attempt at a memo set for the solution seating s. Memos are added one at a time, each narrowing the
  // remaining seatings, so most attempts reach exactly one. Returns instance indexes or null.
  function build(rng, step, U, truth, bookUsed) {
    var P = U.perms.length, k = step.memos[0] + Math.floor(rng() * (step.memos[1] - step.memos[0] + 1));
    var alive = new Uint8Array(P).fill(1), count = P, chosen = [], used = {}, ats = 0;
    function left(i) {
      var m = U.inst[i].mask, r = 0;
      for (var s = 0; s < P; s++) if (alive[s] && m[s]) r++;
      return r;
    }
    for (var at = 0; at < k; at++) {
      var last = at === k - 1, pick = -1, after = 0;
      // Types not yet on this page (and not yet in this book) are favored, so pages mix clue kinds.
      var order = TYPES.filter(function (t) { return !(AT[t] && ats >= step.at) && truth[t].length; })
        .map(function (t) { return { t: t, key: -Math.log(1 - rng()) / (used[t] ? 0.08 : bookUsed[t] ? 0.5 : 1) }; })
        .sort(function (x, y) { return x.key - y.key; });
      for (var o = 0; o < order.length && pick < 0; o++) {
        var list = shuffle(truth[order[o].t].slice(), rng);
        for (var q = 0; q < list.length; q++) {
          if (chosen.indexOf(list[q]) >= 0) continue;
          var r = left(list[q]);
          if (r < count && (last ? r === 1 : r > 1)) { pick = list[q]; after = r; break; }
        }
      }
      if (pick < 0) return null;
      var m = U.inst[pick].mask;
      for (var s = 0; s < P; s++) alive[s] = alive[s] && m[s];
      count = after; chosen.push(pick); used[U.inst[pick].type] = 1;
      if (AT[U.inst[pick].type]) ats++;
    }
    return chosen;
  }

  // Everything the finished set must satisfy beyond "unique".
  function acceptable(step, U, chosen) {
    var n = step.n, P = U.perms.length, clues = chosen.map(function (i) { return U.inst[i]; }), keys = [], i, j, s;
    for (i = 0; i < n; i++) keys.push(i);
    // every memo necessary: dropping any one leaves a second seating
    for (i = 0; i < clues.length; i++) {
      var rest = 0;
      for (s = 0; s < P; s++) { var ok = true; for (j = 0; j < clues.length && ok; j++) if (j !== i && !clues[j].mask[s]) ok = false; if (ok) rest++; }
      if (rest < 2) return false;
    }
    // every role is named by some memo, so a missing figure always breaks a memo
    var named = {};
    clues.forEach(function (c) { for (var x = 0; x < ARITY[c.type]; x++) named[[c.a, c.b, c.c][x]] = 1; });
    if (Object.keys(named).length < n) return false;
    if (clues.every(function (c) { return c.type === clues[0].type; })) return false;
    if (step.need && !clues.some(function (c) { return NEGATIVE[c.type]; })) return false;
    var dom = domains(n, keys, clues);
    if (step.teach) {
      // the teaching memo is the only one that leaves a single desk for some role
      var one = clues.filter(function (c) { var sup = supports(c.type, n); for (var x = 0; x < ARITY[c.type]; x++) if (single(sup[x])) return true; return false; });
      if (one.length !== 1) return false;
    } else if (keys.every(function (k) { return single(dom[k]); })) return false;   // solved by one memo at a time
    if (step.slack) {
      var open = 0;
      for (s = 0; s < P; s++) if (keys.every(function (k) { return dom[k] & (1 << U.pos[s][k]); })) open++;
      if (open < step.slack) return false;
    }
    return true;
  }

  function makePage(rng, tierIndex, bookUsed) {
    var step = LADDER[tierIndex], n = step.n, U = universe(n), P = U.perms.length;
    for (var round = 0; round < 500; round++) {
      var s = Math.floor(rng() * P), truth = {};
      TYPES.forEach(function (t) { truth[t] = U.byType[t].filter(function (i) { return U.inst[i].mask[s]; }); });
      for (var attempt = 0; attempt < 40; attempt++) {
        var chosen = build(rng, step, U, truth, bookUsed);
        if (!chosen || !acceptable(step, U, chosen)) continue;
        var ids = shuffle(ROLES.map(function (r) { return r.id; }), rng).slice(0, n);
        var solution = U.perms[s].map(function (r) { return ids[r]; });
        var listing = ids.slice(), rev = solution.slice().reverse();
        // the listing order must say nothing about the answer
        while (listing.join() === solution.join() || listing.join() === rev.join()) shuffle(listing, rng);
        var clues = shuffle(chosen.map(function (i) {
          var c = U.inst[i], out = { type: c.type, a: ids[c.a] };
          if (ARITY[c.type] > 1) out.b = ids[c.b];
          if (ARITY[c.type] > 2) out.c = ids[c.c];
          out.text = clueText(out);
          bookUsed[c.type] = 1;
          return out;
        }), rng);
        return { n: n, roles: listing, clues: clues, solution: solution, tier: tierIndex + 1, teach: !!step.teach };
      }
    }
    throw new Error("floor-plan: no page found for tier " + (tierIndex + 1));
  }

  function makeBook(seed, cfg) {
    var count = (cfg && cfg.pages) || 4, rng = prng(seed), bookUsed = {}, pages = [];
    for (var i = 0; i < count; i++) pages.push(makePage(rng, Math.min(i, LADDER.length - 1), bookUsed));
    return { seed: seed, pages: pages };
  }
  function dailySeed(date) { return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate(); }

  // ---- checking a seating ----
  // desks: id (or null) by desk. A memo that names a figure who is not seated counts as broken.
  function violations(page, desks) {
    var pos = {}, out = [];
    desks.forEach(function (id, d) { if (id) pos[id] = d; });
    page.clues.forEach(function (c, i) {
      var pa = pos[c.a], pb = pos[c.b], pc = pos[c.c], ar = ARITY[c.type];
      if (pa === undefined || (ar > 1 && pb === undefined) || (ar > 2 && pc === undefined) || !holds(c.type, pa, pb, pc, page.n)) out.push(i);
    });
    return out;
  }
  function solve(page) {
    var out = [];
    (function walk(cur, rest) {
      if (!rest.length) { if (!violations(page, cur).length) out.push(cur.slice()); return; }
      rest.forEach(function (id, i) { cur.push(id); walk(cur, rest.slice(0, i).concat(rest.slice(i + 1))); cur.pop(); });
    })([], page.roles);
    return out;
  }

  // ---- the run ----
  function pageOf(s) { return s.book.pages[s.pageIndex]; }
  function loadPage(s) {
    var pg = pageOf(s);
    s.desks = pg.roles.map(function () { return null; });
    s.lobby = pg.roles.slice();
    s.stamps = 0; s.pinned = []; s.done = false;
  }
  function newRun(book) {
    var s = { book: book, pageIndex: 0, desks: [], lobby: [], stamps: 0, pinned: [], stars: [], done: false, events: [] };
    loadPage(s);
    return s;
  }
  // Moves id to a desk (no pin checks); whoever was there takes the mover's old desk, or the lobby.
  function relocate(s, id, desk) {
    var from = s.desks.indexOf(id), other = s.desks[desk];
    if (from >= 0) s.desks[from] = null; else s.lobby.splice(s.lobby.indexOf(id), 1);
    s.desks[desk] = id;
    if (other !== null) { if (from >= 0) s.desks[from] = other; else s.lobby.push(other); }
    s.events.push(other === null ? { type: "place", id: id, desk: desk, from: from } : { type: "swap", id: id, desk: desk, from: from, other: other, otherDesk: from });
  }
  function place(s, id, desk) {
    var pg = pageOf(s), from = s.desks.indexOf(id);
    if (s.done || pg.roles.indexOf(id) < 0 || s.pinned.indexOf(id) >= 0) return false;
    if (desk !== Math.floor(desk) || desk < -1 || desk >= pg.n || desk === from) return false;
    if (desk === -1) { s.desks[from] = null; s.lobby.push(id); s.events.push({ type: "lobby", id: id, from: from }); return true; }
    if (s.desks[desk] !== null && s.pinned.indexOf(s.desks[desk]) >= 0) return false;
    relocate(s, id, desk);
    return true;
  }
  function canStamp(s) { return !s.done && s.desks.every(function (id) { return id !== null; }); }
  // Pins one figure to its true desk: one named by the flagged memo if any is out of place, else the first out of place.
  function pin(s, flagged) {
    var pg = pageOf(s), wrong = pg.solution.filter(function (id, d) { return s.desks[d] !== id; });
    var id = wrong.filter(function (w) { return flagged.indexOf(w) >= 0; })[0] || wrong[0], desk = pg.solution.indexOf(id);
    relocate(s, id, desk);
    s.pinned.push(id);
    s.events.push({ type: "hint", id: id, desk: desk });
    return { id: id, desk: desk };
  }
  function stamp(s) {
    if (!canStamp(s)) return { ok: false, broken: [], stars: 0, hint: null, refused: true };
    var pg = pageOf(s), broken = violations(pg, s.desks);
    s.stamps++;
    if (!broken.length) {
      var stars = s.stamps === 1 ? 3 : s.stamps === 2 ? 2 : 1;
      s.stars.push(stars); s.done = true;
      s.events.push({ type: "stampOk", stars: stars }, { type: "pageDone", page: s.pageIndex, stars: stars });
      if (s.pageIndex === s.book.pages.length - 1) s.events.push({ type: "bookDone" });
      return { ok: true, broken: [], stars: stars, hint: null };
    }
    var c = pg.clues[broken[0]], ids = [c.a, c.b, c.c].filter(Boolean);
    s.events.push({ type: "stampWrong", broken: broken, ids: ids });
    return { ok: false, broken: broken, stars: 0, hint: s.stamps >= 2 ? pin(s, ids) : null };
  }
  // Moves to the next page once this one is solved; false on the last page (or an unsolved one).
  function nextPage(s) {
    if (!s.done || s.pageIndex + 1 >= s.book.pages.length) return false;
    s.pageIndex++; loadPage(s);
    return true;
  }
  function summary(s) {
    var total = s.book.pages.length, clean = s.stars.filter(function (x) { return x === 3; }).length;
    var id = clean === total ? "s" : clean > 0 && clean === total - 1 ? "a" : clean * 2 >= total ? "b" : "c";
    return {
      stars: s.stars.reduce(function (a, b) { return a + b; }, 0), maxStars: total * 3, clean: clean, pages: total,
      rank: { id: id, title: RANKS[id] }
    };
  }

  return {
    ROLES: ROLES, dailySeed: dailySeed, makeBook: makeBook, violations: violations, newRun: newRun, place: place,
    canStamp: canStamp, stamp: stamp, nextPage: nextPage, summary: summary, solve: solve, isolate: isolate
  };
})();
if (typeof globalThis !== "undefined") globalThis.FPRules = FPRules;
if (typeof module !== "undefined" && module.exports) { module.exports = FPRules; module.exports.FPRules = FPRules; }
