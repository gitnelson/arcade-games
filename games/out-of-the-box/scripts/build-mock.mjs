// Writes dist/out-of-the-box-mock.html: mock/box.html with its three paintings inlined, so the
// one file can be shared and opened with a double-click. Run by the build (see "prebuild" in game.json).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let n = 0;
const html = readFileSync(join(dir, "mock/box.html"), "utf8").replace(/url\(\.\.\/(art\/webp\/[\w-]+\.webp)\)/g, (_, p) => {
  n++;
  return "url(data:image/webp;base64," + readFileSync(join(dir, p)).toString("base64") + ")";
});
if (/url\(\.\.\//.test(html)) throw new Error("mock/box.html still points at a file outside itself");
mkdirSync(join(dir, "dist"), { recursive: true });
writeFileSync(join(dir, "dist/out-of-the-box-mock.html"), html);
console.log(`${n} paintings inlined -> games/out-of-the-box/dist/out-of-the-box-mock.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
