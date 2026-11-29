// Swaps the board painting inside the built page, with no rebuild. Needs only Node.
//   node games/long-odds/scripts/swap-board.mjs <name> [out.html]
// <name> is a file in art/boards without its extension, for example board-conference.
// With no out path the built page dist/long-odds.html is changed in place.
// A full rebuild puts back whatever is in art/webp/board.webp, so copy the board there too to keep it.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), ".."), boards = join(dir, "art/boards");
const [name, out] = process.argv.slice(2);
const have = readdirSync(boards).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5));
if (!have.includes(name)) { console.error("Usage: swap-board.mjs <name> [out.html]\nBoards: " + have.join(", ")); process.exit(1); }
const page = join(dir, "dist/long-odds.html"), html = readFileSync(page, "utf8");
const entry = /"board":"data:image\/webp;base64,[^"]*"/;
if (!entry.test(html)) { console.error("No board painting found in " + page); process.exit(1); }
const dst = out ? resolve(out) : page;
writeFileSync(dst, html.replace(entry, () => '"board":"data:image/webp;base64,' + readFileSync(join(boards, name + ".webp")).toString("base64") + '"'));
console.log("Board set to " + name + " in " + dst);
