// Re-proves every generator guarantee with a brute-force solver and a propagator written here, apart from
// rules.js, then checks the run API. Run from the repo root: node games/floor-plan/scripts/validate.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const R = require("../src/rules.js");

const SEEDS = 2000;
const LADDER = [
  { n: 3, memos: [2, 2], at: 1 }, { n: 4, memos: [3, 3], at: 1, slack: 8 },
  { n: 4, memos: [3, 4], at: 0, slack: 8 }, { n: 5, memos: [4, 5], at: 0, need: true, slack: 20 }
];
// Spec wording, typed from the spec and not read from rules.js.
const SPEC = {
  AT_WINDOW: ["The X sits at the window desk.", 1], AT_DOOR: ["The X sits at the door desk.", 1],
  NOT_END: ["The X is not at either end.", 1], END: ["The X sits at one of the ends.", 1],
  NEARER_WINDOW: ["The X sits nearer the window than the Y.", 2], NEXT_TO: ["The X sits next to the Y.", 2],
  NOT_NEXT: ["The X is not next to the Y.", 2], ONE_BETWEEN: ["Exactly one desk separates the X and the Y.", 2],
  BETWEEN: ["The X sits directly between the Y and the Z.", 3]
};
const TYPES = Object.keys(SPEC);
const roleName = Object.fromEntries(R.ROLES.map((r) => [r.id, r.name]));

const results = [];   // [label, failures, first failure]
const bad = {};
const fail = (label, detail) => { (bad[label] ||= []).push(detail); };
const labels = [];
const declare = (label) => { if (!labels.includes(label)) labels.push(label); };

// ---- independent solver pieces ----
function permutations(list) {
  if (list.length <= 1) return [list.slice()];
  return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((p) => [x, ...p]));
}
function ok(type, n, d) {   // d = desks of the named roles in order
  const [a, b, c] = d;
  if (type === "AT_WINDOW") return a === 0;
  if (type === "AT_DOOR") return a === n - 1;
  if (type === "NOT_END") return a > 0 && a < n - 1;
  if (type === "END") return a === 0 || a === n - 1;
  if (type === "NEARER_WINDOW") return b - a > 0;
  if (type === "NEXT_TO") return Math.abs(a - b) === 1;
  if (type === "NOT_NEXT") return Math.abs(a - b) > 1 || a === b;
  if (type === "ONE_BETWEEN") return Math.abs(a - b) === 2;
  if (type === "BETWEEN") return Math.abs(a - b) === 1 && Math.abs(a - c) === 1 && b !== c;
  throw new Error("type " + type);
}
const names = (c) => [c.a, c.b, c.c].filter((x) => x !== undefined);
const holdsIn = (c, n, seating) => ok(c.type, n, names(c).map((id) => seating.indexOf(id)));
function solutions(page, skip = -1) {
  return permutations(page.roles).filter((s) => page.clues.every((c, i) => i === skip || holdsIn(c, page.n, s)));
}
// One memo at a time: each memo narrows only the roles it names, from its own text alone; then desks taken by
// a role with one desk left are struck from the others, repeatedly. Returns role -> Set of desks.
function propagate(page) {
  const all = permutations(page.roles), dom = Object.fromEntries(page.roles.map((r) => [r, new Set([...Array(page.n).keys()])]));
  const alone = (c) => {
    const s = {}; names(c).forEach((r) => (s[r] = new Set()));
    all.filter((p) => holdsIn(c, page.n, p)).forEach((p) => names(c).forEach((r) => s[r].add(p.indexOf(r))));
    return s;
  };
  page.clues.forEach((c) => { const s = alone(c); names(c).forEach((r) => { dom[r] = new Set([...dom[r]].filter((d) => s[r].has(d))); }); });
  for (let again = true; again;) {
    again = false;
    for (const r of page.roles) if (dom[r].size === 1) for (const o of page.roles) {
      if (o === r) continue;
      for (const d of dom[r]) if (dom[o].delete(d)) again = true;
    }
  }
  return { dom, alone };
}
const key = (c) => {   // two memos with the same key say the same thing
  const rest = names(c).slice(1);
  return c.type + ":" + c.a + (c.type === "NEARER_WINDOW" ? ">" + c.b : "|" + rest.slice().sort().join(","));
};
const stats = { types: {}, typesByTier: [{}, {}, {}, {}], memos: [{}, {}, {}, {}], words: {}, perBook: [], sameType: 0, pages: 0 };

function checkPage(page, index, where) {
  const step = LADDER[Math.min(index, 3)], n = page.n;
  const at = `${where} page ${index + 1}`;
  const must = (label, cond, detail) => { declare(label); if (!cond) fail(label, `${at}: ${detail ?? ""}`); };
  stats.pages++;
  must("page shape: size, tier, desks, roles", page.n === step.n && page.tier === Math.min(index, 3) + 1 && page.roles.length === n && page.solution.length === n &&
    new Set(page.roles).size === n && page.roles.every((r) => roleName[r]) && [...page.roles].sort().join() === [...page.solution].sort().join(), JSON.stringify([page.n, page.tier]));
  must("memo count in the tier's range", page.clues.length >= step.memos[0] && page.clues.length <= step.memos[1], page.clues.length);
  const ats = page.clues.filter((c) => c.type === "AT_WINDOW" || c.type === "AT_DOOR").length;
  must("AT_* clues within the tier limit", ats <= step.at, ats);
  if (step.need) must("tier 4: at least one negative or BETWEEN memo", page.clues.some((c) => ["NOT_END", "NOT_NEXT", "BETWEEN"].includes(c.type)));
  must("teach flag set on page 1 only", page.teach === (index === 0), String(page.teach));

  // unique solution, equal to the stated one
  const sols = solutions(page);
  must("exactly one seating satisfies all memos", sols.length === 1 && sols[0].join() === page.solution.join(), sols.length + " seatings");
  // every memo necessary
  page.clues.forEach((c, i) => must("every memo is necessary", solutions(page, i).length > 1, `memo ${i} (${c.type}) removable`));

  // text: exact spec wording, role names from ROLES, at most 9 words, plain
  page.clues.forEach((c, i) => {
    const spec = SPEC[c.type];
    must("memo type is one of the nine", !!spec, c.type);
    if (!spec) return;
    const present = ["a", "b", "c"].filter((k) => c[k] !== undefined);
    must("memo names exactly the roles its type needs, all on the page, no repeats",
      present.length === spec[1] && new Set(names(c)).size === spec[1] && names(c).every((r) => page.roles.includes(r)), JSON.stringify(c));
    const want = spec[0].replace("X", roleName[c.a]).replace("Y", roleName[c.b]).replace("Z", roleName[c.c]);
    must("memo text matches the spec wording exactly", c.text === want, `"${c.text}" vs "${want}"`);
    const words = c.text.split(/\s+/).length;
    // The spec's own BETWEEN wording is 10 words, so it is the one type held to its exact wording instead of the cap.
    must("memo text is at most 9 words (BETWEEN's binding wording is 10)", words <= (c.type === "BETWEEN" ? 10 : 9), `${words}: ${c.text}`);
    must("memo text is plain ASCII, no exclamation, no left/right", /^[\x20-\x7E]+$/.test(c.text) && !/[!]|\bleft\b|\bright\b/i.test(c.text), c.text);
    stats.types[c.type] = (stats.types[c.type] || 0) + 1;
    stats.typesByTier[page.tier - 1][c.type] = (stats.typesByTier[page.tier - 1][c.type] || 0) + 1;
    stats.words[words] = (stats.words[words] || 0) + 1;
  });
  stats.memos[page.tier - 1][page.clues.length] = (stats.memos[page.tier - 1][page.clues.length] || 0) + 1;

  // no duplicate or mirrored memos
  must("no duplicate or mirrored memos", new Set(page.clues.map(key)).size === page.clues.length, page.clues.map(key).join(" "));
  if (new Set(page.clues.map((c) => c.type)).size === 1 && page.clues.length > 1) { stats.sameType++; fail("no page uses one type for every memo", at); }
  declare("no page uses one type for every memo");

  // every role is named, so a seating with an empty desk can never read as solved
  must("every role on the page is named by a memo", page.roles.every((r) => page.clues.some((c) => names(c).includes(r))));
  page.solution.forEach((id, d) => {
    const desks = page.solution.slice(); desks[d] = null;
    must("a seating with an empty desk is never solved (violations non-empty)", R.violations(page, desks).length > 0, `desk ${d}`);
  });
  must("violations is empty exactly for the solution", R.violations(page, page.solution).length === 0);

  // listing order carries no information
  must("solution is not the listed order or its reverse", page.roles.join() !== page.solution.join() && page.roles.join() !== [...page.solution].reverse().join());

  // one-memo-at-a-time propagator
  const { dom, alone } = propagate(page);
  const solved = page.roles.every((r) => dom[r].size === 1);
  if (index === 0) {
    const pinning = page.clues.filter((c) => Object.values(alone(c)).some((s) => s.size === 1));
    must("page 1: exactly one memo leaves a single desk (the teaching memo)", pinning.length === 1, pinning.length + " memos");
  }
  if (step.slack) {
    const open = permutations(page.roles).filter((p) => page.roles.every((r) => dom[r].has(p.indexOf(r)))).length;
    must("pages 2 to 4: the one-memo propagator leaves enough seatings open (bot bars)", open >= step.slack, `${open} < ${step.slack}`);
  }
  if (index >= 2) must("pages 3 and 4: not solvable one memo at a time", !solved, "propagator solves it");
}

// ---- books: 2000 seeds plus every daily seed of 2026 and 2027 ----
const books = [];
const times = [];
for (let seed = 1; seed <= SEEDS; seed++) books.push({ where: "seed " + seed, seed });
const days = [];
for (const y of [2026, 2027]) for (let d = new Date(y, 0, 1); d.getFullYear() === y; d = new Date(y, d.getMonth(), d.getDate() + 1)) days.push(new Date(d));
days.forEach((d) => books.push({ where: "daily " + d.toDateString(), seed: R.dailySeed(d) }));
declare("daily seeds are distinct integers (730 days)");
if (days.length !== 730 || new Set(days.map(R.dailySeed)).size !== 730 || !days.every((d) => Number.isInteger(R.dailySeed(d)))) fail("daily seeds are distinct integers (730 days)", days.length + " days");
declare("dailySeed ignores time of day");
if (R.dailySeed(new Date(2026, 5, 7, 0, 0, 1)) !== R.dailySeed(new Date(2026, 5, 7, 23, 59, 59))) fail("dailySeed ignores time of day", "differs");

for (const b of books) {
  const t0 = process.hrtime.bigint();
  const book = R.makeBook(b.seed);
  times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  declare("book has 4 pages of sizes 3, 4, 4, 5");
  if (book.pages.map((p) => p.n).join() !== "3,4,4,5" || book.seed !== b.seed) fail("book has 4 pages of sizes 3, 4, 4, 5", b.where);
  declare("makeBook is deterministic for a seed");
  if (JSON.stringify(R.makeBook(b.seed)) !== JSON.stringify(book)) fail("makeBook is deterministic for a seed", b.where);
  book.pages.forEach((p, i) => checkPage(p, i, b.where));
  stats.perBook.push(new Set(book.pages.flatMap((p) => p.clues.map((c) => c.type))).size);
}
declare("books with different seeds differ");
const distinctBooks = new Set(books.slice(0, SEEDS).map((b) => JSON.stringify(R.makeBook(b.seed).pages.map((p) => p.clues.map((c) => c.text)))));
if (distinctBooks.size < SEEDS * 0.99) fail("books with different seeds differ", "too many repeats");

// ---- cfg.pages ----
for (const [pages, want] of [[1, "3"], [2, "3,4"], [3, "3,4,4"], [6, "3,4,4,5,5,5"], [8, "3,4,4,5,5,5,5,5"]]) {
  declare("cfg.pages picks sizes from the ladder");
  for (let seed = 1; seed <= 20; seed++) {
    const bk = R.makeBook(seed, { pages });
    if (bk.pages.map((p) => p.n).join() !== want) fail("cfg.pages picks sizes from the ladder", `pages=${pages}`);
    bk.pages.forEach((p, i) => checkPage(p, i, `cfg.pages=${pages} seed ${seed}`));
  }
}
declare("cfg.pages defaults to 4");
if (R.makeBook(5).pages.length !== 4 || R.makeBook(5, {}).pages.length !== 4) fail("cfg.pages defaults to 4", "");

// ---- speed: a 4-page book on page load ----
const sorted = [...times].sort((a, b) => a - b), mean = times.reduce((a, b) => a + b, 0) / times.length, p99 = sorted[Math.floor(sorted.length * 0.99)];
declare("makeBook speed: 99th percentile under 25 ms");
if (p99 >= 25) fail("makeBook speed: 99th percentile under 25 ms", p99.toFixed(2) + " ms");

// ---- variety ----
const avgTypes = stats.perBook.reduce((a, b) => a + b, 0) / stats.perBook.length;
declare("at least 5 distinct clue types per 4-page book on average");
if (avgTypes < 5) fail("at least 5 distinct clue types per 4-page book on average", avgTypes.toFixed(2));
declare("all nine clue types appear");
if (TYPES.some((t) => !stats.types[t])) fail("all nine clue types appear", TYPES.filter((t) => !stats.types[t]).join());

// ---- run API ----
const book = R.makeBook(77), pg0 = book.pages[0];
const api = (label, cond, detail) => { declare(label); if (!cond) fail(label, detail ?? ""); };
{
  const s = R.newRun(book), [x, y, z] = pg0.roles;
  api("newRun: empty desks, everyone in the lobby", s.desks.every((d) => d === null) && s.lobby.join() === pg0.roles.join() && s.stamps === 0 && s.pageIndex === 0 && !s.done && Array.isArray(s.events));
  api("canStamp is false until every desk is filled", !R.canStamp(s));
  const r0 = R.stamp(s);
  api("stamp refuses an incomplete page and counts nothing", r0.ok === false && s.stamps === 0 && !s.events.length);
  R.place(s, x, 0);
  api("place: lobby figure onto an empty desk", s.desks[0] === x && !s.lobby.includes(x) && s.events.at(-1).type === "place");
  R.place(s, y, 0);
  api("place: onto an occupied desk from the lobby sends the displaced figure to the lobby", s.desks[0] === y && s.lobby.includes(x) && s.events.at(-1).type === "swap");
  R.place(s, x, 1); R.place(s, x, 0);
  api("place: seated mover swaps, displaced figure takes the mover's old desk", s.desks[0] === x && s.desks[1] === y && s.events.at(-1).type === "swap");
  R.place(s, y, -1);
  api("place: desk -1 sends a figure to the lobby", s.desks[1] === null && s.lobby.includes(y) && s.events.at(-1).type === "lobby");
  api("place: bad desk and unknown figure change nothing", !R.place(s, x, 7) && !R.place(s, x, -2) && !R.place(s, "nobody", 0) && !R.place(s, x, 0));
  R.place(s, y, 1); R.place(s, z, 2);
  api("canStamp when every desk is filled", R.canStamp(s));
}
{ // stars, hints, pinning
  const s = R.newRun(book), pg = pg0, sol = pg.solution, wrong = [sol[1], sol[0], ...sol.slice(2)];
  const seat = (arr) => { pg.roles.forEach((id) => { if (!s.pinned.includes(id)) R.place(s, id, -1); }); arr.forEach((id, d) => R.place(s, id, d)); };
  seat(wrong);
  const w1 = R.stamp(s);
  api("stamp: wrong seating returns the broken memos in memo order and no hint on the first miss", !w1.ok && w1.broken.length > 0 && w1.broken.every((v, i, a) => !i || a[i - 1] < v) && w1.hint === null && s.pinned.length === 0);
  api("stamp: broken matches violations()", w1.broken.join() === R.violations(pg, wrong).join());
  const ev = s.events.find((e) => e.type === "stampWrong");
  const first = pg.clues[w1.broken[0]];
  api("stampWrong event names the figures of the first broken memo", ev && ev.ids.join() === [first.a, first.b, first.c].filter(Boolean).join());
  seat(wrong);
  const w2 = R.stamp(s);
  api("stamp: second wrong stamp pins one figure to its true desk", !w2.ok && w2.hint && s.pinned.length === 1 && s.desks[sol.indexOf(w2.hint.id)] === w2.hint.id && w2.hint.desk === sol.indexOf(w2.hint.id) && s.events.some((e) => e.type === "hint"));
  const pinned = w2.hint.id, at = s.desks.indexOf(pinned);
  api("place: a pinned figure cannot be moved", !R.place(s, pinned, -1) && !R.place(s, pinned, (at + 1) % pg.n) && s.desks[at] === pinned);
  const other = pg.roles.find((id) => id !== pinned && s.desks.indexOf(id) >= 0);
  api("place: a pinned figure cannot be displaced", !R.place(s, other, at) && s.desks[at] === pinned);
  seat(sol);
  api("pinned figures stay put while the rest are reseated", s.desks.join() === sol.join());
  const ok3 = R.stamp(s);
  api("stamp: the third stamp solves for 1 star", ok3.ok && ok3.stars === 1 && s.done && s.stars.join() === "1" && s.events.some((e) => e.type === "stampOk") && s.events.some((e) => e.type === "pageDone"));
  api("place does nothing once the page is solved", !R.place(s, sol[0], -1));
  const sm = R.summary(s);
  api("summary mid-book: stars, maxStars, clean, pages", sm.stars === 1 && sm.maxStars === 12 && sm.clean === 0 && sm.pages === 4);
  api("nextPage advances after a solved page and resets it", R.nextPage(s) && s.pageIndex === 1 && s.stamps === 0 && s.pinned.length === 0 && !s.done && s.desks.length === 4 && s.lobby.length === 4);
  api("nextPage refuses while the page is unsolved", !R.nextPage(s));
}
{ // 3 and 2 stars, bookDone, rank titles
  for (const [stamps, stars] of [[1, 3], [2, 2]]) {
    const s = R.newRun(book), sol = pg0.solution, wr = [sol[1], sol[0], ...sol.slice(2)];
    const seat = (arr) => { pg0.roles.forEach((id) => R.place(s, id, -1)); arr.forEach((id, d) => R.place(s, id, d)); };
    if (stamps === 2) { seat(wr); R.stamp(s); }
    seat(sol);
    api(`stamp: solving on stamp ${stamps} gives ${stars} stars`, R.stamp(s).stars === stars);
  }
  const s = R.newRun(book);
  for (let i = 0; i < 4; i++) {
    const sol = s.book.pages[i].solution;
    s.book.pages[i].roles.forEach((id, k) => R.place(s, id, -1));
    sol.forEach((id, d) => R.place(s, id, d));
    R.stamp(s);
    if (i < 3) R.nextPage(s);
  }
  api("book finished: bookDone pushed and nextPage is false", s.events.some((e) => e.type === "bookDone") && R.nextPage(s) === false);
  const sm = R.summary(s);
  api("summary: a clean book is Master planner", sm.stars === 12 && sm.clean === 4 && sm.rank.id === "s" && sm.rank.title === "Master planner");
  const rank = (arr) => R.summary({ book, stars: arr }).rank;
  const want = [[[3, 3, 3, 3], "s", "Master planner"], [[3, 3, 3, 2], "a", "Sharp planner"], [[3, 3, 2, 2], "b", "Steady planner"], [[3, 2, 2, 1], "c", "Apprentice planner"], [[2, 2, 2, 2], "c", "Apprentice planner"], [[3, 3, 1, 1], "b", "Steady planner"]];
  want.forEach(([arr, id, title]) => { const r = rank(arr); api(`rank for stars ${arr}`, r.id === id && r.title === title && !/[!]/.test(r.title), JSON.stringify(r)); });
}

// ---- report ----
const pct = (x, t) => (100 * x / t).toFixed(1).padStart(5) + "%";
const total = Object.values(stats.types).reduce((a, b) => a + b, 0);
console.log(`Books checked: ${books.length} (${SEEDS} seeds + ${days.length} daily seeds), pages checked: ${stats.pages}`);
console.log(`makeBook time: mean ${mean.toFixed(2)} ms, p99 ${p99.toFixed(2)} ms, max ${sorted.at(-1).toFixed(2)} ms\n`);
console.log("Clue types (share of all memos / by page tier):");
console.log("  " + "type".padEnd(14) + "all    " + ["t1", "t2", "t3", "t4"].map((t) => t.padStart(6)).join(" "));
for (const t of TYPES) console.log("  " + t.padEnd(14) + pct(stats.types[t] || 0, total) + "  " + stats.typesByTier.map((m) => pct(m[t] || 0, Object.values(m).reduce((a, b) => a + b, 0)).padStart(6)).join(" "));
console.log(`\nDistinct clue types per 4-page book: mean ${avgTypes.toFixed(2)}, min ${Math.min(...stats.perBook)}, max ${Math.max(...stats.perBook)}`);
console.log("Memos per page by tier:");
stats.memos.forEach((m, i) => console.log(`  tier ${i + 1}: ` + Object.keys(m).sort().map((k) => `${k} memos x ${m[k]}`).join(", ")));
console.log("Words per memo: " + Object.keys(stats.words).sort((a, b) => a - b).map((w) => `${w} words x ${stats.words[w]}`).join(", ") + "\n");

let fails = 0;
for (const label of labels) {
  const list = bad[label] || [];
  if (list.length) fails++;
  console.log((list.length ? "FAIL  " : "PASS  ") + label + (list.length ? `  (${list.length} failures, first: ${list[0]})` : ""));
}
console.log(fails ? `\n${fails} check(s) failed` : "\nAll checks passed");
process.exit(fails ? 1 : 0);
