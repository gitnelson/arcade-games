// Inlines files into a template. A line containing  /*inline:path*/  or  <!--inline:path-->
// is replaced by that file's contents. Run: node scripts/build.mjs <template> <output>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [tpl, dst] = process.argv.slice(2);
const html = readFileSync(join(root, tpl), "utf8").replace(/(?:\/\*inline:(.+?)\*\/|<!--inline:(.+?)-->)/g,
  (_, a, b) => readFileSync(join(root, a || b), "utf8"));
mkdirSync(dirname(join(root, dst)), { recursive: true });
writeFileSync(join(root, dst), html);
console.log(`${dst}  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
