// Bundles the scene (src/scene/*.js, ES modules) and the vendored papercraft kit into ONE classic script that the
// game's text inliner can drop into its HTML: src/gen/scene.bundle.js, which sets window.FPScene.
// Run from the repo root: node games/floor-plan/scripts/bundle.mjs
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const game = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(game, 'src', 'gen', 'scene.bundle.js');
mkdirSync(dirname(out), { recursive: true });

const t0 = Date.now();
await build({
  entryPoints: [join(game, 'src', 'scene', 'index.js')],
  bundle: true, format: 'iife', minify: true, target: 'es2019', legalComments: 'none',
  outfile: out, logLevel: 'warning',
});

// the inliner replaces /*inline:...*/ markers and the page holds this inside a <script>: refuse output that breaks either
const code = readFileSync(out, 'utf8');
if (/<\/script/i.test(code) || /\/\*inline:/.test(code)) { console.error('scene.bundle.js contains </script or an inline marker'); process.exit(1); }
writeFileSync(out, `/* Floor Plan scene. Includes the papercraft kit (paperkit-2d, paper-motion), MIT License; full notice in src/vendor/papercraft/LICENSE. */\n${code}`);
console.log(`games/floor-plan/src/gen/scene.bundle.js  ${(Buffer.byteLength(code) / 1024).toFixed(0)} KB  in ${Date.now() - t0} ms`);
