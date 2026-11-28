// Inlines files into a template. A marker  /*inline:path*/  or  <!--inline:path-->  is replaced by
// that file's contents. Paths are relative to the game folder; "@shared/..." points at /shared.
// Run: node scripts/build.mjs <game> <template> <output>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [game, tpl, dst] = process.argv.slice(2), dir = join(root, "games", game);
const at = (p) => (p.startsWith("@shared/") ? join(root, "shared", p.slice(8)) : join(dir, p));
const html = readFileSync(join(dir, tpl), "utf8").replace(/(?:\/\*inline:(.+?)\*\/|<!--inline:(.+?)-->)/g, (_, a, b) => readFileSync(at(a || b), "utf8"));
mkdirSync(dirname(join(dir, dst)), { recursive: true });
writeFileSync(join(dir, dst), html);
console.log(`games/${game}/${dst}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
