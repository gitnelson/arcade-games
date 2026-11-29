// Floor Plan scene: the office's printed pieces. Every piece is a cut outline plus a layered print (P.layer per cut
// part: lip on the lit edges, a short warm shadow underneath), the paper multiplied in, and the kit's cut edge.
import { P2 } from './engine.js';
import { PAL } from './palette.js';

const { mix, shade, rgba, fillLeaf, fillLimb, fromDrawing } = P2;
export const FONT = '"Trebuchet MS","Segoe UI","Helvetica Neue",Arial,sans-serif';

// ---- primitives in shape units (y up); each ADDS a subpath, callers fill --------------------------------------
export function pR(g, x, y, w, h, r = 0) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); if (r) g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r); if (r) g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); if (r) g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); if (r) g.arcTo(x, y, x + r, y, r); g.closePath();
}
export function pE(g, x, y, rx, ry, rot = 0) { g.moveTo(x + Math.cos(rot) * rx, y + Math.sin(rot) * rx); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
export function pP(g, pts) { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
export const R = (g, ...a) => { g.beginPath(); pR(g, ...a); g.fill(); };
export const El = (g, ...a) => { g.beginPath(); pE(g, ...a); g.fill(); };
export const Po = (g, pts) => { g.beginPath(); pP(g, pts); g.fill(); };
export const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export function rrPts(x, y, w, h, r, seg = 4) {
  const out = [], c = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= seg; i++) { const a = a0 + (Math.PI / 2) * (i / seg); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
}
export function circlePts(cx, cy, r, n = 40) { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; }

/** Text printed flat on a card, in shape units (center x, baseline y); squeezed to maxW if it would not fit. */
export function printText(P, str, x, y, size, color, { weight = 700, maxW = 0, align = 'center', spacing = 0 } = {}) {
  P.draw((g) => {
    const ppu = 1 / P.px;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = `${weight} ${(size * ppu).toFixed(2)}px ${FONT}`;
    g.textAlign = align; g.textBaseline = 'alphabetic';
    try { if (spacing && 'letterSpacing' in g) g.letterSpacing = `${(spacing * ppu).toFixed(2)}px`; } catch (e) { /* older canvas */ }
    const w = g.measureText(str).width, sx = maxW && w > maxW * ppu ? (maxW * ppu) / w : 1;
    g.translate((x - P.box.x0) * ppu, (P.box.y1 - y) * ppu); g.scale(sx, 1);
    g.fillStyle = color; g.fillText(str, 0, 0);
  });
}

/**
 * A cut piece from parts: [color, fn(g, col), layerOpts]. fn fills its own shapes (several fills = one layer); col(c)
 * switches color mid-part in the print pass (ignored for the cut). opts.print: a flat printed detail (no cut, no
 * layer effects). opts.nocut: printed as a layer but not part of the silhouette.
 */
export function cutPiece(name, w, h, parts, { finish = true, res = 70, speckle = 0.1, at = null } = {}) {
  // at: [x, y] places the piece (drawn in local units, base on y = 0) at that spot on its card
  const [ox, oy] = at || [0, 0];
  const pts = fromDrawing((g) => {
    for (const [, fn, o] of parts) if (!(o && (o.print || o.nocut))) { g.save(); fn(g, () => {}); g.restore(); }
  }, { w, h, res, simplify: 0.7, name }).map(([x, y]) => [x + ox, y + oy]);
  const paint = (P) => {
    for (const [c, fn, o] of parts) {
      const col = (cc) => { P._g.fillStyle = cc; P._g.strokeStyle = cc; };
      if (o && o.print) P.draw((g) => { P._g = g; g.translate(ox, oy); g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; fn(g, col); });
      else P.layer((g) => { P._g = g; g.translate(ox, oy); fn(g, col); }, c, o || {});
    }
    if (finish) { P.marks('dot', { color: '#2a1608', alpha: speckle, size: 0.022, density: 0.35 }); P.innerShade('#3a2010', { alpha: 0.26, blurPx: 7 }); }
  };
  return { pts, paint };
}

/** Print a spec { pts, paint, holes } with the base contact darkening and the cut edge (no edge on the hinge fold). */
// The paper sheet multiplied into a print by a pixel loop: the kit's P.paper() draws the sheet canvas into the
// print's CPU canvas, which costs ~40 ms per card in a GPU-backed browser (measured); this is ~1 ms and equal.
let _sheetPx = null, _sheetSrc = null;
function multiplySheet(c, sheet) {
  if (!sheet) return;
  if (_sheetSrc !== sheet) { _sheetPx = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height); _sheetSrc = sheet; }
  const S = _sheetPx, sw = S.width, sh = S.height, sd = S.data, g = c.getContext('2d', { willReadFrequently: true });
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let y = 0, p = 0; y < c.height; y++) {
    const row = (y % sh) * sw;
    for (let x = 0; x < c.width; x++, p += 4) {
      if (!d[p + 3]) continue;
      const s = (row + (x % sw)) * 4;
      d[p] = (d[p] * sd[s]) / 255; d[p + 1] = (d[p + 1] * sd[s + 1]) / 255; d[p + 2] = (d[p + 2] * sd[s + 2]) / 255;
    }
  }
  g.putImageData(img, 0, 0);
}

export function printSpec(spec, q, sheet, seed = 1, { rimW = 0.06, tooth = 0.4, effects = 1 } = {}) {
  const r = printSpecRaw(spec, q, sheet, seed, { rimW, tooth, effects });
  multiplySheet(r.canvas, sheet);
  return r;
}
function printSpecRaw(spec, q, sheet, seed, { rimW, tooth, effects }) {
  return P2.printCard(spec.pts, {
    pxPerUnit: q, sheet: null, seed, holes: spec.holes || null, tooth, effects,
    paint: (P) => {
      spec.paint(P);
      if (!spec.noFoot) P.draw((gg) => { const gr = gg.createLinearGradient(0, P.box.y0, 0, P.box.y0 + 0.35); gr.addColorStop(0, 'rgba(60,34,14,0.16)'); gr.addColorStop(1, 'rgba(60,34,14,0)'); gg.fillStyle = gr; gg.fillRect(P.box.x0 - 1, P.box.y0 - 0.01, P.box.w + 2, 0.36); });
      P.rim({ width: spec.rimW || rimW, skip: spec.noSkip ? null : (x0, y0, x1, y1) => Math.abs(y0 - P.box.y0) < 1e-6 && Math.abs(y1 - P.box.y0) < 1e-6 });
    },
  });
}

// ---- the back wall -----------------------------------------------------------------------------------------------
export function wallPanel({ w, h, seed = 1, kind = 'plain', win = null, door = null }) {
  const pts = rectPts(-w / 2, 0, w / 2, h), holes = [];
  if (kind === 'window') {
    const { x0, x1, y0, y1 } = win, m = 0.13, cw = (x1 - x0 - m) / 2, ch = (y1 - y0 - m * 2) / 3;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) holes.push(rectPts(x0 + i * (cw + m), y0 + j * (ch + m), x0 + i * (cw + m) + cw, y0 + j * (ch + m) + ch));
  }
  if (kind === 'door') { const { x0, x1, y1 } = door; holes.push(rectPts(x0 + 0.36, y1 - 1.75, x1 - 0.36, y1 - 0.4)); }
  const paint = (P) => {
    P.gradient(PAL.wallD, PAL.wallL, 0);
    const r = P.r;
    P.draw((g) => {   // a quiet printed wallpaper: small lozenges in offset rows
      g.fillStyle = rgba(shade(PAL.wallD, -0.2), 0.32);
      for (let row = 0, y = 2.75; y < h - 0.7; y += 0.62, row++) for (let x = -w / 2 + (row % 2) * 0.31; x < w / 2 + 0.3; x += 0.62) {
        const s = 0.07 + r() * 0.015; g.beginPath(); pP(g, [[x, y - s * 1.4], [x + s, y], [x, y + s * 1.4], [x - s, y]]); g.fill();
      }
    });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, 0, w + 0.2, 2.15); g.fill(); }, PAL.teal, { rim: 0.6, shade: 0.4, lip: 0.6 });
    const n = Math.max(1, Math.round(w / 1.55)), pw = (w - 0.3) / n;
    P.layer((g) => { g.beginPath(); for (let i = 0; i < n; i++) pR(g, -w / 2 + 0.15 + i * pw + 0.1, 0.48, pw - 0.2, 1.38, 0.06); g.fill(); }, PAL.tealL, { lip: 1, shade: 0.9, shadow: 0.7 });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, 0, w + 0.2, 0.32); g.fill(); }, PAL.tealD, { rim: 0.5 });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, 2.06, w + 0.2, 0.24, 0.04); g.fill(); }, PAL.kraftL, { rim: 0.8 });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, h - 0.44, w + 0.2, 0.44); g.fill(); }, PAL.navy, { rim: 0.6 });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, h - 0.56, w + 0.2, 0.12); g.fill(); }, PAL.orange, { lip: 0.6, shade: 0.3 });
    if (kind === 'window') {
      const { x0, x1, y0, y1 } = win;
      P.layer((g) => { g.beginPath(); pR(g, x0 - 0.24, y0 - 0.24, x1 - x0 + 0.48, y1 - y0 + 0.48, 0.05); g.fill(); }, PAL.cream, { rim: 1, shadow: 1.2 });
      P.layer((g) => { g.beginPath(); pR(g, x0 - 0.05, y0 - 0.05, x1 - x0 + 0.1, y1 - y0 + 0.1, 0.02); g.fill(); }, PAL.creamD, { lip: 0.8, shade: 0.6 });
      P.layer((g) => { g.beginPath(); pR(g, x0 - 0.45, y0 - 0.5, x1 - x0 + 0.9, 0.3, 0.05); g.fill(); }, PAL.kraftL, { rim: 1, shadow: 1.4 });
    }
    if (kind === 'door') {
      const { x0, x1, y1 } = door;
      P.layer((g) => { g.beginPath(); pR(g, x0 - 0.22, 0, x1 - x0 + 0.44, y1 + 0.22, 0.05); g.fill(); }, PAL.kraftL, { rim: 1, shadow: 1.2 });
      P.layer((g) => { g.beginPath(); pR(g, x0, 0, x1 - x0, y1, 0.03); g.fill(); }, PAL.navy, { lip: 1, shade: 0.8, shadow: 1 });
      P.layer((g) => { g.beginPath(); pR(g, x0 + 0.28, 0.45, x1 - x0 - 0.56, 1.5, 0.06); pR(g, x0 + 0.28, 2.15, x1 - x0 - 0.56, 0.9, 0.06); g.fill(); }, PAL.navyL, { lip: 1, shade: 0.8 });
      P.layer((g) => { g.beginPath(); pR(g, x0 + 0.24, y1 - 1.8, x1 - x0 - 0.48, 1.45, 0.04); g.fill(); }, PAL.kraftL, { rim: 0.8 });
      P.layer((g) => { g.beginPath(); pR(g, x1 - 0.42, 2.2, 0.16, 0.5, 0.06); g.fill(); }, PAL.mustard, { lip: 1 });
      P.layer((g) => { g.beginPath(); pE(g, x1 - 0.34, 2.45, 0.13, 0.11); g.fill(); }, PAL.orange, { lip: 1, shadow: 1.2 });
      P.layer((g) => { g.beginPath(); pR(g, x0 + 0.06, 0.06, x1 - x0 - 0.12, 0.34, 0.03); g.fill(); }, PAL.kraft, { lip: 0.8 });
    }
  };
  return { pts, paint, holes, noSkip: false };
}

/** What shows through the window: sky and the city across the street, printed per mood. */
export function outsideCard({ w, h, y0, mood, seed = 3 }) {
  const pts = rectPts(-w / 2, y0, w / 2, y0 + h), lit = [];
  const paint = (P) => {
    const r = P.r;
    P.gradient(mood.sky[1], mood.sky[0], 0);
    if (mood.lamps) P.draw((g) => { g.fillStyle = rgba('#f4ecd2', 0.8); for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(-w / 2 + r() * w, y0 + h * (0.55 + r() * 0.45), 0.025 + r() * 0.02, 0, 7); g.fill(); } });
    else P.layer((g) => { g.beginPath(); for (let i = 0; i < 3; i++) { const cx = -w / 2 + (0.2 + i * 0.33 + r() * 0.1) * w, cy = y0 + h * (0.72 + r() * 0.15); pE(g, cx, cy, 0.32, 0.13); pE(g, cx + 0.22, cy + 0.06, 0.24, 0.12); } g.fill(); }, mix(mood.sky[1], '#fffaf0', 0.6), { lip: 0.5, shade: 0.3, shadow: 0.4 });
    const row = (col, base, hmin, hmax, step) => {
      const tops = []; let x = -w / 2 - 0.2;
      while (x < w / 2 + 0.2) { const bw = step * (0.7 + r() * 0.6), bh = hmin + r() * (hmax - hmin); tops.push([x, bw, bh]); x += bw; }
      P.layer((g) => { g.beginPath(); for (const [bx, bw, bh] of tops) pR(g, bx, y0 - 0.1, bw + 0.02, base + bh, 0.02); g.fill(); }, col, { lip: 0.6, shade: 0.5, shadow: 0.6 });
      return tops;
    };
    row(mood.far[1], h * 0.25, h * 0.1, h * 0.45, 0.9);
    const near = row(mood.far[0], h * 0.12, h * 0.05, h * 0.3, 1.2);
    P.draw((g) => {
      for (const [bx, bw, bh] of near) for (let yy = y0 + 0.15; yy < y0 + h * 0.12 + bh - 0.2; yy += 0.3) for (let xx = bx + 0.12; xx < bx + bw - 0.12; xx += 0.26) {
        const on = mood.lamps ? r() < 0.35 : r() < 0.15;
        g.fillStyle = on ? (mood.lamps ? PAL.lamp : mix(mood.sky[1], '#ffffff', 0.4)) : rgba(shade(mood.far[0], -0.25), 0.6);
        g.fillRect(xx, yy, 0.12, 0.16); if (on && mood.lamps) lit.push([xx + 0.06, yy + 0.08]);
      }
    });
  };
  return { pts, paint, lit, noFoot: true, noSkip: true };
}

/** The corridor seen through the door's glass. */
export function corridorCard({ w, h, y0 }) {
  return { pts: rectPts(-w / 2, y0, w / 2, y0 + h), noFoot: true, noSkip: true, paint: (P) => {
    P.gradient('#d9c49a', '#efe1c0', 0);
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, y0, w + 0.2, h * 0.3); g.fill(); }, PAL.sage, { lip: 0.6 });
    P.layer((g) => { g.beginPath(); pR(g, -0.2, y0 + h * 0.55, 0.4, 0.5, 0.15); g.fill(); }, PAL.cream, { lip: 1, shadow: 1 });
  } };
}

// ---- things on the wall (layers on a panel, at height) --------------------------------------------------------
export function clock(cx, cy, rad) {
  return { pts: circlePts(cx, cy, rad, 48), noFoot: true, noSkip: true, paint: (P) => {
    P.fill(PAL.navy);
    P.layer((g) => { g.beginPath(); pE(g, cx, cy, rad * 0.8, rad * 0.8); g.fill(); }, PAL.cream, { lip: 1, shadow: 1.4, rim: 0.6 });
    P.draw((g) => {
      g.strokeStyle = PAL.ink; g.lineCap = 'round';
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.lineWidth = i % 3 ? 0.035 : 0.06; g.beginPath(); g.moveTo(cx + Math.cos(a) * rad * 0.62, cy + Math.sin(a) * rad * 0.62); g.lineTo(cx + Math.cos(a) * rad * 0.72, cy + Math.sin(a) * rad * 0.72); g.stroke(); }
      g.lineWidth = 0.07; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + rad * 0.3, cy + rad * 0.28); g.stroke();
      g.lineWidth = 0.05; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - rad * 0.12, cy + rad * 0.55); g.stroke();
      g.strokeStyle = PAL.orange; g.lineWidth = 0.025; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + rad * 0.5, cy - rad * 0.3); g.stroke();
      g.fillStyle = PAL.orangeD; g.beginPath(); g.arc(cx, cy, 0.05, 0, 7); g.fill();
    });
  } };
}

export function pinboard(cx, y0, w, h, r) {
  return { pts: rrPts(cx - w / 2, y0, w, h, 0.06), noFoot: true, noSkip: true, paint: (P) => {
    P.fill(PAL.kraftD);
    P.layer((g) => { g.beginPath(); pR(g, cx - w / 2 + 0.12, y0 + 0.12, w - 0.24, h - 0.24, 0.03); g.fill(); }, '#c99a63', { lip: 1, shade: 0.8 });
    P.marks('dot', { color: '#8a5a30', alpha: 0.35, size: 0.035, density: 0.8, region: { x0: cx - w / 2, y0, x1: cx + w / 2, y1: y0 + h } });
    const notes = [[PAL.cream, -0.32, 0.62, 0.62, 0.52, 0.08], [PAL.orangeL, 0.36, 0.7, 0.55, 0.5, -0.1], [PAL.tealL, -0.4, 0.15, 0.52, 0.48, -0.06], [PAL.mustard, 0.3, 0.16, 0.6, 0.42, 0.07]];
    for (const [c, nx, ny, nw, nh, rot] of notes) {
      P.layer((g) => { g.save(); g.translate(cx + nx * (w / 1.8), y0 + ny * (h / 1.25) + 0.15); g.rotate(rot); g.beginPath(); pR(g, -nw / 2, -nh / 2 + 0.1, nw, nh, 0.02); g.fill(); g.restore(); }, c, { lip: 1, shadow: 1.3, shade: 0.5 });
      P.draw((g) => { g.save(); g.translate(cx + nx * (w / 1.8), y0 + ny * (h / 1.25) + 0.15); g.rotate(rot); g.strokeStyle = rgba(PAL.ink, 0.45); g.lineWidth = 0.035; g.lineCap = 'round';
        for (let k = 0; k < 3; k++) { g.beginPath(); const yy = 0.18 - k * 0.12; g.moveTo(-nw * 0.32, yy); g.quadraticCurveTo(0, yy + 0.03 * (r() - 0.5), nw * (0.1 + r() * 0.22), yy); g.stroke(); }
        g.fillStyle = k2c(r); g.beginPath(); g.arc(0, nh / 2 - 0.02, 0.06, 0, 7); g.fill(); g.restore(); });
    }
  } };
}
const k2c = (r) => [PAL.orangeD, PAL.navy, PAL.tealD][Math.floor(r() * 3)];

export function picture(cx, y0, w, h) {
  return { pts: rectPts(cx - w / 2, y0, cx + w / 2, y0 + h), noFoot: true, noSkip: true, paint: (P) => {
    P.fill(PAL.navyD);
    P.layer((g) => { g.beginPath(); pR(g, cx - w / 2 + 0.12, y0 + 0.12, w - 0.24, h - 0.24); g.fill(); }, PAL.cream, { lip: 1, shade: 0.6, rim: 0.5 });
    const ax = cx - w / 2 + 0.3, aw = w - 0.6, ay = y0 + 0.3, ah = h - 0.6;
    P.layer((g) => { g.beginPath(); pR(g, ax, ay, aw, ah); g.fill(); }, '#e8c9a0', { lip: 0.6, shadow: 1 });
    P.layer((g) => { g.beginPath(); pE(g, ax + aw * 0.68, ay + ah * 0.66, aw * 0.16, aw * 0.16); g.fill(); }, PAL.orange, { lip: 1, shadow: 1 });
    P.layer((g) => { g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay + ah * 0.42); g.quadraticCurveTo(ax + aw * 0.3, ay + ah * 0.72, ax + aw * 0.55, ay + ah * 0.38); g.quadraticCurveTo(ax + aw * 0.8, ay + ah * 0.2, ax + aw, ay + ah * 0.45); g.lineTo(ax + aw, ay); g.closePath(); g.fill(); }, PAL.teal, { lip: 1, shadow: 1.2 });
    P.layer((g) => { g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay + ah * 0.2); g.quadraticCurveTo(ax + aw * 0.5, ay + ah * 0.36, ax + aw, ay + ah * 0.16); g.lineTo(ax + aw, ay); g.closePath(); g.fill(); }, PAL.tealD, { lip: 1, shadow: 1.2 });
  } };
}

export function whiteboard(cx, y0, w, h, r) {
  return { pts: rectPts(cx - w / 2, y0, cx + w / 2, y0 + h), noFoot: true, noSkip: true, paint: (P) => {
    P.fill(PAL.kraftD);
    P.layer((g) => { g.beginPath(); pR(g, cx - w / 2 + 0.1, y0 + 0.18, w - 0.2, h - 0.28); g.fill(); }, '#f3ead6', { lip: 1, shade: 0.6, rim: 0.4 });
    const bx = cx - w / 2 + 0.4, by = y0 + 0.45, n = 5;
    const hs = [0.35, 0.6, 0.48, 0.8, 0.95].map((v) => v * (h - 1.0));
    P.layer((g) => { g.beginPath(); for (let i = 0; i < n; i++) pR(g, bx + i * 0.34, by, 0.22, hs[i], 0.02); g.fill(); }, PAL.teal, { lip: 0.8, shadow: 0.8 });
    P.draw((g) => { g.strokeStyle = PAL.orange; g.lineWidth = 0.06; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < n; i++) { const x = bx + i * 0.34 + 0.11, y = by + hs[i] + 0.18; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
    P.layer((g) => { g.beginPath(); pR(g, cx + w / 2 - 0.9, y0 + h - 0.85, 0.5, 0.45, 0.02); g.fill(); }, PAL.mustard, { lip: 1, shadow: 1.2 });
    P.layer((g) => { g.beginPath(); pR(g, cx + w / 2 - 0.85, y0 + 0.4, 0.5, 0.42, 0.02); g.fill(); }, PAL.orangeL, { lip: 1, shadow: 1.2 });
    P.layer((g) => { g.beginPath(); pR(g, cx - w / 2 + 0.05, y0, w - 0.1, 0.16, 0.03); g.fill(); }, PAL.kraft, { lip: 1, shadow: 1 });
  } };
}

export function wallShelf(cxAt, y0At, w, r) {
  const cx = 0, y0 = 0.4;
  const books = []; let x = cx - w / 2 + 0.15;
  const cols = [PAL.navy, PAL.teal, PAL.orange, PAL.cream, PAL.tealD, PAL.mustard, PAL.navyL];
  while (x < cx + w / 2 - 0.75) { const bw = 0.2 + r() * 0.12, bh = 0.62 + r() * 0.3; books.push([x, bw, bh, cols[Math.floor(r() * cols.length)]]); x += bw + 0.02; }
  const parts = [
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, cx - w / 2 + 0.3, y0 - 0.3, 0.12, 0.34); pR(g, cx + w / 2 - 0.42, y0 - 0.3, 0.12, 0.34); g.fill(); }, { lip: 0.6 }],
    [PAL.kraft, (g) => { g.beginPath(); pR(g, cx - w / 2, y0, w, 0.16, 0.03); g.fill(); }, { rim: 0.8 }],
  ];
  for (const [bx, bw, bh, c] of books) parts.push([c, (g) => { g.beginPath(); pR(g, bx, y0 + 0.15, bw, bh, 0.03); g.fill(); }, { lip: 1, shadow: 0.9, shade: 0.6 }]);
  parts.push([PAL.cream, (g) => { g.beginPath(); for (const [bx, bw, bh] of books) pR(g, bx + bw * 0.22, y0 + 0.15 + bh * 0.55, bw * 0.56, bh * 0.2, 0.01); g.fill(); }, { lip: 0.5, shadow: 0.4 }]);
  const px = cx + w / 2 - 0.42;
  parts.push([PAL.leaf, (g) => { for (let i = 0; i < 6; i++) fillLeaf(g, px, y0 + 0.5, 0.42 + (i % 2) * 0.1, Math.PI / 2 + (i - 2.5) * 0.4, 0.32); }, { lip: 1, shadow: 1 }]);
  parts.push([PAL.terracotta, (g) => { g.beginPath(); pP(g, [[px - 0.24, y0 + 0.55], [px + 0.24, y0 + 0.55], [px + 0.18, y0 + 0.15], [px - 0.18, y0 + 0.15]]); g.fill(); }, { lip: 1, shadow: 1 }]);
  return { ...cutPiece('shelf', w + 0.4, 1.9, parts, { finish: false, at: [cxAt, y0At - 0.4] }), noFoot: true, noSkip: true };
}

export function curtain(cx, y0, h, flip) {
  const w = 0.95, m = (fn) => (g, col) => { g.scale(flip, 1); fn(g, col); };
  return { noFoot: true, noSkip: true, ...cutPiece('curtain', w * 1.3, h + 0.2, [
    [PAL.mustard, m((g) => { g.beginPath(); g.moveTo(-w / 2, h); g.lineTo(w / 2, h); g.quadraticCurveTo(w * 0.15, h * 0.45, w * 0.3, 0); g.lineTo(-w * 0.3, 0); g.quadraticCurveTo(-w * 0.35, h * 0.5, -w / 2, h); g.closePath(); g.fill(); }), { rim: 0.4 }],
    [PAL.cream, m((g) => { g.strokeStyle = PAL.cream; g.lineWidth = 0.09; for (const t of [-0.25, 0, 0.25]) { g.beginPath(); g.moveTo(t * w, h - 0.05); g.quadraticCurveTo(t * w * 0.6, h * 0.45, t * 0.5 + 0.02, 0.1); g.stroke(); } }), { print: true }],
    [PAL.orange, m((g) => { g.beginPath(); pR(g, -w * 0.32, h * 0.36, w * 0.6, 0.22, 0.08); g.fill(); }), { lip: 1, shadow: 1.3 }],
    [PAL.kraftD, m((g) => { g.beginPath(); pR(g, -w * 0.6, h - 0.08, w * 1.2, 0.14, 0.07); g.fill(); }), { lip: 0.8 }],
  ], { finish: false, at: [cx, y0] }) };
}

// ---- desks ---------------------------------------------------------------------------------------------------------
export function deskFront(w, h, r) {
  const lw = 0.3, gh = 0.34;
  const pts = [[-w / 2, 0], [-w / 2 + lw, 0], [-w / 2 + lw, gh], [w / 2 - lw, gh], [w / 2 - lw, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
  const paint = (P) => {
    P.gradient(PAL.kraftD, PAL.kraft, 0);
    P.draw((g) => { g.strokeStyle = rgba(PAL.kraftD, 0.35); g.lineWidth = 0.025; for (let i = 0; i < 6; i++) { const y = gh + 0.1 + r() * (h - gh - 0.3); g.beginPath(); g.moveTo(-w / 2, y); g.bezierCurveTo(-w / 6, y + 0.05 * (r() - 0.5), w / 6, y + 0.06 * (r() - 0.5), w / 2, y + 0.03 * (r() - 0.5)); g.stroke(); } });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 + 0.42, gh + 0.14, w - 1.9, h - gh - 0.42, 0.05); g.fill(); }, PAL.kraftL, { lip: 1, shade: 0.9, shadow: 0.8 });
    P.layer((g) => { g.beginPath(); pR(g, w / 2 - 1.32, h - 0.6, 0.9, 0.36, 0.04); pR(g, w / 2 - 1.32, gh + 0.14, 0.9, h - gh - 0.82, 0.04); g.fill(); }, PAL.kraftL, { lip: 1, shade: 0.9, shadow: 0.8 });
    P.layer((g) => { g.beginPath(); pR(g, w / 2 - 1.05, h - 0.45, 0.36, 0.07, 0.03); pR(g, w / 2 - 1.05, gh + 0.42, 0.36, 0.07, 0.03); g.fill(); }, PAL.navy, { lip: 1, shadow: 1.2 });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2, 0, lw, h, 0.02); pR(g, w / 2 - lw, 0, lw, h, 0.02); g.fill(); }, PAL.kraftD, { lip: 0.8, shade: 0.5 });
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.05, h - 0.15, w + 0.1, 0.15, 0.02); g.fill(); }, shade(PAL.kraft, -0.08), { lip: 1, rim: 0.4 });
  };
  return { pts, paint };
}

/** The desk top: a print lying on the deck; its TOP row is the far edge. */
export function deskTop(w, d, r) {
  return { pts: rectPts(-w / 2, 0, w / 2, d), noFoot: true, noSkip: true, paint: (P) => {
    P.gradient(PAL.kraftL, mix(PAL.kraftL, PAL.cream, 0.25), 0);
    P.draw((g) => { g.strokeStyle = rgba(PAL.kraftD, 0.3); g.lineWidth = 0.02; for (let i = 0; i < 7; i++) { const y = 0.1 + r() * (d - 0.2); g.beginPath(); g.moveTo(-w / 2, y); g.bezierCurveTo(-w / 5, y + 0.06 * (r() - 0.5), w / 5, y + 0.06 * (r() - 0.5), w / 2, y); g.stroke(); } });
    P.layer((g) => { g.save(); g.translate(-0.15, d * 0.52); g.rotate(0.12); g.beginPath(); pR(g, -0.4, -0.3, 0.8, 0.62, 0.02); g.fill(); g.restore(); g.save(); g.translate(0.25, d * 0.6); g.rotate(-0.18); g.beginPath(); pR(g, -0.38, -0.28, 0.76, 0.6, 0.02); g.fill(); g.restore(); }, PAL.cream, { lip: 1, shadow: 1.2 });
    P.draw((g) => { g.strokeStyle = rgba(PAL.navyL, 0.4); g.lineWidth = 0.025; g.save(); g.translate(0.25, d * 0.6); g.rotate(-0.18); for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-0.26, 0.15 - k * 0.1); g.lineTo(0.1 + r() * 0.15, 0.15 - k * 0.1); g.stroke(); } g.restore(); });
    P.layer((g) => { g.beginPath(); pR(g, -0.75, 0.12, 1.2, 0.34, 0.05); g.fill(); }, PAL.navyL, { lip: 1, shadow: 1.2 });
    P.draw((g) => { g.fillStyle = rgba(PAL.cream, 0.7); for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) g.fillRect(-0.68 + i * 0.12, 0.18 + j * 0.13, 0.08, 0.08); });
    P.layer((g) => { g.beginPath(); pE(g, 0.65, 0.28, 0.1, 0.14); g.fill(); }, PAL.navyL, { lip: 1, shadow: 1.2 });
  } };
}

export function monitor() {
  return cutPiece('monitor', 1.5, 1.4, [
    [PAL.navyD, (g) => { g.beginPath(); pR(g, -0.38, 0, 0.76, 0.12, 0.05); pR(g, -0.07, 0.08, 0.14, 0.32, 0.02); g.fill(); }, { lip: 0.8 }],
    [PAL.navy, (g) => { g.beginPath(); pR(g, -0.62, 0.36, 1.24, 0.86, 0.06); g.fill(); }, { rim: 0.6 }],
    [PAL.tealD, (g) => { g.beginPath(); pR(g, -0.52, 0.46, 1.04, 0.66, 0.03); g.fill(); }, { lip: 0.8, shade: 0.5 }],
    [PAL.tealL, (g) => { g.beginPath(); for (let i = 0; i < 4; i++) pR(g, -0.4 + i * 0.2, 0.54, 0.12, 0.12 + i * 0.09 + (i === 2 ? -0.08 : 0), 0.01); g.fill(); }, { lip: 0.6, shadow: 0.5 }],
    [PAL.orangeL, (g) => { g.beginPath(); pE(g, 0.3, 0.9, 0.11, 0.11); g.fill(); }, { lip: 0.8, shadow: 0.6 }],
  ]);
}

export function deskLamp(flip = 1) {
  const s = flip;
  const p = cutPiece('lamp', 1.4, 1.5, [
    [PAL.navyD, (g) => { g.beginPath(); pE(g, 0, 0.07, 0.34, 0.09); pR(g, -0.34, 0, 0.68, 0.08); g.fill(); }, { lip: 0.8 }],
    [PAL.navy, (g) => { fillLimb(g, 0, 0.1, 0.05 * s, 0.6, 0.18 * s, 0.95, 0.09, 0.08); fillLimb(g, 0.18 * s, 0.95, 0.35 * s, 1.15, 0.38 * s, 1.0, 0.08, 0.07); }, { lip: 0.8 }],
    [PAL.orange, (g) => { g.beginPath(); pP(g, [[0.12 * s, 1.18], [0.38 * s, 1.3], [0.66 * s, 0.82], [0.32 * s, 0.66]]); g.fill(); }, { lip: 1, rim: 0.6, shadow: 1.2 }],
    [PAL.cream, (g) => { g.beginPath(); pE(g, 0.5 * s, 0.74, 0.12, 0.07, -0.5 * s); g.fill(); }, { lip: 0.6 }],
  ]);
  p.glow = [0.47 * s, 0.7];
  return p;
}

export function tentTag(letter, sz) {
  const w = 1.15 * sz, h = 0.86 * sz;
  return { pts: [[-w / 2, 0], [w / 2, 0], [w / 2 - 0.08 * sz, h], [-w / 2 + 0.08 * sz, h]], rimW: 0.04, paint: (P) => {
    P.gradient(PAL.creamD, PAL.cream, 0);
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, 0, w + 0.2, 0.17 * sz); g.fill(); }, PAL.orange, { lip: 0.8, shade: 0.4 });
    printText(P, letter, 0, 0.27 * sz, 0.62 * sz, PAL.navyD, { weight: 800 });
  } };
}

export function penCup() {
  return cutPiece('pens', 0.7, 0.95, [
    [PAL.orange, (g) => { g.beginPath(); pR(g, -0.14, 0.3, 0.07, 0.55, 0.03); g.fill(); }, { lip: 0.8 }],
    [PAL.navy, (g) => { g.beginPath(); pR(g, 0.02, 0.3, 0.07, 0.62, 0.03); g.fill(); }, { lip: 0.8 }],
    [PAL.mustard, (g) => { g.beginPath(); pR(g, 0.12, 0.3, 0.07, 0.48, 0.03); g.fill(); }, { lip: 0.8 }],
    [PAL.teal, (g) => { g.beginPath(); pR(g, -0.22, 0, 0.44, 0.5, 0.05); g.fill(); }, { lip: 1, rim: 0.5 }],
    [PAL.tealL, (g) => { g.beginPath(); pR(g, -0.22, 0.32, 0.44, 0.07); g.fill(); }, { lip: 0.6 }],
  ]);
}

export function mug(band = PAL.orange) {
  return cutPiece('mug', 0.7, 0.6, [
    [PAL.cream, (g) => { g.beginPath(); pR(g, -0.2, 0, 0.4, 0.46, 0.05); g.fill(); g.lineWidth = 0.07; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(0.19, 0.25, 0.11, -1.4, 1.4); g.stroke(); }, { lip: 1, rim: 0.5 }],
    [band, (g) => { g.beginPath(); pR(g, -0.2, 0.15, 0.4, 0.1); g.fill(); }, { lip: 0.6 }],
  ]);
}

export function pennant() {
  return cutPiece('pennant', 1.0, 1.9, [
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, -0.045, 0, 0.09, 1.65, 0.04); pE(g, 0, 1.68, 0.07, 0.07); g.fill(); }, { lip: 0.8 }],
    [PAL.orange, (g) => { g.beginPath(); pP(g, [[-0.02, 1.62], [-0.85 * 0 - 0.02, 1.0], [-0.02, 1.0]]); g.fill(); g.beginPath(); pP(g, [[0.03, 1.62], [0.0, 1.62], [-0.42, 1.31], [0.0, 1.0], [0.03, 1.0]]); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1 }],
    [PAL.cream, (g) => { g.beginPath(); pP(g, [[-0.02, 1.42], [-0.2, 1.31], [-0.02, 1.2]]); g.fill(); }, { lip: 0.6 }],
  ]);
}

export function chair(r) {
  return cutPiece('chair', 1.9, 2.9, [
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, -0.7, 0, 0.16, 1.1, 0.05); pR(g, 0.54, 0, 0.16, 1.1, 0.05); pR(g, -0.66, 1.0, 0.14, 1.55, 0.05); pR(g, 0.52, 1.0, 0.14, 1.55, 0.05); g.fill(); }, { lip: 0.8 }],
    [PAL.kraft, (g) => { g.beginPath(); g.moveTo(-0.78, 2.3); g.quadraticCurveTo(0, 2.85, 0.78, 2.3); g.lineTo(0.74, 2.0); g.quadraticCurveTo(0, 2.38, -0.74, 2.0); g.closePath(); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1 }],
    [PAL.kraftL, (g) => { g.beginPath(); for (const x of [-0.3, 0, 0.3]) pR(g, x - 0.07, 1.2, 0.14, 0.95, 0.04); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.kraft, (g) => { g.beginPath(); pR(g, -0.74, 1.08, 1.48, 0.16, 0.05); g.fill(); }, { lip: 1 }],
    [PAL.teal, (g) => { g.beginPath(); pR(g, -0.82, 0.86, 1.64, 0.3, 0.13); g.fill(); }, { lip: 1, rim: 0.4, shadow: 1.1 }],
  ]);
}

// ---- dressing ----------------------------------------------------------------------------------------------------
export function credenza(w, r) {
  const parts = [
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, -w / 2 + 0.1, 0, 0.16, 0.3); pR(g, w / 2 - 0.26, 0, 0.16, 0.3); g.fill(); }, { lip: 0.6 }],
    [PAL.kraft, (g) => { g.beginPath(); pR(g, -w / 2, 0.2, w, 1.25, 0.05); g.fill(); }, { rim: 0.7 }],
    [PAL.kraftL, (g) => { g.beginPath(); const n = 3, dw = (w - 0.3) / n; for (let i = 0; i < n; i++) pR(g, -w / 2 + 0.15 + i * dw + 0.05, 0.32, dw - 0.1, 1.0, 0.04); g.fill(); }, { lip: 1, shade: 0.8, shadow: 0.9 }],
    [PAL.navy, (g) => { g.beginPath(); const n = 3, dw = (w - 0.3) / n; for (let i = 0; i < n; i++) pE(g, -w / 2 + 0.15 + i * dw + dw / 2, 1.0, 0.07, 0.07); g.fill(); }, { lip: 1, shadow: 1.2 }],
  ];
  let x = -w / 2 + 0.2;
  const cols = [PAL.navy, PAL.orange, PAL.teal, PAL.cream, PAL.mustard];
  for (let i = 0; i < 5; i++) { const bw = 0.2 + r() * 0.08, bh = 0.6 + r() * 0.25, c = cols[i % cols.length], bx = x; parts.push([c, (g) => { g.beginPath(); pR(g, bx, 1.42, bw, bh, 0.03); g.fill(); }, { lip: 1, shadow: 1 }]); x += bw + 0.03; }
  parts.push([PAL.creamD, (g) => { g.beginPath(); pR(g, x + 0.1, 1.42, 0.9, 0.14, 0.02); pR(g, x + 0.14, 1.55, 0.8, 0.13, 0.02); g.fill(); }, { lip: 1, shadow: 1 }]);
  const px = w / 2 - 0.55;
  parts.push([PAL.leafD, (g) => { for (let i = 0; i < 7; i++) fillLeaf(g, px, 1.75, 0.55 + (i % 3) * 0.12, Math.PI / 2 + (i - 3) * 0.36, 0.3); }, { lip: 1, shadow: 1 }]);
  parts.push([PAL.leaf, (g) => { for (let i = 0; i < 4; i++) fillLeaf(g, px, 1.75, 0.45, Math.PI / 2 + (i - 1.5) * 0.5, 0.3); }, { lip: 1, shadow: 1 }]);
  parts.push([PAL.cream, (g) => { g.beginPath(); pP(g, [[px - 0.3, 1.82], [px + 0.3, 1.82], [px + 0.23, 1.42], [px - 0.23, 1.42]]); g.fill(); }, { lip: 1, shadow: 1 }]);
  parts.push([PAL.teal, (g) => { g.beginPath(); pR(g, px - 0.3, 1.62, 0.6, 0.09); g.fill(); }, { lip: 0.5 }]);
  return cutPiece('credenza', w + 0.4, 2.8, parts);
}

export function tallPlant(r, h = 4.0) {
  const leaves = [];
  for (let i = 0; i < 13; i++) { const t = i / 12, y = 1.5 + t * (h - 2.0), side = i % 2 ? 1 : -1; leaves.push([side * (0.15 + r() * 0.2) * (1 - t * 0.4), y, 0.75 + r() * 0.25 - t * 0.15, Math.PI / 2 + side * (0.75 - t * 0.35) + (r() - 0.5) * 0.3]); }
  return cutPiece('plant', 2.8, h + 0.3, [
    [PAL.kraftD, (g) => { fillLimb(g, 0, 1.0, 0.1, (h - 0.8) * 0.6, -0.05, h - 0.6, 0.12, 0.05); fillLimb(g, 0.02, 1.8, 0.4, 2.3, 0.45, 2.8, 0.07, 0.04); fillLimb(g, 0, 2.2, -0.4, 2.6, -0.5, 3.0, 0.06, 0.04); }, { lip: 0.6 }],
    [PAL.leafD, (g) => { for (const [x, y, L, a] of leaves.filter((_, i) => i % 3 === 0)) fillLeaf(g, x, y, L * 1.05, a, 0.55); }, { lip: 1, shadow: 1.2 }],
    [PAL.leaf, (g) => { for (const [x, y, L, a] of leaves.filter((_, i) => i % 3 !== 0)) fillLeaf(g, x, y, L, a, 0.55); }, { lip: 1, shadow: 1.2, shade: 0.7 }],
    [mix(PAL.leaf, PAL.cream, 0.45), (g) => { g.lineWidth = 0.03; for (const [x, y, L, a] of leaves) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L * 0.8, y + Math.sin(a) * L * 0.8); g.stroke(); } }, { print: true }],
    [PAL.cream, (g) => { g.beginPath(); pP(g, [[-0.55, 1.15], [0.55, 1.15], [0.42, 0.06], [-0.42, 0.06]]); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1 }],
    [PAL.orange, (g) => { g.beginPath(); pP(g, [[-0.53, 0.98], [0.53, 0.98], [0.51, 0.82], [-0.51, 0.82]]); g.fill(); }, { lip: 0.8 }],
    [PAL.navy, (g) => { g.beginPath(); pP(g, [[-0.47, 0.5], [0.47, 0.5], [0.46, 0.42], [-0.46, 0.42]]); g.fill(); }, { lip: 0.6 }],
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, -0.45, 0, 0.9, 0.08, 0.03); g.fill(); }, { lip: 0.5 }],
  ]);
}

export function snakePlant(r) {
  const blades = [];
  for (let i = 0; i < 7; i++) blades.push([(i - 3) * 0.12 + (r() - 0.5) * 0.05, 1.2 + r() * 0.9, (i - 3) * 0.06 + (r() - 0.5) * 0.08]);
  return cutPiece('snake plant', 1.6, 2.6, [
    [PAL.sageD, (g) => { for (const [x, L, a] of blades.filter((_, i) => i % 2)) fillLeaf(g, x, 0.6, L, Math.PI / 2 + a, 0.12); }, { lip: 1, shadow: 1.1 }],
    [PAL.sage, (g) => { for (const [x, L, a] of blades.filter((_, i) => !(i % 2))) fillLeaf(g, x, 0.6, L, Math.PI / 2 + a, 0.13); }, { lip: 1, shadow: 1.1 }],
    [PAL.mustard, (g) => { g.lineWidth = 0.025; for (const [x, L, a] of blades) { g.beginPath(); g.moveTo(x, 0.7); g.lineTo(x + Math.cos(Math.PI / 2 + a) * L * 0.85, 0.6 + Math.sin(Math.PI / 2 + a) * L * 0.85); g.stroke(); } }, { print: true }],
    [PAL.teal, (g) => { g.beginPath(); pR(g, -0.42, 0, 0.84, 0.72, 0.06); g.fill(); }, { lip: 1, rim: 0.6, shadow: 1 }],
    [PAL.cream, (g) => { g.beginPath(); pR(g, -0.42, 0.42, 0.84, 0.1); g.fill(); }, { lip: 0.6 }],
  ]);
}

export function filingCabinet(r) {
  const c = '#7f9b95';
  return cutPiece('cabinet', 1.6, 3.4, [
    [shade(c, -0.12), (g) => { g.beginPath(); pR(g, -0.66, 0, 1.32, 2.75, 0.05); g.fill(); }, { rim: 0.6 }],
    [c, (g) => { g.beginPath(); for (let i = 0; i < 3; i++) pR(g, -0.58, 0.12 + i * 0.86, 1.16, 0.76, 0.04); g.fill(); }, { lip: 1, shade: 0.9, shadow: 1 }],
    [PAL.cream, (g) => { g.beginPath(); for (let i = 0; i < 3; i++) pR(g, -0.24, 0.6 + i * 0.86, 0.48, 0.16, 0.02); g.fill(); }, { lip: 0.8, shadow: 0.8 }],
    [PAL.navy, (g) => { g.beginPath(); for (let i = 0; i < 3; i++) pR(g, -0.2, 0.36 + i * 0.86, 0.4, 0.09, 0.04); g.fill(); }, { lip: 1, shadow: 1.2 }],
    [PAL.orange, (g) => { g.beginPath(); pR(g, -0.5, 2.75, 0.85, 0.14, 0.02); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.cream, (g) => { g.beginPath(); pR(g, -0.45, 2.88, 0.8, 0.12, 0.02); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.tealD, (g) => { g.beginPath(); pR(g, -0.48, 2.99, 0.82, 0.14, 0.02); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.leaf, (g) => { g.beginPath(); pR(g, 0.32, 2.9, 0.22, 0.42, 0.11); pR(g, 0.2, 3.05, 0.14, 0.24, 0.07); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.terracotta, (g) => { g.beginPath(); pR(g, 0.26, 2.75, 0.32, 0.22, 0.03); g.fill(); }, { lip: 1, shadow: 1 }],
  ]);
}

export function boxes(r, big = 1) {
  const s = big, k = PAL.kraft;
  return cutPiece('boxes', 2.4 * s, 2.8 * s, [
    [k, (g) => { g.beginPath(); pR(g, -0.9 * s, 0, 1.8 * s, 1.0 * s, 0.03 * s); g.fill(); }, { rim: 0.6, shadow: 1 }],
    [shade(k, 0.08), (g) => { g.beginPath(); pR(g, -0.75 * s + 0.12 * s, 0.98 * s, 1.35 * s, 0.85 * s, 0.03 * s); g.fill(); }, { rim: 0.6, shadow: 1.2 }],
    [shade(k, -0.06), (g) => { g.beginPath(); pR(g, -0.35 * s, 1.81 * s, 1.0 * s, 0.62 * s, 0.03 * s); g.fill(); }, { rim: 0.6, shadow: 1.2 }],
    [PAL.creamD, (g) => { g.beginPath(); pR(g, -0.12 * s, 0, 0.24 * s, 1.0 * s); pR(g, 0.05 * s, 0.98 * s, 0.22 * s, 0.85 * s); pR(g, 0.06 * s, 1.81 * s, 0.2 * s, 0.62 * s); g.fill(); }, { lip: 0.6, shadow: 0.5 }],
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, -0.75 * s, 0.6 * s, 0.4 * s, 0.12 * s, 0.06 * s); pR(g, 0.45 * s, 0.6 * s, 0.4 * s, 0.12 * s, 0.06 * s); g.fill(); }, { print: true }],
    [PAL.orange, (g) => { g.beginPath(); pR(g, -0.6 * s, 1.3 * s, 0.42 * s, 0.3 * s, 0.02 * s); g.fill(); }, { lip: 1, shadow: 1 }],
  ]);
}

export function coatStand(r) {
  return cutPiece('coat stand', 2.0, 4.8, [
    [PAL.kraftD, (g) => { fillLimb(g, 0, 0.1, 0.02, 2.2, 0, 4.25, 0.14, 0.1); fillLimb(g, 0, 0.3, -0.35, 0.12, -0.62, 0.02, 0.12, 0.09); fillLimb(g, 0, 0.3, 0.35, 0.12, 0.62, 0.02, 0.12, 0.09); fillLimb(g, 0, 4.0, -0.25, 4.1, -0.42, 4.3, 0.08, 0.07); fillLimb(g, 0, 4.0, 0.25, 4.1, 0.42, 4.3, 0.08, 0.07); }, { lip: 0.8 }],
    [PAL.navy, (g) => { g.beginPath(); g.moveTo(-0.2, 3.95); g.quadraticCurveTo(-0.62, 3.6, -0.58, 1.6); g.lineTo(0.12, 1.7); g.quadraticCurveTo(0.1, 3.2, 0.05, 3.95); g.closePath(); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1.2 }],
    [PAL.orange, (g) => { g.beginPath(); pR(g, 0.03, 2.5, 0.24, 1.45, 0.1); g.fill(); }, { lip: 1, shadow: 1.2 }],
    [PAL.cream, (g) => { g.beginPath(); for (let i = 0; i < 3; i++) pR(g, 0.03, 2.65 + i * 0.4, 0.24, 0.1); g.fill(); }, { lip: 0.5 }],
    [PAL.mustard, (g) => { g.beginPath(); pE(g, 0.05, 4.32, 0.52, 0.12); pR(g, -0.3, 4.32, 0.7, 0.36, 0.16); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1.2 }],
    [PAL.navyD, (g) => { g.beginPath(); pR(g, -0.3, 4.36, 0.7, 0.1); g.fill(); }, { lip: 0.5 }],
  ]);
}

export function printerStand(r) {
  return cutPiece('printer', 2.0, 2.5, [
    [PAL.navy, (g) => { g.beginPath(); pR(g, -0.8, 0, 1.6, 1.2, 0.05); g.fill(); }, { rim: 0.6 }],
    [PAL.navyL, (g) => { g.beginPath(); pR(g, -0.7, 0.12, 0.66, 0.95, 0.04); pR(g, 0.04, 0.12, 0.66, 0.95, 0.04); g.fill(); }, { lip: 1, shade: 0.8, shadow: 0.9 }],
    [PAL.cream, (g) => { g.beginPath(); pR(g, -0.72, 1.18, 1.44, 0.62, 0.08); g.fill(); }, { lip: 1, rim: 0.6, shadow: 1.2 }],
    [PAL.navyD, (g) => { g.beginPath(); pR(g, 0.2, 1.42, 0.38, 0.22, 0.03); g.fill(); }, { lip: 0.8 }],
    [PAL.orange, (g) => { g.beginPath(); pE(g, 0.48, 1.53, 0.045, 0.045); g.fill(); }, { print: true }],
    [PAL.creamD, (g) => { g.beginPath(); pR(g, -0.62, 1.32, 0.7, 0.1, 0.02); g.fill(); }, { lip: 0.5 }],
    [PAL.cream, (g) => { g.beginPath(); pP(g, [[-0.5, 1.78], [0.25, 1.78], [0.18, 2.22], [-0.42, 2.2]]); g.fill(); }, { lip: 1, shadow: 1.2 }],
  ]);
}

export function coffeeStation(r) {
  const p = cutPiece('coffee', 2.6, 3.0, [
    [PAL.teal, (g) => { g.beginPath(); pR(g, -1.1, 0, 2.2, 1.35, 0.05); g.fill(); }, { rim: 0.6 }],
    [PAL.tealL, (g) => { g.beginPath(); pR(g, -1.0, 0.12, 0.95, 1.05, 0.04); pR(g, 0.05, 0.12, 0.95, 1.05, 0.04); g.fill(); }, { lip: 1, shade: 0.8, shadow: 0.9 }],
    [PAL.cream, (g) => { g.beginPath(); pE(g, -0.15, 0.7, 0.06, 0.06); pE(g, 0.2, 0.7, 0.06, 0.06); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.kraftL, (g) => { g.beginPath(); pR(g, -1.18, 1.3, 2.36, 0.12, 0.03); g.fill(); }, { lip: 1, rim: 0.5 }],
    [PAL.navy, (g) => { g.beginPath(); pR(g, -0.95, 1.42, 0.8, 1.15, 0.08); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1.2 }],
    [PAL.navyD, (g) => { g.beginPath(); pR(g, -0.85, 1.5, 0.6, 0.18, 0.03); pR(g, -0.85, 2.05, 0.6, 0.42, 0.04); g.fill(); }, { lip: 0.6 }],
    [PAL.orange, (g) => { g.beginPath(); pE(g, -0.55, 2.26, 0.08, 0.08); g.fill(); }, { lip: 1 }],
    [PAL.cream, (g) => { g.beginPath(); pR(g, -0.68, 1.62, 0.28, 0.3, 0.04); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.cream, (g) => { g.beginPath(); pR(g, 0.1, 1.42, 0.3, 0.36, 0.05); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.orange, (g) => { g.beginPath(); pR(g, 0.48, 1.42, 0.3, 0.34, 0.05); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.creamD, (g) => { g.beginPath(); pR(g, 0.62, 1.42, 0.38, 0.62, 0.08); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.kraftD, (g) => { g.beginPath(); pR(g, 0.6, 2.0, 0.42, 0.14, 0.04); g.fill(); }, { lip: 1 }],
  ]);
  p.steam = [[-0.54, 1.95], [0.25, 1.8]];
  return p;
}

export function wastebasket() {
  return cutPiece('basket', 1.1, 1.2, [
    [PAL.cream, (g) => { g.beginPath(); pE(g, -0.12, 0.78, 0.17, 0.14); pE(g, 0.15, 0.8, 0.15, 0.13); g.fill(); }, { lip: 1, shadow: 1, shade: 0.8 }],
    [PAL.navy, (g) => { g.beginPath(); pP(g, [[-0.38, 0.75], [0.38, 0.75], [0.3, 0], [-0.3, 0]]); g.fill(); }, { lip: 1, rim: 0.5 }],
    [PAL.navyL, (g) => { g.lineWidth = 0.035; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 0.1, 0.05); g.lineTo(i * 0.12, 0.7); g.stroke(); } }, { print: true }],
    [PAL.navyD, (g) => { g.beginPath(); pR(g, -0.4, 0.66, 0.8, 0.1, 0.03); g.fill(); }, { lip: 0.8 }],
  ]);
}

/** Big blurred foreground leaves over the bottom edge (printed flat, the lens blurs them). */
export function bigLeaves(r) {
  const leaves = [];
  for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + (i - 4) * 0.27 + (r() - 0.5) * 0.15; leaves.push([(i - 4) * 0.22, 0, (2.6 + r() * 1.4 - Math.abs(i - 4) * 0.2) * 1.35, a]); }
  return cutPiece('big leaves', 9.0, 7.8, [
    [PAL.leafD, (g) => { for (const [x, y, L, a] of leaves.filter((_, i) => i % 2)) fillLeaf(g, x, y, L, a, 0.42); }, { lip: 1, shadow: 1 }],
    [PAL.leaf, (g) => { for (const [x, y, L, a] of leaves.filter((_, i) => !(i % 2))) fillLeaf(g, x, y, L * 0.92, a, 0.42); }, { lip: 1, shadow: 1 }],
    [mix(PAL.leaf, PAL.cream, 0.4), (g) => { g.lineWidth = 0.06; for (const [x, y, L, a] of leaves) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L * 0.85, y + Math.sin(a) * L * 0.85); g.stroke(); } }, { print: true }],
  ], { res: 30 });
}

// ---- the role tag at a figure's feet, and the push pin --------------------------------------------------------
export function roleTag(name, sz) {
  const fs = 0.62 * sz, w = Math.max(1.5, name.length * fs * 0.55 + 0.5 * sz), h = 1.04 * sz;
  return { pts: rrPts(-w / 2, 0, w, h, 0.12 * sz), rimW: 0.04, w, paint: (P) => {
    P.gradient(PAL.creamD, PAL.cream, 0);
    P.layer((g) => { g.beginPath(); pR(g, -w / 2 - 0.1, 0, w + 0.2, 0.16 * sz); g.fill(); }, PAL.orange, { lip: 0.8, shade: 0.4 });
    printText(P, name, 0, 0.36 * sz, fs, PAL.inkD, { weight: 800, maxW: w - 0.28 * sz });
  } };
}

/** The hint pin pushed through a role tag's top corner. */
export function tagPin(w, sz) {
  const r = 0.3 * sz;
  return { noFoot: true, noSkip: true, ...cutPiece('tag pin', 1.2 * sz, 1.2 * sz, [
    [PAL.orangeD, (g) => { g.beginPath(); pE(g, 0, 0.42 * sz, r, r * 0.92); g.fill(); }, { lip: 1, rim: 0.6, shadow: 1.4 }],
    [PAL.orangeL, (g) => { g.beginPath(); pE(g, -0.09 * sz, 0.49 * sz, r * 0.42, r * 0.34); g.fill(); }, { lip: 0.6 }],
  ], { finish: false, at: [-w / 2 + 0.28 * sz, 0.62 * sz] }) };
}

