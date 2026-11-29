// Floor Plan scene: the six colleagues. Each is a paper doll of several cards on one hinge (hair behind, legs, body,
// arms beside it, head, hair in front, an accessory, a prop), every card its own depth so the order never flips. Each
// role reads without color: partner = long coat + briefcase; director = hair bun + rolled plans; manager = big curls +
// clipboard; senior = bald with a beard and glasses + laptop; associate = high ponytail + folder stack; analyst =
// headphones + mug.
import { P2 } from './engine.js';
import { PAL, SKIN, HAIR } from './palette.js';
import { cutPiece, pR, pE, pP } from './pieces.js';

const { fillLimb, mix, shade, rgba } = P2;
const TW = 3.2, TH = 4.3;   // the trace box every part shares (figure units: x centered, y up from the feet)

const DOLLS = {
  // brand wash: suits and knits in charcoal, grays and cream, at most one tangerine piece each
  partner: { skin: SKIN[3], hair: HAIR.gray, top: PAL.navy, pants: PAL.tealD, shoes: PAL.inkD, prop: 'briefcase', coat: true },
  director: { skin: SKIN[0], hair: HAIR.brown, top: PAL.teal, pants: PAL.navyD, shoes: PAL.kraftD, prop: 'tube', bun: true },
  manager: { skin: SKIN[2], hair: HAIR.black, top: PAL.gray1, pants: PAL.navy, shoes: PAL.inkD, prop: 'clipboard', curls: true },
  senior: { skin: SKIN[1], hair: HAIR.auburn, top: PAL.navy, pants: PAL.gray3, shoes: PAL.inkD, prop: 'laptop', bald: true },
  associate: { skin: SKIN[4], hair: HAIR.black, top: PAL.cream, pants: PAL.navyD, shoes: PAL.navy, prop: 'folders', pony: true, skirt: PAL.teal },
  analyst: { skin: SKIN[5], hair: HAIR.ginger, top: PAL.orange, pants: PAL.navyL, shoes: PAL.cream, prop: 'mug', phones: true },
};
export const ROLE_IDS = Object.keys(DOLLS);

const SH = 2.2, SX = 0.58;    // shoulder height and half-width

function legs(d) {
  const parts = [
    [d.pants, (g) => { g.beginPath(); pR(g, -0.4, 0.18, 0.34, 1.2, 0.13); pR(g, 0.06, 0.18, 0.34, 1.2, 0.13); pR(g, -0.42, 0.98, 0.84, 0.42, 0.16); g.fill(); }, { lip: 1, rim: 0.4 }],
    [d.shoes, (g) => { g.beginPath(); pR(g, -0.52, 0, 0.48, 0.26, 0.11); pR(g, 0.04, 0, 0.48, 0.26, 0.11); g.fill(); }, { lip: 1, shadow: 1 }],
  ];
  if (d.skirt) parts.push([d.skirt, (g) => { g.beginPath(); pP(g, [[-0.5, 1.4], [0.5, 1.4], [0.64, 0.72], [-0.64, 0.72]]); g.fill(); }, { lip: 1, rim: 0.4, shadow: 1 }]);
  if (d.prop === 'mug') parts.push([PAL.cream, (g) => { g.beginPath(); pR(g, -0.5, 0.14, 0.44, 0.06); pR(g, 0.06, 0.14, 0.44, 0.06); g.fill(); }, { lip: 0.5 }]);
  return parts;
}

function torso(d) {
  const t = d.top, parts = [];
  if (d.coat) {
    parts.push([t, (g) => { g.beginPath(); g.moveTo(-SX, SH + 0.15); g.quadraticCurveTo(-SX - 0.06, SH + 0.32, -0.3, SH + 0.32); g.lineTo(0.3, SH + 0.32); g.quadraticCurveTo(SX + 0.06, SH + 0.32, SX, SH + 0.15); g.lineTo(0.74, 0.6); g.lineTo(-0.74, 0.6); g.closePath(); g.fill(); }, { rim: 0.5, lip: 1 }]);
    parts.push([PAL.cream, (g) => { g.beginPath(); pP(g, [[-0.24, SH + 0.3], [0.24, SH + 0.3], [0, 1.65]]); g.fill(); }, { lip: 0.8 }]);
    parts.push([PAL.gray2, (g) => { g.beginPath(); pP(g, [[-0.07, SH + 0.22], [0.07, SH + 0.22], [0.1, 1.8], [0, 1.7], [-0.1, 1.8]]); g.fill(); }, { lip: 1, shadow: 1 }]);
    parts.push([PAL.navyL, (g) => { g.beginPath(); pP(g, [[-0.3, SH + 0.3], [-0.04, 1.6], [-0.22, 1.6], [-0.5, 2.1]]); pP(g, [[0.3, SH + 0.3], [0.5, 2.1], [0.22, 1.6], [0.04, 1.6]]); g.fill(); }, { lip: 1, shadow: 1.2 }]);
    parts.push([PAL.orange, (g) => { g.beginPath(); pP(g, [[0.26, 2.0], [0.46, 2.0], [0.42, 2.12], [0.36, 2.06], [0.3, 2.13]]); g.fill(); }, { lip: 1 }]);
    parts.push([PAL.cream, (g) => { g.beginPath(); for (const y of [1.45, 1.15, 0.85]) pE(g, -0.12, y, 0.05, 0.05); g.fill(); }, { print: true }]);
    parts.push([shade(t, -0.25), (g) => { g.lineWidth = 0.035; g.beginPath(); g.moveTo(0, 1.6); g.lineTo(0, 0.62); g.stroke(); }, { print: true }]);
    return parts;
  }
  parts.push([t, (g) => { g.beginPath(); pR(g, -SX, 1.15, SX * 2, SH + 0.32 - 1.15, 0.3); g.fill(); }, { rim: 0.5, lip: 1 }]);
  if (d.prop === 'tube') {     // director: blazer, cream shirt, an orange scarf
    parts.push([PAL.cream, (g) => { g.beginPath(); pP(g, [[-0.22, SH + 0.3], [0.22, SH + 0.3], [0, 1.6]]); g.fill(); }, { lip: 0.8 }]);
    parts.push([PAL.tealD, (g) => { g.beginPath(); pP(g, [[-0.3, SH + 0.3], [-0.03, 1.55], [-0.24, 1.55], [-0.5, 2.05]]); pP(g, [[0.3, SH + 0.3], [0.5, 2.05], [0.24, 1.55], [0.03, 1.55]]); g.fill(); }, { lip: 1, shadow: 1.2 }]);
    parts.push([PAL.orange, (g) => { g.beginPath(); pR(g, -0.34, SH + 0.14, 0.68, 0.2, 0.1); pR(g, 0.08, 1.45, 0.2, 0.92, 0.08); g.fill(); }, { lip: 1, shadow: 1.3 }]);
    parts.push([PAL.cream, (g) => { g.beginPath(); for (let i = 0; i < 3; i++) pR(g, 0.1, 1.55 + i * 0.22, 0.16, 0.06); g.fill(); }, { print: true }]);
  } else if (d.prop === 'clipboard') {   // manager: cardigan over a teal shirt, lanyard
    parts.push([PAL.navy, (g) => { g.beginPath(); pP(g, [[-0.26, SH + 0.3], [0.26, SH + 0.3], [0.12, 1.2], [-0.12, 1.2]]); g.fill(); }, { lip: 0.8 }]);
    parts.push([PAL.navy, (g) => { g.lineWidth = 0.06; g.beginPath(); g.moveTo(-0.22, SH + 0.28); g.lineTo(0, 1.95); g.lineTo(0.22, SH + 0.28); g.stroke(); }, { print: true }]);
    parts.push([PAL.gray2, (g) => { g.beginPath(); pR(g, -SX, 1.15, SX * 2, 0.18, 0.06); g.fill(); }, { lip: 0.6 }]);
  } else if (d.prop === 'laptop') {      // senior: shirt, navy vest, teal tie
    parts.push([PAL.cream, (g) => { g.beginPath(); pR(g, -SX, 1.15, SX * 2, SH + 0.32 - 1.15, 0.3); g.fill(); }, { lip: 0.5 }]);
    parts.push([PAL.navy, (g) => { g.beginPath(); pP(g, [[-0.48, SH + 0.1], [-0.18, SH + 0.1], [0, 1.6], [0.18, SH + 0.1], [0.48, SH + 0.1], [0.5, 1.2], [-0.5, 1.2]]); g.fill(); }, { lip: 1, shadow: 1.2, rim: 0.3 }]);
    parts.push([PAL.orange, (g) => { g.beginPath(); pP(g, [[-0.07, SH + 0.28], [0.07, SH + 0.28], [0.1, 1.75], [0, 1.62], [-0.1, 1.75]]); g.fill(); }, { lip: 1, shadow: 1 }]);
    parts.push([PAL.cream, (g) => { g.beginPath(); for (const y of [1.45, 1.3]) pE(g, 0, y, 0.045, 0.045); g.fill(); }, { print: true }]);
  } else if (d.prop === 'folders') {     // associate: blouse with an orange collar
    parts.push([PAL.orange, (g) => { g.beginPath(); pE(g, -0.15, SH + 0.24, 0.2, 0.1, -0.3); pE(g, 0.15, SH + 0.24, 0.2, 0.1, 0.3); g.fill(); }, { lip: 1, shadow: 1.2 }]);
  } else {                               // analyst: hoodie
    parts.push([shade(t, -0.12), (g) => { g.beginPath(); pE(g, 0, SH + 0.28, 0.42, 0.16); g.fill(); }, { lip: 1, shadow: 1 }]);
    parts.push([PAL.orangeD, (g) => { g.beginPath(); pR(g, -0.36, 1.3, 0.72, 0.42, 0.12); g.fill(); }, { lip: 1, shadow: 1 }]);
    parts.push([PAL.cream, (g) => { g.lineWidth = 0.04; g.beginPath(); g.moveTo(-0.1, SH + 0.2); g.lineTo(-0.12, 1.9); g.moveTo(0.1, SH + 0.2); g.lineTo(0.12, 1.92); g.stroke(); }, { print: true }]);
  }
  return parts;
}

function arm(d, side) {
  const s = side, sk = d.skin, sl = d.top === PAL.cream ? PAL.creamD : d.top;
  let path;
  const bent = d.prop === 'clipboard' || d.prop === 'folders' || (d.prop === 'mug' && s > 0) || (d.prop === 'tube' && s < 0);
  if (bent && d.prop === 'mug') path = [SX * s + 0.05, SH, 0.95, 1.6, 0.52, 1.72];
  else if (bent && d.prop === 'tube') path = [-SX - 0.05, SH, -0.95, 1.65, -0.35, 1.58];
  else if (bent) path = [(SX + 0.05) * s, SH, 0.82 * s, 1.68, 0.48 * s, 1.62];
  else path = [(SX + 0.06) * s, SH, (SX + 0.2) * s, 1.75, (SX + 0.16) * s, 1.3];
  const [x0, y0, cx, cy, x1, y1] = path;
  return [
    [sl, (g) => { fillLimb(g, x0, y0, cx, cy, x1, y1, 0.34, 0.27); }, { lip: 1, rim: 0.3, shadow: 1 }],
    [shade(sl, -0.15), (g) => { const t = 0.86, mt = 1 - t, xx = mt * mt * x0 + 2 * mt * t * cx + t * t * x1, yy = mt * mt * y0 + 2 * mt * t * cy + t * t * y1; g.beginPath(); pE(g, xx, yy, 0.16, 0.1); g.fill(); }, { lip: 0.6 }],
    [sk, (g) => { g.beginPath(); pE(g, x1 + (bent ? 0 : 0.01 * s), y1 - (bent ? 0 : 0.07), 0.14, 0.14); g.fill(); }, { lip: 1, shadow: 1 }],
  ];
}

function head(d) {
  const sk = mix(d.skin, '#fff3e4', 0.08), parts = [
    [shade(sk, -0.12), (g) => { g.beginPath(); pR(g, -0.14, SH + 0.05, 0.28, 0.4, 0.06); g.fill(); }, { lip: 0.5 }],
    [sk, (g) => { g.beginPath(); pE(g, 0, 2.92, 0.5, 0.5); pE(g, -0.49, 2.86, 0.11, 0.14); pE(g, 0.49, 2.86, 0.11, 0.14); g.fill(); }, { lip: 1, rim: 0.4, shadow: 1 }],
    [PAL.orangeL, (g) => { g.globalAlpha = 0.5; g.beginPath(); pE(g, -0.28, 2.74, 0.1, 0.07); pE(g, 0.28, 2.74, 0.1, 0.07); g.fill(); }, { print: true }],
    [PAL.inkD, (g) => {
      g.beginPath(); pE(g, -0.17, 2.88, 0.055, 0.075); pE(g, 0.17, 2.88, 0.055, 0.075); g.fill();
      g.lineWidth = 0.045; g.beginPath(); g.arc(0, 2.76, 0.13, -Math.PI * 0.85, -Math.PI * 0.15); g.stroke();
      g.lineWidth = 0.035; g.beginPath(); g.moveTo(-0.25, 3.03); g.lineTo(-0.1, 3.05); g.moveTo(0.1, 3.05); g.lineTo(0.25, 3.03); g.stroke();
      g.fillStyle = '#fff6e6'; g.beginPath(); pE(g, -0.15, 2.91, 0.018, 0.022); pE(g, 0.19, 2.91, 0.018, 0.022); g.fill();
    }, { print: true }],
  ];
  if (d.bald) parts.push([PAL.navyD, (g) => { g.lineWidth = 0.04; g.beginPath(); g.arc(-0.18, 2.88, 0.14, 0, 7); g.moveTo(0.32, 2.88); g.arc(0.18, 2.88, 0.14, 0, 7); g.moveTo(-0.04, 2.9); g.lineTo(0.04, 2.9); g.stroke(); }, { print: true }]);
  return parts;
}

function hairBack(d) {
  const h = d.hair;
  if (d.bun) return [[h, (g) => { g.beginPath(); pE(g, 0, 2.96, 0.56, 0.55); pE(g, 0, 3.55, 0.27, 0.25); g.fill(); }, { lip: 1, rim: 0.4 }], [PAL.gray3, (g) => { g.beginPath(); pR(g, -0.2, 3.3, 0.4, 0.08, 0.04); g.fill(); }, { lip: 0.6 }]];
  if (d.curls) return [[h, (g) => { g.beginPath(); pE(g, 0, 2.98, 0.7, 0.64); g.fill(); }, { lip: 1, rim: 0.4 }]];
  if (d.pony) return [[h, (g) => { g.beginPath(); pE(g, 0, 2.9, 0.58, 0.6); pR(g, -0.6, 2.25, 1.2, 0.7, 0.25); g.fill(); fillLimb(g, 0.25, 3.35, 1.05, 3.4, 0.95, 2.25, 0.36, 0.14); }, { lip: 1, rim: 0.4 }], [PAL.gray2, (g) => { g.beginPath(); pE(g, 0.42, 3.34, 0.1, 0.13, 0.6); g.fill(); }, { lip: 1, shadow: 1 }]];
  if (d.phones) return [[h, (g) => { g.beginPath(); pE(g, 0, 2.98, 0.55, 0.55); g.fill(); }, { lip: 1, rim: 0.4 }]];
  if (d.coat) return [[h, (g) => { g.beginPath(); pE(g, 0, 2.98, 0.55, 0.52); g.fill(); }, { lip: 1, rim: 0.4 }]];
  if (d.bald) return [[h, (g) => { g.beginPath(); pE(g, 0, 2.98, 0.58, 0.26); g.fill(); }, { lip: 1, rim: 0.4 }]];
  return null;
}

function hairFront(d) {
  const h = d.hair;
  if (d.bald) return null;
  if (d.curls) return [[h, (g) => { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = Math.PI * (-0.08 + 1.16 * i / 8); pE(g, Math.cos(a) * 0.5, 2.98 + Math.sin(a) * 0.42, 0.2, 0.19); } pE(g, 0, 3.32, 0.32, 0.2); g.fill(); }, { lip: 1, rim: 0.3, shadow: 1 }]];
  if (d.coat) return [[h, (g) => { g.beginPath(); pE(g, 0.05, 3.22, 0.5, 0.24); pE(g, -0.32, 3.12, 0.22, 0.2); pE(g, 0.4, 3.1, 0.16, 0.2); g.fill(); }, { lip: 1, rim: 0.3, shadow: 1 }],
    [shade(h, -0.35), (g) => { g.lineWidth = 0.05; g.beginPath(); g.moveTo(-0.2, 3.42); g.quadraticCurveTo(-0.05, 3.2, 0.32, 3.18); g.stroke(); g.beginPath(); g.moveTo(0.05, 3.4); g.quadraticCurveTo(0.2, 3.28, 0.42, 3.25); g.stroke(); }, { print: true }]];
  if (d.bun) return [[h, (g) => { g.beginPath(); pE(g, 0, 3.22, 0.5, 0.22); pE(g, -0.3, 3.12, 0.24, 0.2); pE(g, 0.34, 3.1, 0.18, 0.18); g.fill(); }, { lip: 1, rim: 0.3, shadow: 1 }]];
  if (d.pony) return [[h, (g) => { g.beginPath(); pE(g, 0, 3.22, 0.52, 0.24); pE(g, -0.36, 3.02, 0.18, 0.28); pE(g, 0.38, 3.02, 0.16, 0.26); g.fill(); }, { lip: 1, rim: 0.3, shadow: 1 }]];
  return [[h, (g) => { g.beginPath(); pE(g, 0, 3.22, 0.5, 0.24); for (let i = 0; i < 4; i++) pE(g, -0.32 + i * 0.21, 3.08, 0.13, 0.12); g.fill(); }, { lip: 1, rim: 0.3, shadow: 1 }]];
}

function accessory(d) {
  if (d.bald) return [[d.hair, (g) => { g.beginPath(); g.moveTo(-0.44, 2.86); g.quadraticCurveTo(-0.46, 2.3, 0, 2.28); g.quadraticCurveTo(0.46, 2.3, 0.44, 2.86); g.quadraticCurveTo(0.2, 2.68, 0, 2.7); g.quadraticCurveTo(-0.2, 2.68, -0.44, 2.86); g.closePath(); g.fill(); }, { lip: 1, rim: 0.4, shadow: 1 }],
    [mix(d.hair, '#fff0dc', 0.55), (g) => { g.lineWidth = 0.04; g.beginPath(); g.arc(0, 2.58, 0.1, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }, { print: true }]];
  if (d.phones) return [[PAL.navy, (g) => { g.lineWidth = 0.13; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(0, 2.92, 0.6, Math.PI * 0.04, Math.PI * 0.96); g.stroke(); g.beginPath(); pR(g, -0.72, 2.66, 0.26, 0.42, 0.12); pR(g, 0.46, 2.66, 0.26, 0.42, 0.12); g.fill(); }, { lip: 1, rim: 0.4, shadow: 1.2 }],
    [PAL.gray2, (g) => { g.beginPath(); pE(g, -0.59, 2.87, 0.06, 0.1); pE(g, 0.59, 2.87, 0.06, 0.1); g.fill(); }, { lip: 0.8 }]];
  return null;
}

function prop(d) {
  switch (d.prop) {
    case 'briefcase': return [[PAL.kraftD, (g) => { g.lineWidth = 0.08; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(0.9, 1.08, 0.15, Math.PI, 0); g.stroke(); g.beginPath(); pR(g, 0.52, 0.42, 0.78, 0.62, 0.06); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1.2 }],
      [shade(PAL.kraftD, -0.2), (g) => { g.beginPath(); pR(g, 0.52, 0.84, 0.78, 0.07); g.fill(); }, { lip: 0.5 }],
      [PAL.mustard, (g) => { g.beginPath(); pR(g, 0.84, 0.76, 0.14, 0.13, 0.02); g.fill(); }, { lip: 1 }]];
    case 'tube': return [[PAL.cream, (g) => { g.lineWidth = 0.3; g.lineCap = 'round'; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(-1.25, 1.32); g.lineTo(0.3, 2.06); g.stroke(); }, { lip: 1, rim: 0.5, shadow: 1 }],
      [PAL.navy, (g) => { g.lineWidth = 0.32; g.lineCap = 'butt'; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(-1.32, 1.29); g.lineTo(-1.12, 1.38); g.stroke(); }, { lip: 1, shadow: 0.8 }],
      [PAL.tealL, (g) => { g.lineWidth = 0.035; for (const t of [0.35, 0.55, 0.75]) { const x = -1.25 + 1.55 * t, y = 1.32 + 0.74 * t; g.beginPath(); g.moveTo(x - 0.07, y + 0.13); g.lineTo(x + 0.07, y - 0.13); g.stroke(); } }, { print: true }]];
    case 'clipboard': return [[PAL.kraft, (g) => { g.beginPath(); pR(g, -0.42, 1.35, 0.84, 1.0, 0.06); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1.3 }],
      [PAL.cream, (g) => { g.beginPath(); pR(g, -0.34, 1.43, 0.68, 0.8, 0.02); g.fill(); }, { lip: 1, shadow: 1 }],
      [PAL.navyL, (g) => { g.lineWidth = 0.035; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(-0.24, 2.02 - k * 0.15); g.lineTo(0.18 - (k % 2) * 0.1, 2.02 - k * 0.15); g.stroke(); } }, { print: true }],
      [PAL.navyD, (g) => { g.beginPath(); pR(g, -0.18, 2.26, 0.36, 0.16, 0.04); g.fill(); }, { lip: 1, shadow: 1.2 }],
      [d.skin, (g) => { g.beginPath(); pE(g, -0.44, 1.64, 0.14, 0.14); pE(g, 0.44, 1.64, 0.14, 0.14); g.fill(); }, { lip: 1, shadow: 1 }]];
    case 'laptop': return [[PAL.navyD, (g) => { g.beginPath(); pR(g, 0.28, 1.5, 1.05, 0.2, 0.05); g.fill(); }, { lip: 1, rim: 0.5, shadow: 1.2 }],
      [PAL.navyL, (g) => { g.beginPath(); pR(g, 0.32, 1.62, 0.98, 0.05, 0.02); g.fill(); }, { lip: 0.6 }],
      [PAL.orange, (g) => { g.beginPath(); pE(g, 1.18, 1.58, 0.04, 0.04); g.fill(); }, { print: true }]];
    case 'folders': return [[PAL.navy, (g) => { g.beginPath(); pR(g, -0.5, 1.25, 1.0, 0.3, 0.04); g.fill(); }, { lip: 1, rim: 0.4, shadow: 1.2 }],
      [PAL.gray1, (g) => { g.beginPath(); pR(g, -0.46, 1.52, 0.94, 0.28, 0.04); pR(g, 0.2, 1.78, 0.26, 0.08, 0.02); g.fill(); }, { lip: 1, shadow: 1.2 }],
      [PAL.cream, (g) => { g.beginPath(); pR(g, -0.52, 1.78, 1.0, 0.3, 0.04); g.fill(); }, { lip: 1, shadow: 1.2 }],
      [PAL.teal, (g) => { g.beginPath(); pR(g, -0.44, 2.05, 0.92, 0.26, 0.04); pR(g, -0.4, 2.29, 0.26, 0.08, 0.02); g.fill(); }, { lip: 1, shadow: 1.2 }],
      [d.skin, (g) => { g.beginPath(); pE(g, -0.5, 1.6, 0.14, 0.14); pE(g, 0.5, 1.6, 0.14, 0.14); g.fill(); }, { lip: 1, shadow: 1 }]];
    case 'mug': return [[PAL.cream, (g) => { g.beginPath(); pR(g, 0.36, 1.62, 0.36, 0.42, 0.05); g.fill(); g.lineWidth = 0.07; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(0.76, 1.84, 0.1, -1.4, 1.4); g.stroke(); }, { lip: 1, rim: 0.5, shadow: 1.2 }],
      [PAL.gray3, (g) => { g.beginPath(); pR(g, 0.36, 1.78, 0.36, 0.1); g.fill(); }, { lip: 0.6 }],
      [d.skin, (g) => { g.beginPath(); pE(g, 0.4, 1.74, 0.13, 0.13); g.fill(); }, { lip: 1, shadow: 1 }]];
  }
  return null;
}

export function pushPin() {
  // a big orange push pin through the left shoulder, with a pale glint: the hint mark
  return cutPiece('pin', TW, TH, [
    [PAL.navyD, (g) => { g.lineWidth = 0.07; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(-0.56, 2.2); g.lineTo(-0.62, 1.95); g.stroke(); }, { lip: 0.5 }],
    [PAL.orangeD, (g) => { g.beginPath(); pR(g, -0.69, 2.12, 0.28, 0.24, 0.08); g.fill(); }, { lip: 1, shadow: 1 }],
    [PAL.orange, (g) => { g.beginPath(); pE(g, -0.56, 2.5, 0.38, 0.32); g.fill(); }, { lip: 1, rim: 0.7, shadow: 1.6 }],
    [PAL.orangeL, (g) => { g.beginPath(); pE(g, -0.68, 2.58, 0.14, 0.09, -0.4); g.fill(); }, { lip: 0.6 }],
  ], { finish: false });
}

/** The doll's part specs back to front: [{ name, spec, dz }]. */
export function dollParts(role) {
  const d = DOLLS[role], out = [];
  const add = (name, parts, dz) => { if (parts) out.push({ name, dz, spec: cutPiece(role + ' ' + name, TW, TH, parts, { finish: name === 'torso' || name === 'legs' }) }); };
  add('hairBack', hairBack(d), -0.07);
  if (d.prop === 'tube' || d.prop === 'laptop') { add('legs', legs(d), -0.04); add('torso', torso(d), -0.02); add('prop', prop(d), -0.005); }
  else { add('legs', legs(d), -0.04); add('torso', torso(d), -0.02); }
  add('armL', arm(d, -1), 0.0);
  add('armR', arm(d, 1), 0.003);
  add('head', head(d), 0.012);
  add('hair', hairFront(d), 0.02);
  add('acc', accessory(d), 0.026);
  if (!(d.prop === 'tube' || d.prop === 'laptop')) add('prop', prop(d), 0.034);
  return out;
}
