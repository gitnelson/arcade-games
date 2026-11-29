// Floor Plan scene: the canvas engine. A camera pitched down into a paper world with a mild perspective, cards
// standing on hinges at their bases (rotation about the crease only), cast shadows along the key in the world's own
// shadow color, contact pools, a tilt-shift band baked into each print, and a printed ground projected once per size.
// Written on the papercraft kit (paperkit-2d, paper-motion) following web-2d.md section 3; no walking hero, so this is
// its own loop rather than the 2D template harness.
import * as P2 from '../vendor/papercraft/paperkit-2d.js';
import { FlapSpring, windSway, Spring } from '../vendor/papercraft/paper-motion.js';

export { P2, FlapSpring, windSway, Spring };

export const PITCH = 44 * Math.PI / 180;
export const sinP = Math.sin(PITCH), cosP = Math.cos(PITCH);
export const DIST = 70;

export function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

// ctx.filter is missing (or a no-op) in older Safari: test that a blur really spreads a pixel.
let FILTER_OK = null;
export function filterOK() {
  if (FILTER_OK !== null) return FILTER_OK;
  try {
    const a = mk(9, 9), b = mk(9, 9), ax = a.getContext('2d'), bx = b.getContext('2d', { willReadFrequently: true });
    ax.fillStyle = '#fff'; ax.fillRect(4, 4, 1, 1);
    if (!('filter' in bx)) return (FILTER_OK = false);
    bx.filter = 'blur(2px)'; bx.drawImage(a, 0, 0); bx.filter = 'none';
    FILTER_OK = bx.getImageData(1, 4, 1, 1).data[3] > 0;
  } catch (e) { FILTER_OK = false; }
  return FILTER_OK;
}

/** Blur src into a new canvas of the same size plus pad on every side (filter, or a down/up-sample without it). */
export function blurred(src, px, pad, filter = '') {
  const c = mk(src.width + 2 * pad, src.height + 2 * pad), x = c.getContext('2d');
  if (filterOK()) {
    x.filter = ((px > 0.4 ? `blur(${px.toFixed(2)}px) ` : '') + filter).trim() || 'none';
    x.drawImage(src, pad, pad); x.filter = 'none';
  } else if (px > 0.8) {
    const f = Math.max(0.12, 1 / (1 + px * 0.7)), t = mk(c.width * f, c.height * f), tx = t.getContext('2d');
    tx.imageSmoothingEnabled = true; tx.drawImage(src, pad * f, pad * f, src.width * f, src.height * f);
    x.imageSmoothingEnabled = true; x.drawImage(t, 0, 0, c.width, c.height);
  } else x.drawImage(src, pad, pad);
  return c;
}

/** A soft blur from down- and up-sampling (no ctx.filter): for shadows, which need softness, not accuracy. */
export function softBlur(src, px) {
  const f = Math.max(0.1, Math.min(1, 1.6 / Math.max(1, px))), t = mk(src.width * f, src.height * f), tx = t.getContext('2d');
  tx.imageSmoothingEnabled = true; tx.imageSmoothingQuality = 'medium'; tx.drawImage(src, 0, 0, t.width, t.height);
  const c = mk(src.width, src.height), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'medium'; x.drawImage(t, 0, 0, c.width, c.height);
  return c;
}

/** Multiply a color into a canvas's own pixels (the mood tint), keeping its alpha. */
export function tintInPlace(c, color, a) {
  if (!a) return c;
  const x = c.getContext('2d'), keep = mk(c.width, c.height);
  keep.getContext('2d').drawImage(c, 0, 0);
  x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = a; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(keep, 0, 0); x.restore();
  return c;
}

export function silhouette(src, color) {
  const c = mk(src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}

export function createEngine(canvas) {
  const g = canvas.getContext('2d');
  const E = {
    canvas, g, F: null, mood: null, t: 0, pieces: [], decks: [], sheet: P2.paperSheet({ size: 256, color: '#fbf4e8', seed: 9 }),
    groundSheet: null, groundBounds: null, groundLayer: null, groundExtra: null, hooks: { floor: [], air: [], post: [] },
  };
  const wrap = (d) => Math.max(0, (d + 0.3) / 1.3);

  E.proj = (x, y, z) => { const F = E.F, k = DIST / (DIST - z * cosP); return [F.CX + x * F.S * k, F.CY + (z * sinP - y * cosP) * F.S * k, k]; };
  E.zAt = (fy) => { const F = E.F, v = (fy * F.H - F.CY) / F.S; return v * DIST / (sinP * DIST + v * cosP); };
  E.blurAt = (fy) => { const F = E.F; if (!F.blur) return 0; const d = Math.max(0, Math.abs(fy - F.focusY) - F.band / 2); return F.maxBlur * Math.min(1, d / F.ramp); };
  E.unitL = () => { const L = E.mood.L, n = Math.hypot(...L); return L.map((v) => v / n); };

  // ---- pieces --------------------------------------------------------------------------------------------------
  /** A hinge carrying one or more printed layers (doll parts, a panel and what hangs on it), drawn back to front. */
  E.piece = (o) => {
    const p = {
      id: E.pieces.length, x: 0, y: 0, z: 0, layers: [], sway: 0, yaw: 0, slotted: false, sharp: false, cast: true,
      hideFlat: false, host: null, hostH: 0, wait: 0, pending: false, alpha: 1, visible: true, ghost: null, wob: null,
      lift: 0, hop: 0, after: null, size: 0.3, ...o,
    };
    p.cy = Math.cos(p.yaw);
    p.spring = new FlapSpring({ p: 0, size: p.size });
    E.pieces.push(p);
    return p;
  };

  /** Bake a piece's sprites for the current framing and mood: blurred + graded print, shade and back copies, shadow. */
  E.bake = (p) => {
    const F = E.F, M = E.mood, q = p.layers[0].raw.pxPerUnit;
    let fy = 0.5;
    { const ub = unionBox(p), [, by, k] = E.proj(p.x, p.y + (p.host ? p.hostH : 0), p.z); fy = (by - (ub.y0 + ub.y1) * 0.5 * cosP * F.S * k) / F.H; }
    const blurPx = p.sharp ? 0 : E.blurAt(fy) * q / (F.S * DIST / (DIST - p.z * cosP));
    const kraft = P2.mix('#c9a77c', '#b8936a', 0.3);
    for (const L of p.layers) {
      // grade, tint, shade copy and kraft back in ONE pixel pass over the print (no ctx.filter chains: those run in
      // software on machines without a GPU and cost ~70 ms a sprite there, measured), then blur only if the lens needs it
      const back = p.noBack ? null : P2.mix(L.raw.mean || kraft, kraft, 0.65);
      const sp0 = gradeSprites(L.raw.canvas, M, back);
      const pad = blurPx > 0.4 ? Math.ceil(blurPx * 2 + 3) : 0;
      const fin = (c) => (c && pad ? blurred(c, blurPx, pad) : c);
      L.spr = { img: fin(sp0.img), dark: fin(sp0.dark), back: fin(sp0.back), pad, q };
    }
    if (p.cast) {
      const ub = unionBox(p), qs = q / 4, sb = Math.max(1.5, 0.04 * Math.min(ub.h, 3.5) * qs * 2) + blurPx / 2, sp = Math.ceil(sb * 2 + 3);
      const c = mk(ub.w * qs + 2 * sp, ub.h * qs + 2 * sp), x = c.getContext('2d');
      for (const L of p.layers) if (!L.noShadow) { const b = L.raw.box; x.drawImage(L.raw.canvas, (b.x0 + L.dx - ub.x0) * qs + sp, (ub.y1 - b.y1) * qs + sp, b.w * qs, b.h * qs); }
      x.globalCompositeOperation = 'source-in'; x.fillStyle = M.shadow; x.fillRect(0, 0, c.width, c.height);
      const s = softBlur(c, sb);
      p.shadow = { c: s, sp, qs, box: ub };
    } else p.shadow = null;
  };
  // one pass: graded + tinted print, the shade silhouette, the kraft back with the paper sheet multiplied in
  let sheetPx = null;
  function gradeSprites(src, M, backColor) {
    const w = src.width, h = src.height, sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const G = M.grade || { sat: 1, con: 1, bri: 1 }, s = G.sat, c = G.con, br = G.bri;
    const [tr, tg, tb] = P2.toRGB(M.tint), ta = M.tintA || 0, mr = 1 - ta + ta * tr / 255, mg = 1 - ta + ta * tg / 255, mb = 1 - ta + ta * tb / 255;
    const [dr, dg, db] = P2.toRGB(M.dark), bk = backColor ? P2.toRGB(backColor) : null;
    if (!sheetPx) { const sc = E.sheet.getContext('2d'); sheetPx = sc.getImageData(0, 0, E.sheet.width, E.sheet.height); }
    const SW = sheetPx.width, SH = sheetPx.height, SD = sheetPx.data;
    const out = (n) => { const cv = mk(w, h), cx = cv.getContext('2d'); return [cv, cx, cx.createImageData(w, h)]; };
    const [ic, ix, id] = out(), [dc, dx, dd] = out(), B = bk ? out() : null;
    const o = id.data, od = dd.data, ob = B ? B[2].data : null;
    for (let y = 0, i = 0; y < h; y++) {
      const row = (y % SH) * SW;
      for (let x = 0; x < w; x++, i += 4) {
        const a = sd[i + 3]; if (!a) continue;
        let r = sd[i], g = sd[i + 1], b = sd[i + 2];
        const r1 = (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b;
        const g1 = (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b;
        const b1 = (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b;
        o[i] = ((r1 - 128) * c + 128) * br * mr; o[i + 1] = ((g1 - 128) * c + 128) * br * mg; o[i + 2] = ((b1 - 128) * c + 128) * br * mb; o[i + 3] = a;
        od[i] = dr; od[i + 1] = dg; od[i + 2] = db; od[i + 3] = a;
        if (ob) { const t = (row + (x % SW)) * 4; ob[i] = bk[0] * SD[t] / 255 * br * mr; ob[i + 1] = bk[1] * SD[t + 1] / 255 * br * mg; ob[i + 2] = bk[2] * SD[t + 2] / 255 * br * mb; ob[i + 3] = a; }
      }
    }
    ix.putImageData(id, 0, 0); dx.putImageData(dd, 0, 0); if (B) B[1].putImageData(B[2], 0, 0);
    return { img: ic, dark: dc, back: B ? B[0] : null };
  }
  function unionBox(p) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const L of p.layers) { if (L.noShadow && p.layers.length > 1) continue; const b = L.raw.box; x0 = Math.min(x0, b.x0 + L.dx); x1 = Math.max(x1, b.x1 + L.dx); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  E.unionBox = unionBox;

  // ---- the printed ground ----------------------------------------------------------------------------------------
  /** sheet: a canvas of the ground in world coords: (x - b.x0) * b.q, (z - b.z0) * b.q. */
  E.setGround = (sheet, bounds) => { E.groundSheet = sheet; E.groundBounds = bounds; E.groundLayer = null; };
  E.buildGroundLayer = () => {
    const F = E.F, M = E.mood, c = mk(F.W, F.H), x = c.getContext('2d');
    x.fillStyle = M.groundFill || '#e6d6b8'; x.fillRect(0, 0, c.width, c.height);
    const sh = E.groundSheet, b = E.groundBounds;
    if (sh) {
      x.imageSmoothingQuality = 'medium';
      if (filterOK()) x.filter = M.filter;
      const N = 140, dz = (b.z1 - b.z0) / N;
      for (let i = 0; i < N; i++) {
        const z0 = b.z0 + i * dz, z1 = z0 + dz, [, y0] = E.proj(0, 0, z0), [, , k] = E.proj(0, 0, (z0 + z1) / 2), [, y2] = E.proj(0, 0, z1);
        if (y2 < -2 || y0 > F.H + 2) continue;
        x.drawImage(sh, 0, (z0 - b.z0) * b.q, sh.width, dz * b.q, F.CX + b.x0 * F.S * k, y0, (b.x1 - b.x0) * F.S * k, y2 - y0 + 0.75);
      }
      x.filter = 'none';
    }
    tintInPlace(c, M.tint, M.tintA);
    if (M.groundTint) tintInPlace(c, M.groundTint[0], M.groundTint[1]);
    for (const f of E.hooks.groundPaint || []) f(x);
    if (F.blur) {
      const bl = blurred(c, F.maxBlur, 0), bx = bl.getContext('2d');
      bx.globalCompositeOperation = 'destination-in';
      const gr = bx.createLinearGradient(0, 0, 0, F.H);
      for (let i = 0; i <= 24; i++) gr.addColorStop(i / 24, `rgba(0,0,0,${(E.blurAt(i / 24) / F.maxBlur).toFixed(3)})`);
      bx.fillStyle = gr; bx.fillRect(0, 0, F.W, F.H);
      x.drawImage(bl, 0, 0);
    }
    E.groundLayer = c;
  };

  // ---- drawing ---------------------------------------------------------------------------------------------------
  const pool = (() => { const c = mk(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c; })();
  let poolTint = null, poolMood = null;
  function poolSprite() { if (poolMood !== E.mood) { poolTint = silhouette(pool, E.mood.shadow); poolMood = E.mood; } return poolTint; }

  E.state = (p) => {
    const sway = p.sway ? windSway(E.t, p.x, p.z, { amp: 1.4 * p.sway, heroHeight: 3.4 }) * (E.still ? 0 : 1) : 0;
    let wob = 0;
    if (p.wob) { const u = E.t - p.wob.t0; if (u > p.wob.dur) p.wob = null; else wob = p.wob.A * Math.exp(-u * 3.2) * Math.sin(u * Math.PI * 2 * 3.1); }
    const sp = p.spring.p;
    const phi = (1 - sp) * Math.PI / 2 + (sway + wob) * Math.min(1, sp);
    let y = p.y + p.lift + p.hop, z = p.z;
    if (p.host) { const hp = p.host.spring.p, hphi = (1 - hp) * Math.PI / 2; y += p.hostH * Math.cos(hphi); z += p.hostH * Math.sin(hphi); }
    const [bx, by, k] = E.proj(p.x, y, z);
    return { p, phi, k: Math.cos(phi + PITCH), bx, by, s: E.F.S * k, y, z, sp };
  };

  function drawShadow(s, alpha = 1) {
    const { p, phi } = s, sh = p.shadow, open01 = Math.min(1, Math.max(0, s.sp)); if (!sh || open01 < 0.02) return;
    const L = E.unitL(), a = -Math.cos(phi) * L[0] / L[1], bz = Math.sin(phi) - Math.cos(phi) * L[2] / L[1];
    const up = p.lift + p.hop;   // a lifted figure's shadow stays on the floor, shifted along the light
    const [bx, by, k] = E.proj(p.x - up * L[0] / L[1], s.y - p.lift - p.hop, s.z - up * L[2] / L[1]);
    const Sk = E.F.S * k, qs = sh.qs, sp = sh.sp, box = sh.box;
    const A = Sk * p.cy / qs, Cc = -Sk * a / qs, Dd = -Sk * sinP * bz / qs;
    g.globalAlpha = E.mood.shadowA * open01 * alpha * p.alpha * (1 / (1 + up * 0.8));
    g.setTransform(A, 0, Cc, Dd, bx + Sk * p.cy * box.x0 + Sk * a * box.y1 - sp * A - sp * Cc, by + Sk * sinP * bz * box.y1 - sp * Dd);
    g.drawImage(sh.c, 0, 0);
  }
  function drawContact(s, alpha = 1) {
    const { p } = s, o = Math.min(1, Math.max(0, s.sp)); if (o < 0.05 || !p.shadow) return;
    const up = p.lift + p.hop, box = p.shadow.box;
    const [bx, by, k] = E.proj(p.x, s.y - up, s.z), Sk = E.F.S * k;
    const w = box.w * Sk * p.cy * 0.52 * (p.poolW || 1), h = Math.max(2, 0.42 * Sk * sinP), cx = bx + Sk * p.cy * (box.x0 + box.x1) / 2 + w * 0.08;
    g.setTransform(w, 0, 0, h, cx, by); g.globalAlpha = 0.62 * o * alpha * p.alpha / (1 + up * 2.5); g.drawImage(poolSprite(), -1, -1, 2, 2);
  }
  E.drawShadow = drawShadow; E.drawContact = drawContact;

  function drawPiece(s, alpha = 1) {
    const { p, phi, k } = s;
    if (Math.abs(k) < 0.004) return;
    if (p.hideFlat && s.sp < 0.02) return;
    const L = E.unitL(), front = k > 0;
    const nL = front ? -Math.sin(phi) * L[1] + Math.cos(phi) * L[2] * p.cy - Math.sin(p.yaw) * L[0] : Math.sin(phi) * L[1] - Math.cos(phi) * L[2];
    const lit = Math.min(1, 0.62 + 0.3 * wrap(nL) + 0.12 * Math.max(0, k));
    const shadeA = Math.min(0.9, (1 - lit) * 0.9);
    for (const Ly of p.layers) {
      if (Ly.hidden) continue;
      const spr = Ly.spr; if (!spr) continue;
      const [bx, by, kk] = E.proj(p.x + Ly.dx * p.cy, s.y, s.z + Ly.dz), Sk = E.F.S * kk, sx = Sk * p.cy, q = spr.q, pad = spr.pad, box = Ly.raw.box;
      const kx = Math.cos(phi + PITCH);
      g.setTransform(sx / q, 0, 0, kx * Sk / q, bx + sx * box.x0 - pad * sx / q, by - kx * Sk * box.y1 - kx * pad * Sk / q);
      g.globalAlpha = alpha * p.alpha;
      const im = front ? spr.img : (spr.back || spr.img);
      if (Ly.drop && front) {   // a card glued onto another: a short soft shadow on what lies under it
        const m = g.getTransform(); g.globalAlpha = 0.28 * alpha * p.alpha;
        g.setTransform(m.a, m.b, m.c, m.d, m.e + 0.07 * Sk * (-L[0] > 0 ? 1 : -1), m.f + 0.06 * Sk);
        g.drawImage(spr.dark, 0, 0); g.setTransform(m); g.globalAlpha = alpha * p.alpha;
      }
      g.drawImage(im, 0, 0);
      if (shadeA > 0.005) { g.globalAlpha = shadeA * alpha * p.alpha; g.drawImage(spr.dark, 0, 0); }
      if (p.slotted && front && k > 0.2) {
        g.setTransform(sx * 0.16 / q, 0, 0, kx * Sk / q, bx + sx * 0.16 * box.x0 - pad * sx * 0.16 / q, by - kx * Sk * box.y1 - kx * pad * Sk / q);
        g.globalAlpha = alpha * p.alpha; g.drawImage(spr.img, 0, 0); g.globalAlpha = Math.min(0.9, shadeA + 0.22) * alpha * p.alpha; g.drawImage(spr.dark, 0, 0);
      }
    }
    g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
  }
  E.drawPiece = drawPiece;

  E.render = () => {
    const F = E.F;
    if (!E.groundLayer) E.buildGroundLayer();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low';   // 'medium' costs ~4x a frame in Chrome (measured); prints are made near on-screen size
    g.drawImage(E.groundLayer, 0, 0);
    const st = [];
    for (const p of E.pieces) if (p.visible && p.layers[0].spr) st.push(E.state(p));
    for (const f of E.hooks.floor) { f(g); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
    for (const d of E.decks) if (d.shadow) { g.save(); d.shadow(g); g.restore(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    for (const s of st) if (!s.p.host && s.p.cast) { drawShadow(s); if (s.p.ghost) drawGhost(s, drawShadow); }
    for (const s of st) if (!s.p.host && s.p.cast) { drawContact(s); if (s.p.ghost) drawGhost(s, drawContact); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    const flat = st.filter((s) => s.k <= 0).sort((a, b) => b.z - a.z), up = st.filter((s) => s.k > 0).sort((a, b) => a.z - b.z || a.p.id - b.p.id);
    const order = [...flat, ...up];
    for (const d of E.decks) { const at = order.findIndex((s) => !s.deck && s.k > 0 && s.z > d.z + 1e-3); order.splice(at < 0 ? order.length : at, 0, { deck: d }); }
    for (const s of order) {
      if (s.deck) { g.save(); s.deck.draw(g); g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; continue; }
      if (s.p.host && s.p.cast) { drawShadow(s); drawContact(s); }
      if (s.p.ghost) drawGhost(s, drawPiece);
      drawPiece(s, s.p.ghost ? 1 - s.p.ghost.a : 1);
      if (s.p.after) { g.save(); s.p.after(g, s); g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
    }
    for (const f of E.hooks.air) { g.save(); f(g); g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
    const M = E.mood;
    const vg = g.createRadialGradient(F.W / 2, F.H / 2, Math.min(F.W, F.H) * 0.45, F.W / 2, F.H / 2, Math.max(F.W, F.H) * 0.75);
    vg.addColorStop(0, P2.rgba(M.vignette[0], 0)); vg.addColorStop(1, P2.rgba(M.vignette[0], M.vignette[1]));
    g.fillStyle = vg; g.fillRect(0, 0, F.W, F.H);
    for (const f of E.hooks.post) { g.save(); f(g); g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }
  };
  // a reduced-motion cross-fade: the piece drawn once more at its old place, fading out
  function drawGhost(s, fn) {
    const gh = s.p.ghost, p = s.p, ox = p.x, oz = p.z;
    p.x = gh.x; p.z = gh.z;
    try { fn(E.state(p), gh.a); } finally { p.x = ox; p.z = oz; }
  }
  return E;
}
