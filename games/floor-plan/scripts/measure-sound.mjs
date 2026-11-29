// Floor Plan sound tooling. Run from the repo root:  node games/floor-plan/scripts/measure-sound.mjs
//   1. smoke test: sound.js loaded with no Web Audio at all, and with a throwing AudioContext; no call may throw.
//   2. writes games/floor-plan/mock/soundboard.html (soundboard template with sound.js inlined)
//   3. writes games/floor-plan/mock/measure.html (renders every sound through an OfflineAudioContext)
// Node has no Web Audio, so the measurement itself runs in a browser: serve games/floor-plan and open /mock/measure.html.
// The page leaves its table in window.__results and in the page body (peak, RMS, share of energy above 6 kHz).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const soundSrc = readFileSync(join(dir, "src/sound.js"), "utf8");

// ---- 1. smoke ----
function smoke(label, ctxGlobals) {
  const sandbox = { setTimeout, clearTimeout, ...ctxGlobals };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(soundSrc + "\nthis.FPSound = FPSound;", sandbox);
  const F = sandbox.FPSound;
  const calls = [];
  F.names.forEach((n) => calls.push(() => F.play(n)));
  calls.push(() => F.setMuted(true), () => F.setMuted(false), () => F.setVolume(0.3), () => F.setVolume("x"), () => F.music(true), () => F.music(false), () => F.init(), () => F.init(), () => F.play("nope"));
  calls.forEach((c) => c());
  F.names.forEach((n) => F.play(n));
  console.log(`smoke ok: ${label}`);
}
smoke("no audio and no init", {});
smoke("AudioContext constructor throws", { AudioContext: function () { throw new Error("blocked"); } });
smoke("AudioContext methods throw", { AudioContext: function () { return new Proxy({}, { get() { throw new Error("blocked"); } }); } });

// ---- 2. soundboard mock ----
const inline = (tpl) => tpl.replace(/\/\*inline:(.+?)\*\//g, (_, p) => readFileSync(join(dir, p), "utf8"));
mkdirSync(join(dir, "mock"), { recursive: true });
const board = inline(readFileSync(join(dir, "src/soundboard.tpl.html"), "utf8"));
writeFileSync(join(dir, "mock/soundboard.html"), board);
console.log(`mock/soundboard.html  ${(Buffer.byteLength(board) / 1024).toFixed(0)} KB`);

// ---- 3. measurement page ----
const measure = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Floor Plan sound measurement</title>
<style>body{font:13px/1.4 Consolas,monospace;padding:16px}pre{white-space:pre}</style></head>
<body><pre id="out">measuring...</pre>
<script>
/*inline:src/sound.js*/
</script>
<script>
(function () {
  var SEEDS = [1, 2, 3, 4, 5, 6];
  var db = function (x) { return 20 * Math.log10(x + 1e-12); };
  function fft(re, im) {
    var n = re.length, i, j = 0, k, t;
    for (i = 1; i < n; i++) { var bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < len / 2; k++) {
          var a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }
  function analyze(r, from, to) {
    var L = r.channels[0], R = r.channels[1], sr = r.sampleRate;
    from = Math.max(0, Math.round((from || 0) * sr)); to = Math.min(L.length, Math.round((to || L.length / sr) * sr));
    var peak = 0, i, first = -1, last = -1, thr = 0.001;
    for (i = from; i < to; i++) {
      var m = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (m > peak) peak = m;
      if (m > thr) { if (first < 0) first = i; last = i; }
    }
    if (first < 0) return { peak: -200, rms: -200, dur: 0, hi: 0, attackMs: 0, tail: -200 };
    var ss = 0, n = last - first + 1;
    for (i = first; i <= last; i++) ss += (L[i] * L[i] + R[i] * R[i]) / 2;
    var N = 1; while (N < n) N <<= 1;
    var re = new Float32Array(N), im = new Float32Array(N);
    for (i = 0; i < n; i++) re[i] = (L[first + i] + R[first + i]) / 2;
    fft(re, im);
    var tot = 0, hi = 0, binHz = sr / N;
    for (i = 1; i < N / 2; i++) { var e = re[i] * re[i] + im[i] * im[i]; tot += e; if (i * binHz >= 6000) hi += e; }
    var cum = 0, f95 = 0; for (i = 1; i < N / 2; i++) { cum += re[i] * re[i] + im[i] * im[i]; if (cum >= 0.95 * tot) { f95 = i * binHz; break; } }
    var pk = 0, pkAt = first;
    for (i = first; i <= last; i++) { var mm = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (mm > pk) { pk = mm; pkAt = i; } }
    var tl = 0; for (i = Math.max(first, last - Math.round(0.005 * sr)); i <= last; i++) tl = Math.max(tl, Math.abs(L[i]), Math.abs(R[i]));
    return { peak: db(peak), rms: db(Math.sqrt(ss / n)), dur: n / sr, hi: 100 * hi / (tot || 1), f95: f95, attackMs: 1000 * (pkAt - first) / sr, tail: db(tl) };
  }
  var f1 = function (x) { return x.toFixed(1); };
  var jobs = [];
  FPSound.names.forEach(function (n) { jobs.push({ label: n, name: n }); });
  jobs.push({ label: 'star#2', name: 'star', starN: 1 }, { label: 'star#3', name: 'star', starN: 2 });
  jobs.push({ label: 'music', name: 'music' });
  var rows = [], results = {};
  function runJob(j) {
    var per = [], p = Promise.resolve();
    (j.name === 'music' ? [1, 2] : SEEDS).forEach(function (s) {
      p = p.then(function () { return FPSound.renderOffline(j.name, { seed: s, starN: j.starN }); }).then(function (r) {
        per.push(j.name === 'music' ? analyze(r, 20.15, 40.15) : analyze(r));
      });
    });
    return p.then(function () {
      var mn = function (k) { return Math.min.apply(null, per.map(function (a) { return a[k]; })); };
      var mx = function (k) { return Math.max.apply(null, per.map(function (a) { return a[k]; })); };
      results[j.label] = { peakMin: mn('peak'), peakMax: mx('peak'), rmsMin: mn('rms'), rmsMax: mx('rms'), durMax: mx('dur'), hiMax: mx('hi'), f95Max: mx('f95'), attackMax: mx('attackMs'), tailMax: mx('tail') };
      var q = results[j.label];
      rows.push([j.label, f1(q.peakMin) + ' / ' + f1(q.peakMax), f1(q.rmsMin) + ' / ' + f1(q.rmsMax), q.durMax.toFixed(2), q.hiMax.toFixed(2), String(Math.round(q.f95Max)), f1(q.attackMax)]);
    });
  }
  var chain = Promise.resolve();
  jobs.forEach(function (j) { chain = chain.then(function () { return runJob(j); }); });
  chain.then(function () {
    var vol1 = {}, p = Promise.resolve();
    FPSound.names.concat(['music']).forEach(function (n) {
      p = p.then(function () { return FPSound.renderOffline(n, { seed: 1, volume: 1 }); }).then(function (r) { vol1[n] = n === 'music' ? analyze(r, 20.15, 40.15).peak : analyze(r).peak; });
    });
    return p.then(function () { results.__peakAtVolume1 = vol1; });
  }).then(function () {
    var head = ['sound', 'peak dBFS min/max', 'RMS dBFS min/max', 'active s', 'energy >6k %', '95% below Hz', 'to-peak ms'];
    var lines = [head].concat(rows).map(function (r) { return r.map(function (c, i) { return (c + '                    ').slice(0, [10, 20, 20, 10, 14, 14, 11][i]); }).join(''); });
    lines.push('', 'peak at volume 1.0 (seed 1): ' + Object.keys(results.__peakAtVolume1).map(function (k) { return k + ' ' + f1(results.__peakAtVolume1[k]); }).join(', '));
    window.__results = results; window.__done = true;
    document.getElementById('out').textContent = lines.join('\\n');
  }).catch(function (e) { window.__error = String(e && e.stack || e); document.getElementById('out').textContent = 'ERROR ' + window.__error; });
})();
</script></body></html>
`;
const page = inline(measure);
writeFileSync(join(dir, "mock/measure.html"), page);
console.log(`mock/measure.html  ${(Buffer.byteLength(page) / 1024).toFixed(0)} KB`);
