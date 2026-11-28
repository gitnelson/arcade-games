// Checks the card bank. Run: node scripts/validate.mjs
import { createRequire } from "node:module";
const { FR_PATTERNS } = createRequire(import.meta.url)("../src/cards.js");

const errs = [], BANNED = /[—–‘’“”]|\p{Extended_Pictographic}/u;
const len = (c) => c.ctx.length + c.rows.reduce((n, r) => n + r[0].length + r[1].length, 0);
let total = 0;
for (const p of FR_PATTERNS) {
  const where = (i) => `${p.id}[${i}]`;
  if (p.cards.length !== 24) errs.push(`${p.id}: ${p.cards.length} cards, want 24`);
  for (const k of ["name", "tell", "hint"]) if (!p[k] || BANNED.test(p[k])) errs.push(`${p.id}: bad ${k}`);
  if (p.tell.length > 60) errs.push(`${p.id}: tell over 60 chars`);
  const seen = new Set();
  p.cards.forEach((c, i) => {
    total++;
    if (c.a !== (i % 2 === 0)) errs.push(`${where(i)}: pairs must go [flag, near miss]`);
    if (!c.ctx || c.rows.length !== 3) errs.push(`${where(i)}: needs a context line and exactly 3 rows`);
    if (!c.why || c.why.length > 62) errs.push(`${where(i)}: why missing or over 62 chars (${(c.why || "").length})`);
    const text = [c.ctx, c.why, ...c.rows.flat()].join(" ");
    if (BANNED.test(text)) errs.push(`${where(i)}: banned character`);
    if (c.rows.some((r) => r[1].length > 28)) errs.push(`${where(i)}: a row value is over 28 chars`);
    const key = JSON.stringify([c.ctx, c.rows]);
    if (seen.has(key)) errs.push(`${where(i)}: duplicate card`); seen.add(key);
    if (i % 2 === 1) {
      const a = p.cards[i - 1], la = len(a), lb = len(c);
      if (Math.abs(la - lb) / Math.max(la, lb) > 0.12) errs.push(`${where(i)}: pair lengths differ too much (${la} vs ${lb})`);
      if (a.ctx !== c.ctx) errs.push(`${where(i)}: a pair must share its context line`);
    }
  });
  const flags = p.cards.filter((c) => c.a).length;
  if (flags * 2 !== p.cards.length) errs.push(`${p.id}: ${flags} flags of ${p.cards.length}, want half`);
  // Length must not predict the answer.
  const avg = (v) => p.cards.filter((c) => c.a === v).reduce((n, c) => n + len(c), 0) / 12;
  if (Math.abs(avg(true) - avg(false)) > 2) errs.push(`${p.id}: flags average ${avg(true).toFixed(1)} chars, near misses ${avg(false).toFixed(1)}`);
}
if (errs.length) { console.error(errs.join("\n")); console.error(`\nFAIL: ${errs.length} problem(s)`); process.exit(1); }
console.log(`PASS: ${FR_PATTERNS.length} patterns, ${total} cards, balanced, paired, no banned characters`);
