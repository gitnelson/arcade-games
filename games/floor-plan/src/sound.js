/* Floor Plan sound: soft paper foley and a quiet music bed, all synthesized at runtime with Web Audio.
 * Classic script, global FPSound. No network, no files. Every public call is wrapped and fails silent.
 *
 * Paper flap synthesis (noise grains, gated bed, band limits, finish rules) is adapted from the Papercraft kit
 * (paper-sound.js, "warm" voicing; kalimba and pad voices are original to this file).
 * Papercraft kit: MIT License. Copyright (c) the Papercraft authors.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
 * to permit persons to whom the Software is furnished to do so, subject to the following conditions: the above
 * copyright notice and this permission notice shall be included in all copies or substantial portions of the
 * Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 */
var FPSound = (function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : {}));
  var NAMES = ['rise', 'fold', 'pick', 'place', 'swap', 'lobby', 'stamp', 'wrong', 'solved', 'star', 'pageTurn', 'hint', 'finale', 'tap'];

  /* Final levels. Linear peak of each sound before the master chain. Tuned from measure-sound.mjs. */
  var LV = {
    flapUp: 0.38, flapDown: 0.38, rise: 1.0, fold: 1.0, pick: 1.5, lobby: 1.2, pageTurn: 1.0,
    place: 0.50, swap: 0.34, stamp: 0.50, wrong: 0.25, hint: 0.42, tap: 0.34,
    solved: 0.16, star: 0.28, finale: 0.13,
    music: 0.18
  };

  var LOOP = 20;        // music loop, seconds (48 bpm, 16 beats)
  var BEAT = 1.25;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---- DSP primitives (adapted from the Papercraft kit) ---- */

  function Biquad(type, f, q, sr) {
    var w0 = (2 * Math.PI * clamp(f, 20, sr * 0.45)) / sr, cs = Math.cos(w0), al = Math.sin(w0) / (2 * q), a0 = 1 + al, b0, b1, b2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * cs) / a0; this.a2 = (1 - al) / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  Biquad.prototype.run = function (x) {
    var y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  };

  function noiseGen(seed) {
    var s = (seed | 0) || 0x2545f491;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s | 0) / 2147483648; };
  }

  function grain(buf, sr, noise, t, amp, tau) {
    var i0 = Math.floor(t * sr), n = buf.length;
    if (i0 < 0 || i0 + 4 >= n) return;
    var d = Math.exp(-1 / Math.max(1, tau * sr)), end = Math.min(n, i0 + Math.ceil(tau * sr * 5.5) + 4), e = amp;
    for (var i = i0, j = 0; i < end; i++, j++) { buf[i] += noise() * e * (j === 0 ? 0.15 : j === 1 ? 0.5 : j === 2 ? 0.85 : 1); e *= d; }
  }

  function finish(out, sr, attack, tailFrom, peakWithin) {
    var n = out.length, na = Math.max(1, Math.round(attack * sr)), i;
    for (i = 0; i < na && i < n; i++) { var u = i / na; out[i] *= u * u * (3 - 2 * u); }
    var f0 = Math.floor(tailFrom * n), nf = Math.max(1, n - f0);
    for (i = f0; i < n; i++) { var w = 1 - (i - f0) / nf; out[i] *= w * w * (3 - 2 * w); }
    var np = Math.min(n, Math.round((peakWithin || 0.0055) * sr)), early = 1e-9;
    for (i = 0; i < np; i++) early = Math.max(early, Math.abs(out[i]));
    var knee = early * 0.42, room = early * 0.17, peak = 0, ss = 0;
    for (i = 0; i < n; i++) {
      var v = out[i], a = Math.abs(v);
      if (i >= np && a > knee) { v = (v < 0 ? -1 : 1) * (knee + room * Math.tanh((a - knee) / room)); out[i] = v; }
      peak = Math.max(peak, Math.abs(v)); ss += v * v;
    }
    var crest = peak / Math.sqrt(ss / n + 1e-12), g = (1 / early) * clamp(Math.pow(crest / 8, 0.85), 0.8, 1.25);
    for (i = 0; i < n; i++) out[i] *= g;
    return out;
  }

  /* Paper flap voicing: the kit's "warm" preset, flattened. */
  var FL = {
    downGainDb: -9, downBright: 0.9, durMin: 0.096, durMax: 0.23, durCurve: 1.4, durPitch: 0.3, durJitter: 0.035,
    pitchMin: 0.45, pitchMax: 0.74, pitchRandSt: 4.3, pitchSizeSt: 0.4,
    brightSmall: 0.95, brightLarge: 0.72, brightFrom: 0.25, brightTo: 0.75,
    bedHz: 1750, bedQ: 0.4, bedGain: 0.45, bedGainDown: 0.4,
    resHz: [1350, 2750, 4900], resQ: [1.5, 1.8, 2.0], resGain: [0.3, 0.15, 0.05], grainDirect: 0.7,
    tiltSmall: 2150, tiltLarge: 1280, tiltSmallDown: 1850, tiltLargeDown: 1200,
    lpHz: 1620, hpHz: 390, downHp: 0.78,
    decayNepers: 2.2, decayFast: 8, decayFastMix: 0.42, lumpMin: 0.2, lumpEvery: 0.022, gateEvery: 0.00035, bedSmooth: 0.35,
    grainsMin: 16, grainsMax: 38, microMin: 50, microMax: 130, grainAmp: 0.074, microAmp: 0.018, grainThin: 3.2, stopShare: 0.3,
    tick: 0.024, onsetGrains: 5, stopTick: 0.15, downTick: 1.15, downGrains: 0.5, patGain: 2.4,
    thump: 0.5, thumpHz: 430, thumpQ: 1.6, thumpDown: 0.4,
    airHz: 1100, airQ: 0.75, airLpHz: 1500, airGain: 0.55, airGainDown: 0.3, airSmall: 0.7, airRise: 0.016, airRiseDown: 0.03,
    lowHz: 190, lowQ: 1.1, lowGain: 2.2, lowFrom: 0.4, lowTau: 0.014, lowDown: 0.1,
    downSwell: 0.022, downSwellFrom: 0.3, downStop: 0.5, attackUp: 0.0032, attackDown: 0.0056
  };

  function synthFlap(size, up, pitch, T, seed, sr) {
    var F = FL, s = clamp(size, 0, 1), n = Math.ceil((T + 0.012) * sr), rng = mulberry32(seed), k, i;
    var resF = [0, 1, 2].map(function () { return 1 + (rng() * 2 - 1) * 0.06; });
    var resG = [0, 1, 2].map(function () { return 1 + (rng() * 2 - 1) * 0.18; });
    var big01 = smooth((s - F.brightFrom) / (F.brightTo - F.brightFrom));
    var bright = F.brightSmall * Math.pow(F.brightLarge / F.brightSmall, big01) * (up ? 1 : F.downBright);
    var tiltHz = (up ? F.tiltSmall * Math.pow(F.tiltLarge / F.tiltSmall, big01) : F.tiltSmallDown * Math.pow(F.tiltLargeDown / F.tiltSmallDown, big01)) * Math.pow(pitch, 0.5);
    var fs = pitch * bright, ts = 1 / Math.sqrt(fs), noise = noiseGen((rng() * 4294967296) | 0);
    var bed = new Float32Array(n), gr = new Float32Array(n), th = new Float32Array(n), out = new Float32Array(n);
    var tauE = T / F.decayNepers * (up ? 1 : 1.1), tauF = T / F.decayFast, mixF = F.decayFastMix;
    var E = function (t) { return (1 - mixF) * Math.exp(-t / tauE) + mixF * Math.exp(-t / tauF); };
    var segN = Math.max(4, Math.round((T / F.lumpEvery) * (0.8 + rng() * 0.4))), segLen = Math.ceil(n / segN);
    var gateEvery = Math.max(2, Math.round((F.gateEvery * sr) / fs)), gSmooth = 1 - Math.exp(-2.2 / gateEvery);
    var kSw = up ? 0 : Math.exp(-1 / (F.downSwell * sr));
    var v0 = up ? 0.7 + rng() * 0.3 : 0.5 + rng() * 0.3, v1 = F.lumpMin + rng() * (1 - F.lumpMin);
    var gate = 1, gTarget = 1, gateLeft = 0, sw = up ? 0 : 1 - F.downSwellFrom;
    for (i = 0; i < n; i++) {
      if (i > 0 && i % segLen === 0) { v0 = v1; v1 = F.lumpMin + rng() * (1 - F.lumpMin); }
      if (--gateLeft <= 0) { gateLeft = gateEvery; var r = noise(), r2 = r * r; gTarget = F.bedSmooth + (1 - F.bedSmooth) * 5 * r2 * r2; }
      gate += gSmooth * (gTarget - gate);
      var u = (i % segLen) / segLen;
      bed[i] = noise() * E(i / sr) * (v0 + (v1 - v0) * u * u * (3 - 2 * u)) * gate * (1 - sw);
      sw *= kSw;
    }
    var nOn = up ? F.onsetGrains : F.onsetGrains - 1;
    for (k = 0; k < nOn; k++) {
      var t0 = (up ? 0.0008 : 0.0014) + rng() * (up ? 0.0034 : 0.0036);
      grain(gr, sr, noise, t0, F.tick * (k === 0 ? 1 : 0.5 + rng() * 0.45) * (up ? 1 : F.downTick), (up ? 0.0005 + rng() * 0.0008 : 0.001 + rng() * 0.001) * ts);
    }
    var dens = up ? 1 : F.downGrains, span = 1 - Math.exp(-F.grainThin);
    var thin = function () { return (-Math.log(1 - rng() * span) / F.grainThin) * T * 0.84; };
    var tStop = T * (up ? 0.38 + rng() * 0.24 : F.downStop + rng() * 0.16);
    var left = Math.round(lerp(F.grainsMin, F.grainsMax, s) * dens);
    while (left > 0) {
      var tc = rng() < F.stopShare ? Math.max(0.003, tStop + (rng() + rng() - 1) * T * 0.11) : 0.003 + thin();
      var inCl = Math.min(left, 1 + Math.floor(rng() * rng() * 7)), width = 0.0012 + rng() * 0.006, rr = rng();
      var ac = F.grainAmp * (0.14 + rr * rr * rr) * E(tc), tg = tc;
      for (k = 0; k < inCl; k++) { grain(gr, sr, noise, tg, ac * (0.45 + 0.55 * rng()), (0.00015 + rng() * 0.0008) * ts); tg += (-Math.log(1 - rng() * 0.95) * width) / 2.2; }
      left -= inCl;
    }
    var nMic = Math.round(lerp(F.microMin, F.microMax, s) * dens);
    for (k = 0; k < nMic; k++) { var tm = 0.001 + thin() * 1.1; grain(gr, sr, noise, tm, F.microAmp * (0.2 + rng()) * E(tm), (0.0001 + rng() * 0.0003) * ts); }
    if (up) { var ks = 3 + Math.floor(rng() * 3); for (i = 0; i < ks; i++) grain(gr, sr, noise, tStop + rng() * 0.003, F.tick * F.stopTick * (0.6 + rng() * 0.4), (0.0003 + rng() * 0.0006) * ts); }
    else { var kd = 2 + Math.floor(rng() * 2); for (i = 0; i < kd; i++) grain(bed, sr, noise, tStop + rng() * 0.004, F.grainAmp * F.patGain * (0.5 + rng() * 0.5) * E(tStop), 0.0012 + rng() * 0.0014); }
    var nq = 2 + Math.floor(rng() * 4);
    for (k = 0; k < nq; k++) { var tq = tStop + 0.007 + rng() * Math.max(0, 0.88 * T - tStop - 0.007); grain(gr, sr, noise, tq, F.grainAmp * (0.25 + rng() * 0.5) * E(tq), (0.0002 + rng() * 0.0005) * ts); }
    if (s > 0.3) { var big = (s - 0.3) / 0.7, kt = 1 + Math.floor(rng() * 2); for (i = 0; i < kt; i++) grain(th, sr, noise, 0.001 + rng() * 0.004, F.thump * Math.pow(big, 1.4) * (up ? 1 : F.thumpDown), 0.0035); }

    var bpBed = new Biquad('bp', F.bedHz * fs, F.bedQ, sr), gBed = up ? F.bedGain : F.bedGainDown;
    var modes = F.resHz.map(function (h, j) { return new Biquad('bp', h * fs * resF[j], F.resQ[j], sr); });
    var gRes = F.resGain.map(function (g, j) { return g * resG[j]; });
    var aT = 1 - Math.exp((-2 * Math.PI * Math.min(tiltHz, sr * 0.45)) / sr);
    var lp1 = new Biquad('lp', F.lpHz, 0.6, sr), lp2 = new Biquad('lp', F.lpHz, 0.6, sr);
    var hp = new Biquad('hp', F.hpHz * Math.sqrt(fs) * (up ? 1 : F.downHp), 0.7, sr);
    var bpTh = new Biquad('bp', (F.thumpHz * pitch) / (0.8 + 0.4 * s), F.thumpQ, sr), tl = 0;
    for (i = 0; i < n; i++) {
      var x = gBed * bpBed.run(bed[i]) + F.grainDirect * gr[i];
      for (k = 0; k < 3; k++) x += gRes[k] * modes[k].run(gr[i]);
      tl += aT * (x - tl);
      out[i] = hp.run(lp2.run(lp1.run(tl))) + bpTh.run(th[i]);
    }
    var fA = 2 * Math.sin((Math.PI * F.airHz * Math.sqrt(pitch) * (up ? 1 : F.downBright)) / sr), qA = 1 / F.airQ;
    var tr = (up ? F.airRise : F.airRiseDown) * (0.8 + 0.4 * rng()) * (0.7 + 0.6 * s), kA = Math.exp(-1 / (tr * sr));
    var gA = (up ? F.airGain : F.airGainDown) * lerp(F.airSmall, 1, big01) * Math.E * (1 - kA);
    var aL = 1 - Math.exp((-2 * Math.PI * F.airLpHz * Math.sqrt(pitch)) / sr);
    var lowAmp = F.lowGain * Math.pow(clamp((s - F.lowFrom) / (1 - F.lowFrom), 0, 1), 0.8) * (up ? 1 : F.lowDown);
    var fT = 2 * Math.sin((Math.PI * ((F.lowHz * Math.sqrt(pitch)) / (0.8 + 0.4 * s))) / sr), qT = 1 / F.lowQ, kT = Math.exp(-1 / (F.lowTau * sr));
    var e1 = 1, e2 = 0, al = 0, ab = 0, aw = 0, lo2 = 0, lb = 0, eT = lowAmp;
    for (i = 0; i < n; i++) {
      var xn = noise();
      e2 = e2 * kA + e1; e1 *= kA;
      al += fA * ab; ab += fA * (xn - al - qA * ab);
      aw += aL * (ab - aw);
      var y = aw * e2 * gA;
      if (lowAmp > 0) { lo2 += fT * lb; lb += fT * (xn * eT - lo2 - qT * lb); eT *= kT; y += lb; }
      out[i] += y;
    }
    return finish(out, sr, up ? F.attackUp : F.attackDown, 0.82);
  }

  /* A flap with per-play random pitch, duration and seed. Peak about 1. */
  function flapBuf(sr, R, size, up) {
    var F = FL, lo = 12 * Math.log2(F.pitchMin), hi = 12 * Math.log2(F.pitchMax), mid = (lo + hi) / 2, half = (hi - lo) / 2;
    var st = clamp(mid + F.pitchSizeSt * (1 - 2 * size) + (R() * 2 - 1) * Math.min(F.pitchRandSt, half), lo, hi), pitch = Math.pow(2, st / 12);
    var dur = lerp(F.durMin, F.durMax, Math.pow(size, F.durCurve)) * Math.pow(pitch, -F.durPitch) * (1 + (R() * 2 - 1) * F.durJitter);
    return synthFlap(size, up, pitch, dur, (R() * 4294967296) >>> 0, sr);
  }

  /* A card-on-card tap, stamp, knock or tick: low-passed noise burst plus a short pitched body. Peak 1. */
  function tapBuf(sr, R, o) {
    var k = o.k || 1, n = Math.ceil(o.len * sr), out = new Float32Array(n), nz = noiseGen((R() * 4294967296) | 0);
    var bp = new Biquad('bp', o.bp * k, o.q || 1, sr), lp1 = new Biquad('lp', o.lp, 0.7, sr), lp2 = new Biquad('lp', o.lp, 0.7, sr), hp = new Biquad('hp', o.hp || 60, 0.7, sr);
    var f = o.f * k, ph = 0, ph2 = 0, i, peak = 1e-9, d2 = o.d2 || 0, a2 = o.a2 || 0;
    for (i = 0; i < n; i++) {
      var t = i / sr, env = Math.exp(-t / o.tau) + (d2 && t >= d2 ? a2 * Math.exp(-(t - d2) / o.tau) : 0);
      var x = bp.run(nz() * env) * o.nz;
      var tb = d2 && t >= d2 ? t - d2 : t, ba = d2 && t >= d2 ? a2 : 1;
      var fr = f * (1 - o.glide * (1 - Math.exp(-tb / 0.03)));
      ph += (2 * Math.PI * fr) / sr; ph2 += (2 * Math.PI * fr * 2) / sr;
      var be = Math.exp(-tb / o.bodyTau);
      x += (Math.sin(ph) * o.body + Math.sin(ph2) * (o.h2 || 0)) * be * ba;
      out[i] = hp.run(lp2.run(lp1.run(x)));
    }
    var na = Math.max(1, Math.round(0.0012 * sr)), nt = Math.round(0.012 * sr);
    for (i = 0; i < na; i++) out[i] *= i / na;
    for (i = 0; i < nt && i < n; i++) out[n - 1 - i] *= i / nt;
    for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    for (i = 0; i < n; i++) out[i] /= peak;
    return out;
  }

  var TAP = {
    place: { len: 0.16, f: 230, glide: 0.25, body: 0.55, h2: 0.15, bodyTau: 0.025, bp: 800, q: 1.0, tau: 0.014, nz: 2.2, lp: 1500, hp: 90, d2: 0.016, a2: 0.45 },
    swapA: { len: 0.12, f: 250, glide: 0.2, body: 0.5, bodyTau: 0.02, bp: 850, q: 1.0, tau: 0.012, nz: 2.0, lp: 1500, hp: 100 },
    stamp: { len: 0.55, f: 130, glide: 0.35, body: 0.8, h2: 0.6, bodyTau: 0.1, bp: 800, q: 0.7, tau: 0.05, nz: 1.4, lp: 1500, hp: 70, d2: 0.03, a2: 0.3 },
    knock: { len: 0.26, f: 190, glide: 0.12, body: 0.8, h2: 0.5, bodyTau: 0.05, bp: 600, q: 0.9, tau: 0.01, nz: 0.8, lp: 1000, hp: 80 },
    tick: { len: 0.12, f: 1500, glide: 0, body: 0.35, bodyTau: 0.011, bp: 1800, q: 5, tau: 0.002, nz: 1, lp: 3500, hp: 700 },
    tap: { len: 0.07, f: 240, glide: 0, body: 0.5, bodyTau: 0.012, bp: 1000, q: 1, tau: 0.006, nz: 1, lp: 2000, hp: 150 }
  };
  function tapOf(name, sr, R, k) { var o = {}, p = TAP[name]; for (var key in p) o[key] = p[key]; o.k = k; return tapBuf(sr, R, o); }

  /* ---- Graph ---- */

  function build(ctx, vol) {
    var g = { ctx: ctx, starN: 0, starAt: -9 };
    g.sfx = ctx.createGain();
    g.pre = ctx.createGain();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 2; comp.attack.value = 0.012; comp.release.value = 0.25;
    var lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1;
    var shaper = ctx.createWaveShaper(), curve = new Float32Array(2049), kn = 0.55, ce = 0.708;
    for (var i = 0; i < curve.length; i++) {
      var x = (i / 1024) - 1, a = Math.abs(x);
      curve[i] = (x < 0 ? -1 : 1) * (a <= kn ? a : kn + (ce - kn) * Math.tanh((a - kn) / (ce - kn)));
    }
    shaper.curve = curve;
    try { shaper.oversample = '2x'; } catch (e) { /* optional */ }
    g.master = ctx.createGain();
    g.master.gain.value = vol;
    g.sfx.connect(g.pre); g.pre.connect(comp); comp.connect(lim); lim.connect(shaper); shaper.connect(g.master); g.master.connect(ctx.destination);
    return g;
  }

  function put(g, arr, t, amp, pan) {
    var ctx = g.ctx, ab = ctx.createBuffer(1, arr.length, ctx.sampleRate), src = ctx.createBufferSource(), gn = ctx.createGain(), node = gn;
    ab.getChannelData(0).set(arr);
    src.buffer = ab; gn.gain.value = amp;
    src.connect(gn);
    if (pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = pan; gn.connect(p); node = p; }
    node.connect(g.sfx);
    src.start(Math.max(t, ctx.currentTime));
  }

  /* Felt-mallet / kalimba note: soft sine with a quiet short upper partial, low-passed. */
  function kal(g, dest, t, midi, vel, dec, R, send) {
    var ctx = g.ctx, f = mtof(midi), lp = ctx.createBiquadFilter(), end = t + dec + 0.1;
    lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.5;
    lp.connect(dest);
    if (send) lp.connect(send);
    var parts = [[1, 1, dec], [2, 0.16, dec * 0.4]];
    if (f * 3.9 < 4300) parts.push([3.9, 0.1, dec * 0.12]);
    parts.forEach(function (p) {
      var o = ctx.createOscillator(), e = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * p[0];
      e.gain.setValueAtTime(0.0001, t);
      e.gain.linearRampToValueAtTime(Math.max(0.0002, vel * p[1]), t + 0.004);
      e.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      o.connect(e); e.connect(lp);
      o.start(t); o.stop(end);
    });
  }

  function motif(g, t, R, notes, steps, vel, decs, shift, dest) {
    for (var i = 0; i < notes.length; i++) kal(g, dest || g.sfx, t + steps[i] + (R() - 0.5) * 0.012, notes[i] + shift, vel[i], decs[i], R);
  }

  /* ---- Sounds ---- */

  function jit(R, s) { return (R() * 2 - 1) * s; }
  function flap(g, t, R, size, up, amp, pan) { put(g, flapBuf(g.ctx.sampleRate, R, size, up), t, amp, pan || 0); }

  var S = {
    rise: function (g, t, R) {
      var sr = g.ctx.sampleRate, ts = [0, 0.2, 0.43, 0.7], sz = [0.35, 0.5, 0.65, 0.8], am = [0.85, 1, 1, 0.8], i;
      for (i = 0; i < 4; i++) flap(g, t + ts[i] + jit(R, 0.015), R, sz[i], true, LV.flapUp * LV.rise * am[i] * 0.75, jit(R, 0.15));
    },
    fold: function (g, t, R) {
      flap(g, t, R, 0.75, false, LV.flapDown * LV.fold * 0.9);
      flap(g, t + 0.17 + jit(R, 0.015), R, 0.3, false, LV.flapDown * LV.fold * 0.5);
    },
    pick: function (g, t, R) { flap(g, t, R, 0.12, true, LV.flapUp * LV.pick * 0.7); },
    place: function (g, t, R) { put(g, tapOf('place', g.ctx.sampleRate, R, 1 + jit(R, 0.05)), t, LV.place, jit(R, 0.1)); },
    swap: function (g, t, R) {
      var sr = g.ctx.sampleRate;
      put(g, tapOf('swapA', sr, R, 1 + jit(R, 0.05)), t, LV.swap, -0.1);
      put(g, tapOf('swapA', sr, R, 1.12 + jit(R, 0.05)), t + 0.12 + jit(R, 0.01), LV.swap * 0.8, 0.1);
    },
    lobby: function (g, t, R) { flap(g, t, R, 0.35, false, LV.flapDown * LV.lobby * 0.9); },
    stamp: function (g, t, R) { put(g, tapOf('stamp', g.ctx.sampleRate, R, 1 + jit(R, 0.04)), t, LV.stamp, 0); },
    wrong: function (g, t, R) {
      var sr = g.ctx.sampleRate, k = 1 + jit(R, 0.04);
      put(g, tapOf('knock', sr, R, k), t, LV.wrong, 0);
      put(g, tapOf('knock', sr, R, k * 0.86), t + 0.15 + jit(R, 0.012), LV.wrong * 0.85, 0);
    },
    solved: function (g, t, R) {
      var v = LV.solved, sh = jit(R, 0.2);
      motif(g, t, R, [72, 76, 79, 84], [0, 0.15, 0.31, 0.49], [v, v, v * 1.05, v * 1.15], [0.9, 0.9, 1.0, 1.5], sh);
    },
    star: function (g, t, R) {
      var now = g.ctx.currentTime;
      if (now - g.starAt > 1.0) g.starN = 0;
      g.starAt = now;
      var notes = [76, 79, 84], m = notes[Math.min(g.starN, 2)];
      g.starN++;
      kal(g, g.sfx, t, m + jit(R, 0.15), LV.star, 0.45, R);
    },
    pageTurn: function (g, t, R) {
      flap(g, t, R, 0.95, true, LV.flapUp * LV.pageTurn * 0.9);
      flap(g, t + 0.27 + jit(R, 0.015), R, 0.5, false, LV.flapDown * LV.pageTurn * 0.6);
    },
    hint: function (g, t, R) {
      var sr = g.ctx.sampleRate, k = 1 + jit(R, 0.05);
      put(g, tapOf('tick', sr, R, k), t, LV.hint, 0.1);
      put(g, tapOf('tick', sr, R, k * 0.8), t + 0.065 + jit(R, 0.005), LV.hint * 0.5, 0.1);
    },
    finale: function (g, t, R) {
      var v = LV.finale, sh = jit(R, 0.2), i;
      motif(g, t, R, [72, 76, 79, 84], [0, 0.15, 0.31, 0.49], [v * 0.9, v * 0.9, v * 0.95, v], [1.0, 1.0, 1.1, 1.3], sh);
      var ch = [67, 72, 76, 79];
      for (i = 0; i < ch.length; i++) kal(g, g.sfx, t + 0.95 + i * 0.03, ch[i] + sh, v * 0.8, 1.55, R);
      /* soft pad swell under the chord */
      var ctx = g.ctx, e = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 900;
      e.gain.setValueAtTime(0.0001, t + 0.6);
      e.gain.linearRampToValueAtTime(v * 0.22, t + 1.3);
      e.gain.linearRampToValueAtTime(0.0001, t + 2.55);
      lp.connect(e); e.connect(g.sfx);
      [60, 64, 67].forEach(function (m) {
        var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m + sh);
        o.connect(lp); o.start(t + 0.6); o.stop(t + 2.6);
      });
    },
    tap: function (g, t, R) { put(g, tapOf('tap', g.ctx.sampleRate, R, 1 + jit(R, 0.06)), t, LV.tap, 0); }
  };

  /* ---- Music: warm sine pad plus a few soft mallet notes, 20 s loop, 48 bpm ---- */

  var CHORDS = [[48, 55, 59, 64], [45, 55, 60, 64], [41, 53, 57, 64], [43, 50, 59, 62]];
  var TUNE = [[1, 79], [2.5, 76], [5, 74], [7.5, 72], [9, 69], [10.5, 72], [13, 71], [14.5, 67]];

  function mkMusicBus(g) {
    var ctx = g.ctx, bus = ctx.createGain(), send = ctx.createGain(), dl = ctx.createDelay(1.5), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
    dl.delayTime.value = BEAT / 2; fb.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 1300; wet.gain.value = 0.45;
    send.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(bus);
    bus.connect(g.pre);
    bus.send = send;
    return bus;
  }

  function padNote(g, bus, t, midi, vel) {
    var ctx = g.ctx, e = ctx.createGain(), lp = ctx.createBiquadFilter(), f = mtof(midi), end = t + 7.2;
    lp.type = 'lowpass'; lp.frequency.value = 1100;
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(vel, t + 1.8);
    e.gain.setValueAtTime(vel, t + 4.0);
    e.gain.linearRampToValueAtTime(0.0001, t + 7.0);
    lp.connect(e); e.connect(bus);
    [-3, 3].forEach(function (c) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = c;
      o.connect(lp); o.start(t); o.stop(end);
    });
  }

  function schedLoop(g, bus, t0, R) {
    var b, i, bar = BEAT * 4;
    for (b = 0; b < 4; b++) {
      for (i = 0; i < CHORDS[b].length; i++) padNote(g, bus, t0 + b * bar + i * 0.05, CHORDS[b][i], 0.085 * LV.music * (i === 0 ? 1.1 : i === 3 ? 0.7 : 0.9));
    }
    for (i = 0; i < TUNE.length; i++) {
      var t = t0 + TUNE[i][0] * BEAT + (R() - 0.5) * 0.06;
      kal(g, bus, t, TUNE[i][1], 0.14 * LV.music * (0.8 + R() * 0.3), 2.2, R, bus.send);
    }
  }

  /* ---- Live state ---- */

  var G = null, vol = 0.7, muted = false, wantMusic = false;
  var M = { bus: null, timer: null, nextAt: 0 };
  var lastAt = {};

  function musicPump() {
    try {
      if (!G || !M.bus) return;
      var now = G.ctx.currentTime;
      if (M.nextAt < now) M.nextAt = now + 0.1;
      while (M.nextAt < now + 4) { schedLoop(G, M.bus, M.nextAt, Math.random); M.nextAt += LOOP; }
      M.timer = setTimeout(musicPump, 1000);
    } catch (e) { /* silent */ }
  }
  function musicStart() {
    try {
      if (!G || M.bus) return;
      var now = G.ctx.currentTime;
      M.bus = mkMusicBus(G);
      M.bus.gain.setValueAtTime(0.0001, now);
      M.bus.gain.linearRampToValueAtTime(1, now + 2.5);
      M.nextAt = now + 0.15;
      musicPump();
    } catch (e) { M.bus = null; }
  }
  function musicStop() {
    try {
      if (M.timer) { clearTimeout(M.timer); M.timer = null; }
      var bus = M.bus;
      M.bus = null;
      if (!bus || !G) return;
      var now = G.ctx.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.setTargetAtTime(0, now, 0.1);
      setTimeout(function () { try { bus.disconnect(); } catch (e) { /* silent */ } }, 1200);
    } catch (e) { /* silent */ }
  }

  function resume(ctx) {
    try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { /* blocked */ }); } catch (e) { /* silent */ }
  }

  function init() {
    try {
      if (G) { if (G.ctx.state !== 'running') resume(G.ctx); return; }
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      G = build(ctx, muted ? 0 : vol);
      if (ctx.state !== 'running') resume(ctx);
      if (wantMusic) musicStart();
    } catch (e) { G = null; }
  }

  function play(name) {
    try {
      if (!G || muted || !S[name]) return;
      if (G.ctx.state !== 'running') { resume(G.ctx); return; }
      var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (lastAt[name] !== undefined && now - lastAt[name] < 80) return;
      lastAt[name] = now;
      S[name](G, G.ctx.currentTime + 0.01, Math.random);
    } catch (e) { /* silent */ }
  }

  function setMuted(b) {
    try {
      muted = !!b;
      if (!G) return;
      var now = G.ctx.currentTime;
      G.master.gain.cancelScheduledValues(now);
      G.master.gain.setValueAtTime(G.master.gain.value, now);
      G.master.gain.setTargetAtTime(muted ? 0 : vol, now, 0.01);
    } catch (e) { /* silent */ }
  }

  function setVolume(v) {
    try {
      v = Number(v);
      vol = isFinite(v) ? clamp(v, 0, 1) : vol;
      if (!G || muted) return;
      var now = G.ctx.currentTime;
      G.master.gain.cancelScheduledValues(now);
      G.master.gain.setValueAtTime(G.master.gain.value, now);
      G.master.gain.setTargetAtTime(vol, now, 0.02);
    } catch (e) { /* silent */ }
  }

  function music(on) {
    try {
      wantMusic = !!on;
      if (!G) return;
      if (wantMusic) musicStart(); else musicStop();
    } catch (e) { /* silent */ }
  }

  /* Test hook: render one sound (or 'music') through the same chain in an OfflineAudioContext. Never used by the game. */
  function renderOffline(name, o) {
    o = o || {};
    var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var sr = o.sampleRate || 48000, seconds = o.seconds || (name === 'music' ? 41 : 3.6);
    var ctx = new OAC(2, Math.ceil(seconds * sr), sr), g = build(ctx, o.volume === undefined ? 0.7 : o.volume), R = mulberry32(o.seed || 1);
    if (o.starN) { g.starN = o.starN; g.starAt = 0.0; }
    if (name === 'music') {
      var bus = mkMusicBus(g);
      bus.gain.setValueAtTime(0.0001, 0);
      bus.gain.linearRampToValueAtTime(1, 2.5);
      schedLoop(g, bus, 0.15, R); schedLoop(g, bus, 0.15 + LOOP, R);
    } else {
      S[name](g, 0.05, R);
    }
    return ctx.startRendering().then(function (buf) { return { sampleRate: sr, channels: [buf.getChannelData(0), buf.getChannelData(1)] }; });
  }

  return { init: init, play: play, setMuted: setMuted, setVolume: setVolume, music: music, names: NAMES.slice(), renderOffline: renderOffline };
})();
