/*
PAPER SPEC (Floor Plan play scene)
BRIEF      a small paper office folding up out of a pop-up book page; a calm deduction puzzle; four moods across one
           workday (morning, midday, golden, night with lamps); must-haves: window at the LEFT end of the back wall,
           door at the RIGHT end, N desks (3-5) between them with lettered tent tags, N colleagues as paper dolls with
           role tags at their feet, a lobby strip in the foreground; must-nots: logos, any text beyond desk letters and
           role tags, likeness to real people, saturated UI color. Reference: gallery bakery-interior (papercraft: the
           quality and density target), figure-sheet and material-close (craft only).
SUBJECT    an office interior of cards seen pitched down into it; the twist: the book page beyond the back wall is
           printed with the floor plan the room folds up from. The eye goes to the row of desks and who stands at each.
STOCK      matte cardstock for every piece (kit tooth 0.4, felt 0.3-0.5), kraft card backs, the ground a printed sheet
           with the cream page multiplied in.
PALETTE    page #efe2c6 + plan ink #9aa7b4; floor oak #e6d6b8 / #d6c19c; lead family kraft #c59a68 / #d8b585 / #a27748;
           supporting teal #5f8f88 / #8db3a8 and navy #3a4b66 / #566b8a; single accent paper-orange #d9692f / #eb9a68 /
           #b4481c (from #FD5108, muted); mustard #d1a24a and sage #8a9a62 as small notes; ink #4a3426; cream #f6ecd8;
           shadow tint per mood (violet umber morning, amber midday, cool violet golden, navy night); lamp #ffc761.
LIGHT      key from the window side and a little toward the camera: morning [-0.85, 0.95, 0.55], midday [-0.5, 1.35,
           0.45], golden [-1.0, 0.62, 0.42] (long shadows), night [-0.55, 1.0, 0.6] dim blue; frontal fill term 0.12 x k;
           night lit by desk lamps, lit panes across the street and the corridor glass.
LENS       pitch 44 deg, mild perspective (D 70); sharp band spans desks to lobby (~40 % of the frame), max blur ~9 px @
           1080 on the short side, growing above the wall top and below the lobby; big blurred leaves and boxes overlap
           the bottom edge.
FORMAT     the canvas's own CSS size x devicePixelRatio (cap 2): desktop 1366x768 with the office in the left ~70 %
           (memos cover the right 30 %), phone portrait 390x844 with the canvas the top ~52 % (a tighter layout).
GROUND     pale oak planks (torn edge where the floor meets the page), a teal lobby rug with an orange border, and the
           cream page printed with plan lines beyond the back wall; window light falls on the planks by day.
LAYOUT     leading line: the desk row, window to door, with the lobby rug parallel in front; landmarks: window with
           curtains, door with a glass light, the wall clock; groups: plant + filing cabinet + boxes by the window,
           coffee station + coat stand by the door, printer + basket on the right, credenzas, pinboard, shelf, picture,
           whiteboard on the wall; foreground blurred leaves and boxes. ~22 kinds of piece.
MOTION     hinge rotation only (kit FlapSpring): page rises far to near over ~1.1 s, closes near to far over ~0.6 s;
           a figure moves by folding down (0.17 s), sliding flat (0.18 s) and rising (springy, ~8-12 % overshoot);
           wrong = named dolls wobble on their hinges; solved = lamps catch, pennants pop up, the dolls hop; reduced
           motion swaps every fold for a 0.25 s cross-fade and stops the life.
LIFE       a paper plane gliding across now and then (and its soft shadow), coffee steam curls (grow in, shrink away),
           a gently swaying potted plant, dust motes in the window light by day; at night lamps switch on one by one.
TYPES      cards (tags, props, plants, cabinets), layered flats on the wall panels (clock, pinboard, shelf, picture,
           whiteboard, curtains), slotted cross (coat stand), box-fold desks (front card + top deck + hosted props),
           dolls of 6-9 cards per colleague, printed ground (planks, rug, plan).
SOUND      none here (the game's own sound module).
BANNED     look.md section 12: gloss, gray or black shadows, a color fog, sticker halos, flat vector fills, one-card
           people, edge-on slivers, scale or fade pop-ins (fades only under reduced motion), an empty plain, a horizon.
QA         1366x768 and 390x844: settled pages N=3/4/5 in morning and night (and midday, golden), mid-rise, a selected
           figure, figures at desks, wrong, solved, finale; 3x crops of a doll, a tag and a desk.
*/
import { createEngine, P2, mk, filterOK, tintInPlace, softBlur, Spring, sinP, cosP, DIST } from './engine.js';
import { PAL, MOODS } from './palette.js';
import * as A from './pieces.js';
import { dollParts, pushPin, ROLE_IDS } from './figures.js';

const ROLE_NAMES = { partner: 'Partner', director: 'Director', manager: 'Manager', senior: 'Senior', associate: 'Associate', analyst: 'Analyst' };
const LETTERS = 'ABCDEFGH';
const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

function layout(n, kind) {
  const P = kind === 'portrait'
    ? { pitch: 3.05, deskW: 2.7, extra: 1.3, winW: 1.75, doorW: 1.45, lobbyZ: [2.75], wallH: 5.7, winOff: 0.42, doorOff: 0.42 }
    : { pitch: 4.3, deskW: 3.4, extra: 2.7, winW: 2.8, doorW: 2.0, lobbyZ: [4.4], wallH: 6.2, winOff: 0.85, doorOff: 0.8 };
  const L = { n, kind, ...P, zWall: -7.4, zDF: -2.0, deskD: 1.45, deskH: 1.42 };
  L.zDB = L.zDF - L.deskD; L.zFig = L.zDB - 0.4; L.zChair = L.zFig - 0.32;
  L.deskX = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * P.pitch);
  L.xL = L.deskX[0] - P.pitch / 2 - P.extra; L.xR = -L.xL;
  L.winPanel = [L.xL, L.xL + P.winW + 2 * P.winOff - 0.2]; L.win = { x0: L.xL + P.winOff, x1: L.xL + P.winOff + P.winW, y0: 2.75, y1: 2.75 + Math.min(2.9, P.wallH - 3.5) };
  L.doorPanel = [L.xR - P.doorW - 2 * P.doorOff, L.xR]; L.door = { x0: L.xR - P.doorOff - P.doorW, x1: L.xR - P.doorOff, y1: Math.min(4.35, P.wallH - 1.75) };
  L.clockY = (L.door.y1 + 0.22 + P.wallH - 0.56) / 2; L.clockR = Math.min(0.46, (P.wallH - 0.56 - L.door.y1 - 0.22) / 2 - 0.08);
  L.lobby = Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * Math.min(P.pitch, 4.3), z: P.lobbyZ[0] }));
  L.lobbyZ0 = Math.min(...L.lobby.map((s) => s.z)); L.lobbyZ1 = Math.max(...L.lobby.map((s) => s.z));
  L.tagDZ = kind === 'portrait' ? 0.5 : 0.7;
  return L;
}

function create(canvas, opts = {}) {
  const reduced = !!opts.reducedMotion, effects = opts.effects !== false;
  const E = createEngine(canvas);
  E.still = reduced || !effects;
  const raws = new Map(), grounds = new Map();
  let F = null, L = null, page = null, auto = true, paused = false, frames = 0, lastOpen = null, ready = false;
  const chan = { page: null, react: null };
  const settle = (c) => { if (chan[c]) { const r = chan[c].resolve; chan[c] = null; r(); } };

  // ---- framing -------------------------------------------------------------------------------------------------
  function measure() {
    const r = canvas.getBoundingClientRect(), cw = Math.max(1, r.width || canvas.clientWidth || 300), ch = Math.max(1, r.height || canvas.clientHeight || 150);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return { cw, ch, dpr, W: Math.round(cw * dpr), H: Math.round(ch * dpr), kind: cw / ch < 1.1 ? 'portrait' : 'desktop' };
  }
  function frameFor(m, Lx, seated) {
    // fit what play needs (window to door, the desks, the lobby and its tags; the lobby is left out when everyone is
    // seated, as in the finale); the wall's ends and the dressing run past the frame edges. Portrait leaves the top
    // ~11 % for the HUD title row.
    const reg = m.kind === 'portrait' ? [0.012, 0.988, 0.11, 0.985] : [0.02, 0.685, 0.06, 0.95];
    const mx = m.kind === 'portrait' ? 0.12 : 0.5, lx0 = Lx.lobby[0].x - 1.6, lx1 = Lx.lobby[Lx.n - 1].x + 1.6;
    const zFront = seated ? Lx.zDF + 2.1 : Lx.lobbyZ1 + Lx.tagDZ + (m.kind === 'portrait' ? 1.25 : 0.6);
    const pts = [[Lx.win.x0 - mx, Lx.wallH, Lx.zWall], [Lx.door.x1 + mx, Lx.wallH, Lx.zWall], [Lx.win.x0 - mx, 0, Lx.zWall], [Lx.door.x1 + mx, 0, Lx.zWall],
      [Lx.deskX[0] - Lx.pitch / 2, 0, zFront], [Lx.deskX[Lx.n - 1] + Lx.pitch / 2, 0, zFront]];
    if (!seated) pts.push([lx0, 0, zFront], [lx1, 0, zFront]);
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (const [x, y, z] of pts) { const k = DIST / (DIST - z * cosP), px = x * k, py = (z * sinP - y * cosP) * k; bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px); by0 = Math.min(by0, py); by1 = Math.max(by1, py); }
    const rw = (reg[1] - reg[0]) * m.W, rh = (reg[3] - reg[2]) * m.H;
    let S = Math.min(rw / (bx1 - bx0), rh / (by1 - by0));
    S = Math.min(S, (m.kind === 'portrait' ? 0.24 : 0.17) * m.H / (3.5 * cosP));
    const CX = reg[0] * m.W + (rw - (bx1 - bx0) * S) / 2 - bx0 * S, CY = reg[2] * m.H + (rh - (by1 - by0) * S) / 2 - by0 * S;
    const f = { ...m, S, CX, CY, blur: effects };
    const yAt = (y, z) => { const k = DIST / (DIST - z * cosP); return (CY + (z * sinP - y * cosP) * S * k) / m.H; };
    // the sharp band runs from the wall's foot to the lobby's front: desks, figures, tags and letters never blur;
    // the subject pieces are also printed sharp outright (build), so only the wall top and the edges soften
    const a = yAt(1.2, Lx.zWall), b = yAt(0, zFront);
    f.focusY = (a + b) / 2; f.band = Math.abs(b - a) + 0.04; f.ramp = 0.22;
    f.maxBlur = (m.kind === 'portrait' ? 4 : 7) * Math.min(m.W, m.H) / 1080;
    f.Q = Math.round(Math.max(16, Math.min(64, S)));
    const fontPx = (m.kind === 'portrait' ? 11 : 13) * m.dpr;
    f.tag = Math.max(0.55, Math.min(1.5, fontPx / (0.62 * S)));
    return f;
  }

  // ---- prints ----------------------------------------------------------------------------------------------------
  function raw(key, specFn, q, o = {}) {
    const k = key + '|' + q;
    let r = raws.get(k);
    if (!r) { const t0 = performance.now(); const spec = specFn(); r = A.printSpec(spec, q, E.sheet, hash(key), o); r.spec = spec; raws.set(k, r); const dt = performance.now() - t0; TIM.print += dt; TIM.top.push([key, Math.round(dt), r.canvas.width + 'x' + r.canvas.height]); }
    return r;
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000 + 1; }
  const rngFor = (key) => P2.rng(hash(key));

  function groundFor(Lx) {
    const key = Lx.n + Lx.kind;
    if (grounds.has(key)) return grounds.get(key);
    const b = { x0: -50, x1: 50, z0: -36, z1: 26, q: 12 }, c = mk((b.x1 - b.x0) * b.q, (b.z1 - b.z0) * b.q), x = c.getContext('2d');
    const X = (wx) => (wx - b.x0) * b.q, Z = (wz) => (wz - b.z0) * b.q, r = rngFor('ground' + key);
    x.fillStyle = PAL.page; x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 260; i++) { const px = r() * c.width, py = r() * c.height, rad = (1 + r() * 5) * b.q, gr = x.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, P2.rgba(P2.shade(PAL.page, -0.06), 0.18)); gr.addColorStop(1, P2.rgba(PAL.page, 0)); x.fillStyle = gr; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    // the floor plan the room folds up from, printed on the page beyond the wall
    x.strokeStyle = P2.rgba(PAL.pageInk, 0.55); x.lineCap = 'round';
    const wob = (v) => v + (r() - 0.5) * 0.06 * b.q;
    const room = (x0, z0, x1, z1) => { x.lineWidth = 0.14 * b.q; x.beginPath(); x.moveTo(wob(X(x0)), wob(Z(z0))); x.lineTo(wob(X(x1)), wob(Z(z0))); x.lineTo(wob(X(x1)), wob(Z(z1))); x.lineTo(wob(X(x0)), wob(Z(z1))); x.closePath(); x.stroke();
      x.lineWidth = 0.05 * b.q; x.beginPath(); x.moveTo(X(x0 + 0.3), Z(z0 + 0.3)); x.lineTo(X(x1 - 0.3), Z(z0 + 0.3)); x.lineTo(X(x1 - 0.3), Z(z1 - 0.3)); x.lineTo(X(x0 + 0.3), Z(z1 - 0.3)); x.closePath(); x.stroke();
      const dx = x0 + (x1 - x0) * (0.25 + r() * 0.5); x.beginPath(); x.arc(X(dx), Z(z1), 1.4 * b.q, Math.PI, Math.PI * 1.5); x.stroke(); };
    let zz = Lx.zWall - 2.2;
    for (let row = 0; row < 3; row++) { let xx = -46 + r() * 4; const dz = 6 + r() * 4; while (xx < 46) { const w = 7 + r() * 9; room(xx, zz - dz, xx + w, zz); xx += w + 1.2; } zz -= dz + 1.4; }
    x.lineWidth = 0.05 * b.q; for (let i = 0; i < 40; i++) { const px = -46 + r() * 92, pz = Lx.zWall - 3 - r() * 26; x.beginPath(); x.moveTo(X(px), Z(pz)); x.lineTo(X(px + 1.2), Z(pz)); x.moveTo(X(px), Z(pz - 0.25)); x.lineTo(X(px), Z(pz + 0.25)); x.stroke(); }
    // the office floor: oak planks, torn where it meets the page
    const edge = []; for (let xx = b.x0; xx <= b.x1; xx += 0.4) edge.push([xx, Lx.zWall - 0.45 + (r() - 0.5) * 0.18 + Math.sin(xx * 0.7) * 0.06]);
    const floorPath = () => { x.beginPath(); edge.forEach(([ex, ez], i) => (i ? x.lineTo(X(ex), Z(ez)) : x.moveTo(X(ex), Z(ez)))); x.lineTo(X(b.x1), Z(b.z1)); x.lineTo(X(b.x0), Z(b.z1)); x.closePath(); };
    x.save(); floorPath(); x.clip();
    x.fillStyle = PAL.floorL; x.fillRect(0, 0, c.width, c.height);
    const ph = 0.74;
    for (let z = Lx.zWall - 0.6; z < b.z1; z += ph) {
      let xx = b.x0 - r() * 4;
      while (xx < b.x1) { const len = 3 + r() * 4; x.fillStyle = P2.mix(PAL.floorL, PAL.floorD, 0.15 + r() * 0.55); x.fillRect(X(xx), Z(z), len * b.q, ph * b.q); x.fillStyle = P2.rgba(P2.shade(PAL.floorD, -0.25), 0.28); x.fillRect(X(xx), Z(z), 0.05 * b.q, ph * b.q);
        x.strokeStyle = P2.rgba(P2.shade(PAL.floorD, -0.15), 0.18); x.lineWidth = 0.035 * b.q; for (let k = 0; k < 2; k++) { const gz = z + ph * (0.3 + r() * 0.45); x.beginPath(); x.moveTo(X(xx + 0.2), Z(gz)); x.bezierCurveTo(X(xx + len * 0.3), Z(gz + 0.08), X(xx + len * 0.6), Z(gz - 0.08), X(xx + len - 0.2), Z(gz)); x.stroke(); }
        xx += len; }
      x.fillStyle = P2.rgba(P2.shade(PAL.floorD, -0.3), 0.3); x.fillRect(0, Z(z) - 0.03 * b.q, c.width, 0.06 * b.q);
    }
    // the lobby rug
    const rx0 = Lx.lobby[0].x - 2.4, rx1 = Lx.lobby[Lx.n - 1].x + 2.4, rz0 = Lx.lobbyZ0 - 1.3, rz1 = Lx.lobbyZ1 + 1.75;
    const tornRect = (x0, z0, x1, z1, amp) => { x.beginPath(); const P = []; for (let t = 0; t <= 1; t += 0.02) P.push([x0 + (x1 - x0) * t, z0 + (r() - 0.5) * amp]); for (let t = 0; t <= 1; t += 0.04) P.push([x1 + (r() - 0.5) * amp, z0 + (z1 - z0) * t]); for (let t = 1; t >= 0; t -= 0.02) P.push([x0 + (x1 - x0) * t, z1 + (r() - 0.5) * amp]); for (let t = 1; t >= 0; t -= 0.04) P.push([x0 + (r() - 0.5) * amp, z0 + (z1 - z0) * t]); P.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Z(pz)) : x.moveTo(X(px), Z(pz)))); x.closePath(); };
    x.fillStyle = P2.rgba('#4a4644', 0.18); tornRect(rx0 + 0.12, rz0 + 0.12, rx1 + 0.18, rz1 + 0.2, 0.08); x.fill();
    x.fillStyle = PAL.teal; tornRect(rx0, rz0, rx1, rz1, 0.08); x.fill();
    x.fillStyle = PAL.orange; tornRect(rx0 + 0.42, rz0 + 0.4, rx1 - 0.42, rz1 - 0.4, 0.04); x.fill();
    x.fillStyle = PAL.cream; tornRect(rx0 + 0.62, rz0 + 0.55, rx1 - 0.62, rz1 - 0.55, 0.04); x.fill();
    x.fillStyle = PAL.tealD; tornRect(rx0 + 0.78, rz0 + 0.7, rx1 - 0.78, rz1 - 0.7, 0.04); x.fill();
    x.fillStyle = P2.rgba(PAL.cream, 0.55);
    for (let xx = rx0 + 1.5; xx < rx1 - 1.2; xx += 1.3) { const zc = (rz0 + rz1) / 2; x.beginPath(); x.moveTo(X(xx), Z(zc - 0.42)); x.lineTo(X(xx + 0.32), Z(zc)); x.lineTo(X(xx), Z(zc + 0.42)); x.lineTo(X(xx - 0.32), Z(zc)); x.closePath(); x.fill(); }
    x.fillStyle = P2.rgba(PAL.orangeL, 0.7);
    for (let xx = rx0 + 2.15; xx < rx1 - 1.8; xx += 2.6) for (const zc of [rz0 + 1.05, rz1 - 1.05]) { x.beginPath(); x.arc(X(xx), Z(zc), 0.12 * b.q, 0, 7); x.fill(); }
    x.strokeStyle = P2.rgba(PAL.cream, 0.8); x.lineWidth = 0.06 * b.q;
    for (let zz2 = rz0 + 0.1; zz2 < rz1; zz2 += 0.22) for (const ex of [rx0, rx1]) { x.beginPath(); x.moveTo(X(ex), Z(zz2)); x.lineTo(X(ex + (ex === rx0 ? -0.28 : 0.28)), Z(zz2 + 0.03)); x.stroke(); }
    x.restore();
    // the torn floor edge: a pale fibrous fringe
    x.strokeStyle = P2.rgba('#fbf1dc', 0.85); x.lineWidth = 0.09 * b.q; x.beginPath(); edge.forEach(([ex, ez], i) => (i ? x.lineTo(X(ex), Z(ez)) : x.moveTo(X(ex), Z(ez)))); x.stroke();
    x.strokeStyle = P2.rgba('#8f877f', 0.35); x.lineWidth = 0.04 * b.q; x.beginPath(); edge.forEach(([ex, ez], i) => (i ? x.lineTo(X(ex), Z(ez + 0.08)) : x.moveTo(X(ex), Z(ez + 0.08)))); x.stroke();
    x.globalCompositeOperation = 'multiply'; x.fillStyle = x.createPattern(E.sheet, 'repeat'); x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over';
    const out = { c, b }; grounds.set(key, out); return out;
  }

  // ---- building a page ---------------------------------------------------------------------------------------------
  const TIM = { print: 0, top: [] };
  function build(spec) {
    const T0 = performance.now(); TIM.print = 0; TIM.top = [];
    ready = false;
    const m = measure(); L = layout(spec.n, m.kind); F = frameFor(m, L, !!spec.finale); E.F = F;
    if (canvas.width !== F.W || canvas.height !== F.H) { canvas.width = F.W; canvas.height = F.H; }
    const mood = { ...MOODS[spec.mood] || MOODS.morning }; mood.groundFill = PAL.floorL;
    if (spec.finale && mood.night) Object.assign(mood, mood.night.finale);
    E.mood = mood; E.pieces = []; E.decks = []; E.hooks = { floor: [], air: [], post: [], groundPaint: [] }; E.groundLayer = null;
    const q = F.Q, P = E.piece, Lx = L;
    const pg = { spec, n: spec.n, roles: spec.roles.slice(), moodName: spec.mood, mood, figs: {}, desks: [], lamps: [], pennants: [], life: {}, wallPieces: [] };
    page = pg;
    const lay = (r, dx = 0, dz = 0, extra = {}) => ({ raw: r, dx, dz, ...extra });

    // the back wall: panels, the window and the door, with what hangs on them
    const panels = [];
    panels.push({ x0: Lx.winPanel[0], x1: Lx.winPanel[1], kind: 'window' });
    const mid0 = Lx.winPanel[1], mid1 = Lx.doorPanel[0], k = Math.max(1, Math.round((mid1 - mid0) / 4.3));
    for (let i = 0; i < k; i++) panels.push({ x0: mid0 + (mid1 - mid0) * i / k, x1: mid0 + (mid1 - mid0) * (i + 1) / k, kind: 'plain', idx: i });
    panels.push({ x0: Lx.doorPanel[0], x1: Lx.doorPanel[1], kind: 'door' });
    const decor = ['pinboard', 'shelf', 'picture', 'whiteboard', 'shelf2'];
    panels.forEach((pn, i) => {
      const w = pn.x1 - pn.x0 + 0.06, cx = (pn.x0 + pn.x1) / 2, key = `wall|${Lx.kind}|${pn.kind}|${w.toFixed(2)}|${Lx.wallH}|${i % 3}`;
      const win = pn.kind === 'window' ? { x0: Lx.win.x0 - cx, x1: Lx.win.x1 - cx, y0: Lx.win.y0, y1: Lx.win.y1 } : null;
      const door = pn.kind === 'door' ? { x0: Lx.door.x0 - cx, x1: Lx.door.x1 - cx, y1: Lx.door.y1 } : null;
      const layers = [lay(raw(key, () => A.wallPanel({ w, h: Lx.wallH, kind: pn.kind, win, door, seed: i + 1 }), Math.round(q * 0.9)))];
      if (pn.kind === 'window') {
        const ww = Lx.win.x1 - Lx.win.x0;
        layers.push(lay(raw(`curtL|${ww}|${Lx.kind}`, () => A.curtain(win.x0 - 0.3, win.y0 - 0.55, win.y1 - win.y0 + 0.95, 1), q), 0, 0.06, { drop: true }));
        layers.push(lay(raw(`curtR|${ww}|${Lx.kind}`, () => A.curtain(win.x1 + 0.3, win.y0 - 0.55, win.y1 - win.y0 + 0.95, -1), q), 0, 0.07, { drop: true }));
      }
      if (pn.kind === 'door') layers.push(lay(raw(`clock|${Lx.kind}`, () => A.clock(door.x0 + (door.x1 - door.x0) / 2, Lx.clockY, Lx.clockR), q), 0, 0.05, { drop: true }));
      if (pn.kind === 'plain') {
        const d = decor[pn.idx % decor.length], r = rngFor('decor' + pn.idx), dw = Math.min(w - 0.9, 2.8);
        let sp = null;
        if (d === 'pinboard') sp = raw(`pin|${dw.toFixed(1)}|${Lx.kind}`, () => A.pinboard(0, 3.0, Math.min(dw, 2.3), 1.75, r), q);
        else if (d === 'picture') sp = raw(`pic|${Lx.kind}`, () => A.picture(0, 3.05, 1.7, 1.45), q);
        else if (d === 'whiteboard') sp = raw(`wb|${dw.toFixed(1)}|${Lx.kind}`, () => A.whiteboard(0, 2.9, dw, 1.9, r), q);
        else sp = raw(`shelf|${dw.toFixed(1)}|${pn.idx}|${Lx.kind}`, () => A.wallShelf(0, 3.45, dw, r), q);
        layers.push(lay(sp, 0, 0.05, { drop: true }));
      }
      const wp = P({ x: cx, z: Lx.zWall + (i % 2) * 0.03, layers, size: 0.7, noBack: false });
      pg.wallPieces.push(wp);
      if (pn.kind === 'window') {
        const ow = Lx.win.x1 - Lx.win.x0 + 0.3, oh = Lx.win.y1 - Lx.win.y0 + 0.3;
        const ospec = A.outsideCard({ w: ow, h: oh, y0: Lx.win.y0 - 0.15, mood });
        const or = raw(`outside|${spec.mood}|${ow.toFixed(2)}|${oh.toFixed(2)}`, () => ospec, q);
        const op = P({ x: (Lx.win.x0 + Lx.win.x1) / 2, z: Lx.zWall - 0.22, layers: [lay(or)], cast: false, follow: wp, noBack: true });
        const lit = or.spec.lit;
        if (mood.lamps && !mood.night) op.after = (g, s) => glowDots(g, s, lit, 0.32, 0.38);
        pg.outside = { piece: op, lit };
        pg.winPiece = wp;
      }
      if (pn.kind === 'door') {
        const cw = Lx.door.x1 - Lx.door.x0, cr = raw(`corr|${cw.toFixed(2)}`, () => A.corridorCard({ w: cw, h: 1.7, y0: Lx.door.y1 - 1.9 }), q);
        P({ x: (Lx.door.x0 + Lx.door.x1) / 2, z: Lx.zWall - 0.22, layers: [lay(cr)], cast: false, follow: wp, noBack: true });
        if (mood.lamps && !mood.night) wp.after = (g, s) => glowDots(g, s, [[door.x0 + (door.x1 - door.x0) / 2, Lx.door.y1 - 1.1]], 1.1, 0.4);
        pg.doorPane = { piece: wp, u: door.x0 + (door.x1 - door.x0) / 2, v: Lx.door.y1 - 1.1 };
      }
    });

    // dressing by the window, along the wall, by the door, on the right and in the foreground
    const dress = (key, fn, x, z, o = {}) => P({ x, z, layers: [lay(raw(key, fn, o.q || q, o.print || {}))], ...o });
    dress('plant', () => A.tallPlant(rngFor('plant'), 4.0), Lx.xL + 0.35, Lx.zWall + 1.1, { sway: 0.55, size: 0.45 });
    dress('cabinet', () => A.filingCabinet(rngFor('cab')), Lx.deskX[0] - Lx.pitch / 2 - (Lx.kind === 'portrait' ? 1.2 : 1.55), -0.9, { size: 0.35 });
    dress('boxes', () => A.boxes(rngFor('box')), Lx.deskX[0] - Lx.pitch / 2 - (Lx.kind === 'portrait' ? 2.1 : 2.6), 0.6, { size: 0.35 });
    if (Lx.n >= 4) dress('cred1', () => A.credenza(3.0, rngFor('cred1')), (Lx.deskX[1] + Lx.deskX[2]) / 2 - 0.4, Lx.zWall + 0.85, { size: 0.35 });
    dress('cred2', () => A.credenza(2.6, rngFor('cred2')), Lx.deskX[0] + 0.6, Lx.zWall + 0.8, { size: 0.35 });
    const cof = dress('coffee', () => A.coffeeStation(rngFor('cof')), Lx.door.x0 - 1.55, Lx.zWall + 0.9, { size: 0.4 });
    dress('coat', () => A.coatStand(rngFor('coat')), Lx.xR + 0.25, Lx.zWall + 1.5, { slotted: true, size: 0.5 });
    dress('printer', () => A.printerStand(rngFor('prn')), Lx.deskX[Lx.n - 1] + Lx.pitch / 2 + (Lx.kind === 'portrait' ? 1.0 : 1.5), -0.7, { size: 0.35 });
    dress('basket', () => A.wastebasket(), Lx.deskX[Lx.n - 1] + Lx.pitch / 2 + 0.2, 0.6, { size: 0.2 });
    dress('snake', () => A.snakePlant(rngFor('snake')), Lx.lobby[0].x - 2.9, Lx.lobbyZ0 - 0.3, { sway: 0.3, size: 0.3 });
    dress('snake2', () => A.snakePlant(rngFor('snake2')), Lx.xR + 1.6, Lx.lobbyZ0 + 0.4, { sway: 0.3, size: 0.3 });
    const lowQ = Math.max(12, Math.round(q * 0.4));
    const zEdge = E.zAt(1.0) + 0.6;
    dress('bigleaves', () => A.bigLeaves(rngFor('big')), Lx.lobby[0].x - 6.0, zEdge, { q: lowQ, print: { effects: 0, tooth: 0.2 }, size: 0.9 });
    dress('bigleaves2', () => A.bigLeaves(rngFor('big2')), Lx.lobby[Lx.n - 1].x + 9.0, zEdge + 0.4, { q: lowQ, print: { effects: 0, tooth: 0.2 }, size: 0.9 });
    dress('bigboxes', () => A.boxes(rngFor('bigbox'), 2.2), Lx.lobby[Lx.n - 1].x + 5.6, zEdge - 0.2, { q: lowQ, print: { effects: 0, tooth: 0.2 }, size: 0.9 });
    pg.steam = (cof.layers[0].raw.spec.steam || []).map(([u, v]) => ({ x: cof.x + u, y: v, z: cof.z + 0.05 }));

    // desks: a front card, the top deck, and what stands on it
    const tagSz = F.tag;
    Lx.deskX.forEach((dx, i) => {
      const r = rngFor('desk' + i);
      const front = P({ x: dx, z: Lx.zDF, layers: [lay(raw(`dfront|${Lx.deskW}|${i % 3}`, () => A.deskFront(Lx.deskW, Lx.deskH, r), q))], size: 0.35, sharp: true });
      const topRaw = raw(`dtop|${Lx.deskW}|${i % 3}`, () => A.deskTop(Lx.deskW, Lx.deskD, rngFor('dtop' + i)), q);
      const topImg = gradeFlat(topRaw.canvas);
      const deck = { z: Lx.zDB, draw: (g) => { const ph = (1 - front.spring.p) * Math.PI / 2; if (front.spring.p < 0.02) return; P2.drawDeck2D(g, E.proj, { print: topImg.c, x0: dx - Lx.deskW / 2, x1: dx + Lx.deskW / 2, z0: Lx.zDB, z1: Lx.zDF, heightAt: Lx.deskH, rise: Math.cos(ph), shift: Math.sin(ph), light: [E.unitL()[0], E.unitL()[1]], edge: 0, strips: 24, shadeColor: mood.dark }); },
        shadow: (g) => deskShadow(g, front, dx) };
      topImg.deck = deck; E.decks.push(deck);
      const host = { host: front, hostH: Lx.deskH, size: 0.2, sharp: true };
      const lampRaw = raw('lamp', () => A.deskLamp(1), q);
      const lamp = P({ x: dx - Lx.deskW / 2 + 0.5, z: Lx.zDB + 0.45, layers: [lay(lampRaw)], ...host });
      const L0 = { level: 0, t0: Infinity, glow: lampRaw.spec.glow, piece: lamp };
      lamp.after = (g, s) => lampGlow(g, s, L0);
      pg.lamps.push(L0);
      P({ x: dx + Lx.deskW / 2 - 0.62, z: Lx.zDB + 0.3, layers: [lay(raw('monitor', () => A.monitor(), q))], ...host });
      P({ x: dx - 0.55, z: Lx.zDF - 0.32, layers: [lay(raw(`tent|${LETTERS[i]}|${tagSz.toFixed(2)}`, () => A.tentTag(LETTERS[i], tagSz), q))], ...host, sharp: true });
      if (i % 2 === 0) P({ x: dx + 0.55, z: Lx.zDF - 0.4, layers: [lay(raw('pens', () => A.penCup(), q))], ...host });
      else { const mg = P({ x: dx + 0.5, z: Lx.zDF - 0.38, layers: [lay(raw('mug', () => A.mug(i % 4 === 1 ? PAL.teal : PAL.orange), q))], ...host }); if (i === 1) pg.deskMug = mg; }
      const pen = P({ x: dx + Lx.deskW / 2 - 0.35, z: Lx.zDF - 0.3, layers: [lay(raw('pennant', () => A.pennant(), q))], ...host, hideFlat: true, hold: true });
      pg.pennants.push(pen);
      P({ x: dx, z: Lx.zChair, layers: [lay(raw('chair', () => A.chair(r), q))], size: 0.3, sharp: true });
      pg.desks.push({ x: dx, front, lamp });
    });

    // the colleagues and their tags
    pg.roles.forEach((id, i) => {
      const parts = dollParts(id), layers = parts.map((pt) => ({ ...lay(raw(`doll|${id}|${pt.name}`, () => pt.spec, q, { rimW: 0.05 })), dz: pt.dz, name: pt.name }));
      const pinL = { ...lay(raw('pushpin', () => pushPin(), q)), dz: 0.05, hidden: true, noShadow: true, name: 'pin' };
      layers.push(pinL);
      const doll = P({ layers, sharp: true, size: 0.25 });
      const tagRaw = raw(`tag|${id}|${tagSz.toFixed(2)}`, () => A.roleTag(ROLE_NAMES[id] || id, tagSz), q);
      const tagPin = { ...lay(raw(`tagpin|${tagSz.toFixed(2)}|${tagRaw.spec.w.toFixed(2)}`, () => A.tagPin(tagRaw.spec.w, tagSz), q)), dz: 0.02, hidden: true, noShadow: true };
      const tag = P({ layers: [lay(tagRaw), tagPin], sharp: true, size: 0.15 });
      const fig = { id, slot: i, place: -1, doll, tag, pinL, tagPin, mover: null };
      pg.figs[id] = fig;
      const where = spec.places && spec.places[id] != null ? spec.places[id] : -1;
      fig.place = where; const pos = placePos(fig, where);
      doll.x = pos.x; doll.z = pos.z; tag.x = pos.tx; tag.z = pos.tz;
      doll.liftS = new Spring({ value: 0, hz: 3.2, zeta: 0.62 });
    });

    // finale: a garland of paper stars along the wall
    if (spec.finale) {
      const stars = Math.max(0, Math.min(16, spec.finale.stars | 0)), clean = Math.max(0, Math.min(stars, spec.finale.clean | 0));
      const sx0 = Lx.winPanel[1] + 0.6, sx1 = Lx.doorPanel[0] - 0.6;
      const starSpec = (c) => A.cutPiece('star', 1.0, 1.0, [[c, (g) => { g.beginPath(); for (let k2 = 0; k2 < 10; k2++) { const a = Math.PI / 2 + k2 * Math.PI / 5, rr = k2 % 2 ? 0.18 : 0.42; (k2 ? g.lineTo : g.moveTo).call(g, Math.cos(a) * rr, 0.45 + Math.sin(a) * rr); } g.closePath(); g.fill(); }, { lip: 1, rim: 0.6, shadow: 1 }]]);
      for (let s = 0; s < stars; s++) {
        const t = stars === 1 ? 0.5 : s / (stars - 1), x = sx0 + (sx1 - sx0) * t, y = Lx.wallH - 1.9 - Math.sin(t * Math.PI) * 0.25;
        const pn = pg.wallPieces.find((wp) => Math.abs(wp.x - x) < 3) || pg.wallPieces[1];
        const sr = raw(`star|${s < clean ? 'o' : 'c'}`, () => starSpec(s < clean ? PAL.orange : PAL.cream), q);
        pn.layers.push({ raw: shiftRaw(sr, x - pn.x, y), dx: 0, dz: 0.09, drop: true });
      }
    }

    // window light on the floor by day
    if (mood.beam && effects) E.hooks.groundPaint.push((x) => {
      const w = Lx.win, z0 = Lx.zWall + 0.15, quad = [[w.x0 + 0.1, z0], [w.x1 + 0.2, z0], [w.x1 + 2.8, z0 + 4.4], [w.x0 + 1.4, z0 + 4.4]].map(([qx, qz]) => E.proj(qx, 0, qz));
      const gr = x.createLinearGradient(0, quad[0][1], 0, quad[2][1]); gr.addColorStop(0, P2.rgba(mood.beam[0], mood.beam[1])); gr.addColorStop(1, P2.rgba(mood.beam[0], 0));
      x.save(); x.globalCompositeOperation = 'screen'; x.fillStyle = gr; x.beginPath(); quad.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); x.fill(); x.restore();
    });
    let tt = performance.now(); const gd = groundFor(Lx); E.setGround(gd.c, gd.b); TIM.groundSheet = performance.now() - tt;
    tt = performance.now(); for (const p of E.pieces) E.bake(p); TIM.bake = performance.now() - tt;
    tt = performance.now(); E.buildGroundLayer(); TIM.groundLayer = performance.now() - tt;
    E.hooks.floor.push(drawFocus, drawSelected);
    E.hooks.air.push(drawLife);
    if (mood.night) E.hooks.post.push(drawNight);
    E.hooks.post.push(drawFade);
    pg.buildMs = Math.round(performance.now() - T0);
    ready = true;
    return pg;
  }
  function gpuCopy(src) { const c = mk(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; }
  // a star printed at the origin, moved onto a wall panel: the same canvas with its box shifted
  function shiftRaw(r, dx, dy) { const b = r.box; return { ...r, box: { ...b, x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy } }; }
  function gradeFlat(src) {
    const c = mk(src.width, src.height), x = c.getContext('2d');
    if (filterOK()) x.filter = E.mood.filter; x.drawImage(src, 0, 0); x.filter = 'none';
    E.mood.tintA && (x.globalCompositeOperation = 'multiply', x.globalAlpha = E.mood.tintA, x.fillStyle = E.mood.tint, x.fillRect(0, 0, c.width, c.height));
    return { c };
  }
  // the desk top's soft shadow on the floor, rendered once for the risen desk (a per-frame ctx.filter blur cost
  // ~10 fps, measured); drawn each frame at the front card's rise
  function deskShadow(g, front, dx) {
    const p = front.spring.p; if (p < 0.05) return;
    if (!front.deckShadow || front.deckShadow.F !== F || front.deckShadow.mood !== E.mood) {
      const Lu = E.unitL(), sx = -Lu[0] / Lu[1], sz = -Lu[2] / Lu[1], h = L.deskH;
      const c = [[dx - L.deskW / 2, L.zDB], [dx + L.deskW / 2, L.zDB], [dx + L.deskW / 2, L.zDF], [dx - L.deskW / 2, L.zDF]].map(([x, z]) => E.proj(x + h * sx, 0, z + h * sz));
      const xs = c.map((v) => v[0]), ys = c.map((v) => v[1]), pad = Math.ceil(0.6 * F.S), x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
      const cv = mk(Math.max(...xs) - x0 + pad, Math.max(...ys) - y0 + pad), x = cv.getContext('2d');
      x.fillStyle = E.mood.shadow; x.beginPath(); c.forEach(([px, py], i) => (i ? x.lineTo(px - x0, py - y0) : x.moveTo(px - x0, py - y0))); x.closePath(); x.fill();
      front.deckShadow = { F, mood: E.mood, c: softBlur(cv, 0.25 * F.S), x0, y0 };
    }
    const d = front.deckShadow;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.5 * Math.min(1, p) * E.mood.shadowA; g.drawImage(d.c, d.x0, d.y0);
  }
  function placePos(fig, place) {
    // six tags cannot sit side by side on a phone: every other desk's tag drops a step nearer
    const stagger = L.kind === 'portrait' && L.n >= 6 && place % 2 ? 0.95 : 0;
    if (place >= 0 && place < L.n) return { x: L.deskX[place] + 0.1, z: L.zFig, tx: L.deskX[place] + 0.1, tz: L.zDF + 0.55 + stagger };
    const s = L.lobby[fig.slot] || L.lobby[0];
    return { x: s.x, z: s.z, tx: s.x, tz: s.z + L.tagDZ };
  }

  // ---- glows (lamps, lit panes) -----------------------------------------------------------------------------------
  function radial(g, x, y, r, color, a) {
    if (a <= 0.003) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, P2.rgba(color, a)); gr.addColorStop(0.4, P2.rgba(color, a * 0.45)); gr.addColorStop(1, P2.rgba(color, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function glowDots(g, s, pts, rad, a) {
    if (s.k <= 0.05) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter';
    for (const [u, v] of pts) { const [x, y] = E.proj(s.p.x + u, v * s.k / cosP, s.z); radial(g, x, y, rad * F.S, PAL.lamp, a * Math.min(1, s.sp)); }
    g.globalCompositeOperation = 'source-over';
  }
  function lampGlow(g, s, Lm) {
    if (Lm.level <= 0.01 || s.k <= 0.05 || page.mood.night) return;
    const [u, v] = Lm.glow, [x, y] = E.proj(s.p.x + u, s.y + v * s.k / cosP, s.z);
    const night = page.mood.lamps ? 1 : 0.55;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter';
    radial(g, x, y, 1.7 * F.S, PAL.lamp, 0.5 * Lm.level * night);
    radial(g, x + 0.45 * F.S, y + 0.7 * F.S, 1.5 * F.S, PAL.lamp, 0.26 * Lm.level * night);
    g.globalCompositeOperation = 'source-over';
  }

  // ---- night: the room is dark navy except where light falls -------------------------------------------------------
  // A darkness sheet (the mood's navy, multiplied) with soft holes cut where each lamp, pane and the door glass light
  // the room, so the cards in a pool keep their own printed color; then warm light laid over the pools. This is the
  // room's light, not a veil: away from the lamps the page is a rich navy, inside them it is daylight paper.
  let darkCache = null;
  function lightSources() {
    const out = [], N = page.mood.night;
    for (const Lm of page.lamps) {
      if (Lm.level <= 0.01 || !Lm.piece) continue;
      const s = E.state(Lm.piece); if (s.k <= 0.05) continue;
      const [u, v] = Lm.glow, [x, y, k] = E.proj(Lm.piece.x + u, s.y + v * s.k / cosP, s.z);
      const [fx, fy] = E.proj(Lm.piece.x + u + 0.9, 0.4, s.z + 0.9);
      out.push({ kind: 'lamp', x, y, k, fx, fy, a: Math.min(1, Lm.level), r: N.pool });
    }
    if (!page.spec.finale) {   // a soft overhead light on the lobby, dimmer than the lamps, so the waiting dolls read
      const cz = L.lobbyZ0 + 0.3, [x, y, k] = E.proj((L.lobby[0].x + L.lobby[L.n - 1].x) / 2, 1.6, cz), [x1] = E.proj(L.lobby[L.n - 1].x + 1.6, 1.6, cz);
      const op = Math.min(1, ...Object.values(page.figs).map((f) => f.doll.spring.p), 1);
      out.push({ kind: 'lobby', x, y, k, rx: x1 - x, a: 0.55 * Math.max(0, op) });
    }
    if (page.doorPane) { const s = E.state(page.doorPane.piece); if (s.k > 0.05) { const [x, y, k] = E.proj(page.doorPane.piece.x + page.doorPane.u, page.doorPane.v * s.k / cosP, s.z); out.push({ kind: 'pane', x, y, k, a: Math.min(1, s.sp), r: 1.5 }); } }
    if (page.outside) { const s = E.state(page.outside.piece); if (s.k > 0.05) { const w = L.win, [x, y, k] = E.proj((w.x0 + w.x1) / 2, ((w.y0 + w.y1) / 2) * s.k / cosP, s.z); out.push({ kind: 'win', x, y, k, a: Math.min(1, s.sp), r: 1.9 }); } }
    return out;
  }
  function drawNight(g) {
    const N = page.mood.night, src = lightSources(), key = F.W + 'x' + F.H + '|' + src.map((l) => l.kind + Math.round(l.a * 20) + Math.round(l.x) + Math.round(l.y)).join(',');
    if (!darkCache || darkCache.key !== key) {
      const c = mk(F.W, F.H), x = c.getContext('2d');
      x.fillStyle = P2.rgba(N.dark, N.alpha); x.fillRect(0, 0, F.W, F.H);
      x.globalCompositeOperation = 'destination-out';
      for (const l of src) {
        const R = l.r * F.S * l.k;
        const hole = (cx, cy, rx, ry, a) => { x.save(); x.translate(cx, cy); x.scale(1, ry / rx); const gr = x.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.55, `rgba(0,0,0,${a * 0.7})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore(); };
        if (l.kind === 'lamp') { hole(l.x + 0.4 * R, l.y + 0.35 * R, R * 1.15, R * 0.8, 0.92 * l.a); hole(l.fx, l.fy, R * 0.9, R * 0.45, 0.6 * l.a); }
        else if (l.kind === 'lobby') hole(l.x, l.y, l.rx * 1.15, 3.0 * F.S * l.k, l.a);
        else hole(l.x, l.y + 0.3 * R, R, R * 0.9, 0.55 * l.a);
      }
      darkCache = { key, c };
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1; g.drawImage(darkCache.c, 0, 0);
    // warm light over the pools, then the bulbs and panes themselves
    g.globalCompositeOperation = 'screen';
    for (const l of src) { const R = l.r * F.S * l.k; if (l.kind === 'lamp') { radial(g, l.x + 0.4 * R, l.y + 0.4 * R, R * 1.1, N.warm, 0.34 * l.a); radial(g, l.fx, l.fy, R * 0.8, N.warm, 0.18 * l.a); } }
    if (N.wash) {   // the finale: one low warm glow over the whole desk row, so the last frame is the coziest
      const [x0, y0, k0] = E.proj(L.deskX[0] - L.pitch / 2, 1.5, L.zDB), [x1] = E.proj(L.deskX[L.n - 1] + L.pitch / 2, 1.5, L.zDB);
      g.save(); g.translate((x0 + x1) / 2, y0); g.scale(1, 0.42); radial(g, 0, 0, (x1 - x0) * 0.62, N.warm, N.wash); g.restore();
    }
    g.globalCompositeOperation = 'lighter';
    for (const l of src) {
      if (l.kind === 'lamp') radial(g, l.x, l.y, 0.75 * F.S * l.k, PAL.lamp, 0.55 * l.a);
      else if (l.kind === 'pane') radial(g, l.x, l.y, 0.9 * F.S * l.k, PAL.lamp, 0.5 * l.a);
    }
    if (page.outside) { const s = E.state(page.outside.piece); if (s.k > 0.05) for (const [u, v] of page.outside.lit) { const [x, y] = E.proj(page.outside.piece.x + u, v * s.k / cosP, s.z); radial(g, x, y, 0.35 * F.S, PAL.lamp, 0.42 * Math.min(1, s.sp)); } }
    g.globalCompositeOperation = 'source-over';
  }

  // ---- focus, life, fades ------------------------------------------------------------------------------------------
  let focusT = null, ringRaw = null;
  function ring() {
    if (ringRaw && ringRaw.q === F.Q) return ringRaw.img;
    const outer = A.circlePts(0, 1, 1, 64), inner = A.circlePts(0, 1, 0.84, 64).reverse();
    const rr = P2.printCard(outer, { pxPerUnit: 60, sheet: null, seed: 5, holes: [inner], paint: (P) => { P.fill(PAL.orange); P.rim({ width: 0.03 }); } });
    ringRaw = { q: F.Q, img: gpuCopy(rr.canvas) };
    return ringRaw.img;
  }
  function drawFocus(g) {
    if (!focusT || !page) return;
    let cx, cz, rx, rz;
    if (focusT.kind === 'figure' && page.figs[focusT.id]) { const f = page.figs[focusT.id]; if (f.place >= 0) { cx = f.tag.x; cz = f.tag.z + 0.15; rx = 1.9; rz = 0.75; } else { cx = f.doll.x; cz = f.doll.z + 0.35; rx = 1.25; rz = 0.85; } }
    else if (focusT.kind === 'desk' && focusT.desk >= 0 && focusT.desk < L.n) { cx = L.deskX[focusT.desk]; cz = L.zDF + 0.35; rx = L.pitch * 0.46; rz = 0.95; }
    else if (focusT.kind === 'lobby') { cx = (L.lobby[0].x + L.lobby[L.n - 1].x) / 2; cz = (L.lobbyZ0 + L.lobbyZ1) / 2 + 0.3; rx = (L.lobby[L.n - 1].x - L.lobby[0].x) / 2 + 2.6; rz = (L.lobbyZ1 - L.lobbyZ0) / 2 + 1.6; }
    else return;
    const img = ring(), [bx, by, k] = E.proj(cx, 0, cz), sx = rx * F.S * k / 60, sy = rz * F.S * k * sinP / 60;
    g.globalAlpha = 0.3; g.setTransform(sx, 0, 0, sy, bx - 60 * sx + 0.08 * F.S, by - 60 * sy + 0.06 * F.S); g.drawImage(img, 0, 0, 120, 120);
    g.globalAlpha = 1; g.setTransform(sx, 0, 0, sy, bx - 60 * sx, by - 60 * sy); g.drawImage(img, 0, 0, 120, 120);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // the selected figure: a hand-inked dashed ring with a small cross printed on the page under it (paper-ui.md:
  // 9 dashes, each 50-66 % of its ninth, radius 0.96-1.04 r, three wobbly sub-segments, width ~0.085 r)
  function drawSelected(g) {
    if (!page || !page.selected || !page.figs[page.selected]) return;
    const f = page.figs[page.selected], seated = f.place >= 0;
    const cx = seated ? f.tag.x : f.doll.x, cz = seated ? f.tag.z + 0.2 : f.doll.z + 0.2, r = seated ? 1.55 : 1.15;
    const [bx, by, k] = E.proj(cx, 0, cz), sx = F.S * k, sy = F.S * k * sinP, rr = P2.rng(hash(f.id));
    const u = Math.min(1, (f.doll.lift || 0) / 1.05);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.85 * u; g.strokeStyle = PAL.inkD; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a0 = (i / 9) * Math.PI * 2 + (rr() - 0.5) * 0.12, span = (Math.PI * 2 / 9) * (0.5 + rr() * 0.16), rad = r * (0.96 + rr() * 0.08);
      g.lineWidth = 0.085 * r * (0.75 + rr() * 0.5) * F.S * k * 0.8;
      g.beginPath();
      for (let j = 0; j <= 3; j++) { const a = a0 + span * j / 3, w = rad * (1 + (rr() - 0.5) * 0.03); const px = bx + Math.cos(a) * w * sx, py = by + Math.sin(a) * w * sy; j ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
    }
    g.lineWidth = 0.06 * F.S * k; const c = 0.16 * r; g.beginPath(); g.moveTo(bx - c * sx, by); g.lineTo(bx + c * sx, by); g.moveTo(bx, by - c * sy); g.lineTo(bx, by + c * sy); g.stroke();
    g.globalAlpha = 1;
  }
  let planeImg = null, puffImg = null;
  function lifeSprites() {
    if (!planeImg || planeImg.q !== F.Q || planeImg.mood !== page.mood) {
      const ps = A.cutPiece('plane', 1.6, 0.7, [[PAL.cream, (g) => { g.beginPath(); A.pP(g, [[-0.7, 0.35], [0.7, 0.18], [-0.55, 0.05]]); g.fill(); }, { lip: 1, rim: 0.4 }], [PAL.creamD, (g) => { g.beginPath(); A.pP(g, [[-0.7, 0.35], [0.7, 0.18], [-0.35, 0.22]]); g.fill(); }, { lip: 0.6, shade: 0.5 }]], { finish: false });
      const pr = A.printSpec({ ...ps, noFoot: true, noSkip: true }, F.Q, E.sheet, 7);
      planeImg = { q: F.Q, mood: page.mood, c: tintInPlace(gpuCopy(pr.canvas), page.mood.tint, page.mood.tintA), box: pr.box, ppu: pr.pxPerUnit };
      const pu = A.cutPiece('puff', 1.0, 1.0, [[PAL.cream, (g) => { g.beginPath(); A.pE(g, 0, 0.5, 0.45, 0.45); g.fill(); }, { lip: 1 }], [PAL.creamD, (g) => { g.lineWidth = 0.07; g.beginPath(); for (let a = 0; a < 9; a += 0.2) { const rr = 0.05 + a * 0.035; g.lineTo(Math.cos(a) * rr, 0.5 + Math.sin(a) * rr); } g.stroke(); }, { print: true }]], { finish: false });
      const pp = A.printSpec({ ...pu, noFoot: true, noSkip: true }, Math.round(F.Q * 0.6), E.sheet, 8);
      puffImg = { c: tintInPlace(gpuCopy(pp.canvas), page.mood.tint, page.mood.tintA), box: pp.box, ppu: pp.pxPerUnit };
    }
  }
  function sprite(g, im, x, y, z, scale, rot = 0, flipX = 1, flapY = 1, alpha = 1) {
    const [bx, by, k] = E.proj(x, y, z), s = F.S * k * scale / im.ppu;
    g.setTransform(1, 0, 0, 1, bx, by); g.rotate(rot); g.scale(s * flipX, s * flapY);
    g.globalAlpha = alpha; g.drawImage(im.c, -im.c.width / 2, -im.c.height / 2);
  }
  function drawLife(g) {
    if (!page || E.still || page.closing) return;
    lifeSprites();
    const t = E.t, st = Math.min(1, ...page.wallPieces.map((w) => w.spring.p));
    if (st < 0.9) return;
    // a paper plane now and then, gliding across above the desks, with its soft shadow on the floor
    const period = 19, dur = 8, u = ((t - 3) % period) / dur, cyc = Math.floor((t - 3) / period);
    if (t > 3 && u >= 0 && u <= 1) {
      const dir = cyc % 2 ? -1 : 1, z = -1.0 + Math.sin(cyc * 2.1) * 1.2;
      const xa = (0 - F.CX) / F.S - 3, xb = (F.W - F.CX) / F.S + 3;
      const x = dir > 0 ? xa + (xb - xa) * u : xb - (xb - xa) * u, y = 4.9 + Math.sin(u * Math.PI * 2) * 0.35 - u * 0.6;
      const slope = Math.cos(u * Math.PI * 2) * 0.15 * dir - 0.04 * dir;
      const [sx, sy, sk] = E.proj(x, 0, z);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.14; g.fillStyle = page.mood.shadow; g.beginPath(); g.ellipse(sx - y * 0.6 * F.S * sk * E.unitL()[0] / E.unitL()[1], sy, 0.6 * F.S * sk, 0.16 * F.S * sk, 0, 0, 7); g.fill();
      sprite(g, planeImg, x, y, z, 1.0, -slope, dir, 0.85 + 0.15 * Math.cos(t * 5.0), 1);
    }
    // coffee steam: curls grow from the cup, rise and shrink away
    const srcs = page.steam.slice();
    if (page.deskMug && page.deskMug.spring.p > 0.9) { const s = E.state(page.deskMug); srcs.push({ x: page.deskMug.x, y: s.y + 0.5, z: s.z }); }
    for (const sv of srcs) for (let i = 0; i < 3; i++) {
      const uu = ((t + i * 1.1 + sv.x * 0.37) % 3.3) / 3.3, sz = Math.pow(Math.sin(Math.PI * uu), 0.8) * 0.24;
      if (sz < 0.02) continue;
      sprite(g, puffImg, sv.x + Math.sin(uu * 5 + i) * 0.12, sv.y + 0.15 + uu * 1.1, sv.z, sz, uu * 2 + i, 1, 1, 0.85);
    }
    // dust motes in the window light
    if (page.mood.motes) {
      const w = L.win, r = P2.rng(77);
      g.fillStyle = '#fff6e0';
      for (let i = 0; i < 22; i++) {
        const ox = r(), oy = r(), oz = r(), sp = 0.15 + r() * 0.25, ph = r() * 10;
        const v = ((oy + t * sp * 0.05) % 1), x = w.x0 + (w.x1 - w.x0 + 1.8) * ox + Math.sin(t * 0.3 + ph) * 0.3, y = 0.9 + v * 3.8, z = L.zWall + 0.4 + oz * 3.2;
        const a = Math.sin(Math.PI * v); if (a < 0.1) continue;
        const [px, py, k] = E.proj(x + (z - L.zWall) * 0.35, y, z); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.4 * a;
        g.beginPath(); g.arc(px, py, Math.max(0.7, 0.03 * F.S * k * a), 0, 7); g.fill();
      }
    }
  }
  let fade = null;   // reduced motion: a short cross-fade between the bare page and the scene
  function drawFade(g) {
    if (!fade) return;
    const u = Math.min(1, (E.t - fade.t0) / fade.dur), a = fade.dir > 0 ? 1 - u : u;
    if (a <= 0.001) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.drawImage(E.groundLayer, 0, 0);
  }

  // ---- motion -----------------------------------------------------------------------------------------------------
  const moves = new Map();   // id -> { resolve }
  function openSequence() {
    E.t = 0;
    const ps = E.pieces, zMin = Math.min(...ps.map((p) => p.z)), zMax = Math.max(...ps.map((p) => p.z)), r = P2.rng(11);
    let tMax = 0;
    for (const p of ps) {
      p.spring.reset(0); p.pending = false; p.wob = null; p.hop = 0; p.ghost = null; p.alpha = 1;
      if (p.follow || p.hold) continue;
      const k = (p.z - zMin) / Math.max(1e-6, zMax - zMin);
      p.wait = 0.12 + k * 1.1 + r() * 0.04 + (p.host ? 0.12 : 0); p.pending = true; tMax = Math.max(tMax, p.wait);
    }
    page.riseEnd = tMax + 0.9;
    page.closing = false;
    if (reduced) { for (const p of ps) if (!p.hold) { p.spring.reset(1); p.pending = false; } fade = { t0: 0, dur: 0.3, dir: 1 }; page.riseEnd = 0.32; }
    else fade = null;
    if (page.mood.lamps || page.spec.finale) page.lamps.forEach((Lm, i) => { Lm.level = 0; Lm.t0 = page.riseEnd - 0.3 + i * 0.35; });
    if (page.spec.finale) page.pennants.forEach((pp, i) => { pp.pendingAt = page.riseEnd + 0.3 + i * 0.12; });
  }
  function startPageChannel(until) {
    settle('page');
    return new Promise((res) => { chan.page = { resolve: res, until }; });
  }
  function cancelMoves() { for (const [, m] of moves) m.resolve(); moves.clear(); if (page) for (const f of Object.values(page.figs)) f.mover = null; settle('react'); }

  function update(dt) {
    E.t += dt;
    if (!page) return;
    const t = E.t;
    for (const p of E.pieces) {
      if (p.follow) { p.spring.p = p.follow.spring.p; continue; }
      if (p.manual) continue;
      if (p.pending) { p.wait -= dt; if (p.wait <= 0) { p.pending = false; p.spring.set(page.closing ? 0 : 1); } }
      if (p.pendingAt != null && t >= p.pendingAt) { p.pendingAt = null; p.spring.set(1); }
      p.spring.step(dt);
    }
    for (const f of Object.values(page.figs)) {
      const d = f.doll; d.liftS.set(page.selected === f.id && !page.closing ? 1.05 : 0); d.lift = reduced ? (page.selected === f.id ? 1.05 : 0) : d.liftS.step(dt);
      if (f.mover) stepMover(f, dt);
    }
    for (const Lm of page.lamps) { if (t >= Lm.t0) { const u = (t - Lm.t0) / 0.6; Lm.level = reduced ? 1 : u < 1 ? smooth(u) + 0.35 * Math.sin(Math.PI * u) * u : 1 + 0.12 * Math.exp(-3.5 * (u - 1) * 0.6) * Math.sin(26 * (u - 1) * 0.6); } }
    for (const p of E.pieces) if (p.hopT != null) { const u = (t - p.hopT) / 0.5; if (u >= 1) { p.hop = 0; p.hopT = null; } else if (u > 0) p.hop = 0.38 * Math.sin(Math.PI * u) * (1 - u * 0.3); }
    const c = chan.page;
    if (c && t >= c.until && (c.check ? c.check() : true)) settle('page');
    if (chan.react && t >= chan.react.until) settle('react');
  }
  function stepMover(f, dt) {
    const m = f.mover; m.t += dt;
    let done = true;
    for (const [p, from, to, delay] of [[f.doll, m.from, m.to, 0], [f.tag, m.tfrom, m.tto, 0.05]]) {
      const tt = m.t - delay;
      if (reduced) { const u = Math.min(1, m.t / 0.25); p.x = to[0]; p.z = to[1]; p.ghost = u < 1 ? { x: from[0], z: from[1], a: 1 - u } : null; if (u < 1) done = false; continue; }
      const TF = 0.17 * Math.min(1, m.p0), TS = 0.18;
      if (tt < 0) { done = false; continue; }
      if (tt < TF) { const u = tt / TF; p.manual = true; p.spring.reset(Math.max(0, m.p0 * (1 - u * u))); done = false; }
      else if (tt < TF + TS) { const u = smooth((tt - TF) / TS); p.manual = true; p.spring.reset(0); p.x = from[0] + (to[0] - from[0]) * u; p.z = from[1] + (to[1] - from[1]) * u; done = false; }
      else { if (p.manual) { p.manual = false; p.x = to[0]; p.z = to[1]; p.spring.reset(0); p.spring.set(1); } if (tt < TF + TS + 0.26) done = false; }
    }
    if (done) { f.mover = null; const mv = moves.get(f.id); if (mv) { moves.delete(f.id); mv.resolve(); } }
  }

  // ---- the loop ---------------------------------------------------------------------------------------------------
  let last = performance.now(), rafId = 0;
  function loop(now) {
    rafId = 0;
    if (paused) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    if (auto) update(dt);
    if (page && ready) { E.render(); frames++; }
    rafId = requestAnimationFrame(loop);
  }
  function kick() { if (!rafId && !paused) { last = performance.now(); rafId = requestAnimationFrame(loop); } }

  // ---- public API -------------------------------------------------------------------------------------------------
  function open(spec) {
    cancelMoves();
    lastOpen = spec;
    const prevSel = null;
    build(spec);
    page.selected = prevSel;
    openSequence();
    const pr = startPageChannel(page.riseEnd + (page.mood.lamps || spec.finale ? 0.35 * spec.n + 0.4 : 0));
    kick();
    return pr;
  }
  const scene = {
    openPage({ n = 3, roles = [], mood = 'morning' } = {}) {
      n = Math.max(1, Math.min(8, n | 0));
      roles = (roles && roles.length ? roles : ROLE_IDS).slice(0, n);
      while (roles.length < n) roles.push(ROLE_IDS[roles.length % ROLE_IDS.length]);
      return open({ n, roles, mood: MOODS[mood] ? mood : 'morning' });
    },
    finale({ stars = 0, clean = 0 } = {}) {
      const places = {}; ROLE_IDS.forEach((id, i) => { places[id] = i; });
      return open({ n: 6, roles: ROLE_IDS.slice(), mood: 'night', places, finale: { stars, clean } });
    },
    move(id, desk) {
      const prev = moves.get(id); if (prev) { moves.delete(id); prev.resolve(); }
      if (!page || !page.figs[id] || page.closing) return Promise.resolve();
      const f = page.figs[id], place = desk >= 0 && desk < page.n ? desk | 0 : -1, to = placePos(f, place);
      f.place = place;
      const from = [f.doll.x, f.doll.z], tfrom = [f.tag.x, f.tag.z];
      if (Math.hypot(from[0] - to.x, from[1] - to.z) < 1e-3 && !f.mover) { f.doll.ghost = f.tag.ghost = null; return Promise.resolve(); }
      f.mover = { t: 0, from, to: [to.x, to.z], tfrom, tto: [to.tx, to.tz], p0: Math.min(1.05, Math.max(0, f.doll.spring.p)) };
      if (reduced) { f.doll.ghost = { x: from[0], z: from[1], a: 1 }; f.tag.ghost = { x: tfrom[0], z: tfrom[1], a: 1 }; }
      kick();
      return new Promise((res) => moves.set(id, { resolve: res }));
    },
    select(id) { if (page) page.selected = id && page.figs[id] ? id : null; },
    pin(id) {
      if (!page) return;
      if (id == null) { for (const f of Object.values(page.figs)) f.pinL.hidden = f.tagPin.hidden = true; return; }
      const f = page.figs[id]; if (f) f.pinL.hidden = f.tagPin.hidden = false;
    },
    hit(clientX, clientY) {
      if (!page || !F) return null;
      const rect = canvas.getBoundingClientRect(), px = (clientX - rect.left) * (F.W / (rect.width || F.W)), py = (clientY - rect.top) * (F.H / (rect.height || F.H));
      const minH = 22 * F.dpr;
      const figs = Object.values(page.figs).sort((a, b) => b.doll.z - a.doll.z);
      for (const f of figs) {
        const d = f.doll, ub = E.unionBox(d), lift = d.lift || 0;
        const [x0] = E.proj(d.x + ub.x0, 0, d.z), [x1] = E.proj(d.x + ub.x1, 0, d.z), [, yb] = E.proj(d.x, lift, d.z), [, yt] = E.proj(d.x, ub.y1 + lift, d.z);
        let l = x0, r = x1, t = yt, b = yb + 0.25 * F.S;
        const [tx0] = E.proj(f.tag.x - 1, 0, f.tag.z), [tx1] = E.proj(f.tag.x + 1, 0, f.tag.z), [, tyb] = E.proj(f.tag.x, 0, f.tag.z), [, tyt] = E.proj(f.tag.x, 1.0 * F.tag, f.tag.z);
        const cx = (l + r) / 2, cy = (t + b) / 2; if (r - l < 2 * minH) { l = cx - minH; r = cx + minH; } if (b - t < 2 * minH) { t = cy - minH; b = cy + minH; }
        if ((px >= l && px <= r && py >= t && py <= b) || (px >= tx0 && px <= tx1 && py >= tyt - 4 && py <= tyb + 6)) return { kind: 'figure', id: f.id };
      }
      for (let i = 0; i < L.n; i++) {
        const dx = L.deskX[i], hw = L.pitch * 0.48;
        const [l] = E.proj(dx - hw, 0, L.zDF), [r] = E.proj(dx + hw, 0, L.zDF), [, t] = E.proj(dx, 3.4, L.zFig), [, b] = E.proj(dx, 0, L.zDF + 1.3);
        if (px >= l && px <= r && py >= t && py <= b) return { kind: 'desk', desk: i };
      }
      const z = E.zAt(py / F.H);
      if (z >= L.lobbyZ0 - 1.4 && z <= L.lobbyZ1 + 1.9) {
        const k = DIST / (DIST - z * cosP), x = (px - F.CX) / (F.S * k);
        if (x >= L.lobby[0].x - 2.6 && x <= L.lobby[L.n - 1].x + 2.6) return { kind: 'lobby' };
      }
      return null;
    },
    focus(target) { focusT = target && target.kind ? { ...target } : null; },
    react(kind, { ids = [] } = {}) {
      if (!page) return Promise.resolve();
      settle('react');
      let until = E.t + 0.9;
      if (kind === 'wrong') {
        for (const id of ids) { const f = page.figs[id]; if (!f) continue; if (reduced) { f.doll.hopT = null; } else { f.doll.wob = { t0: E.t, dur: 0.95, A: 0.17 }; f.tag.wob = { t0: E.t + 0.04, dur: 0.9, A: 0.12 }; } }
        if (reduced) { const prev = focusT; const ring = ids[0] ? { kind: 'figure', id: ids[0] } : null; focusT = ring; setTimeout(() => { if (focusT === ring) focusT = prev; }, 900); }
      } else if (kind === 'solved') {
        page.lamps.forEach((Lm, i) => { if (Lm.t0 > E.t) Lm.t0 = E.t + 0.15 + i * 0.22; });
        page.pennants.forEach((pp, i) => { pp.pendingAt = E.t + 0.25 + i * 0.12; });
        if (!reduced) Object.values(page.figs).forEach((f, i) => { f.doll.hopT = E.t + 0.35 + i * 0.12; f.tag.hopT = null; });
        until = E.t + 0.6 + page.n * 0.22 + 0.6;
      }
      kick();
      return new Promise((res) => { chan.react = { resolve: res, until }; });
    },
    closePage() {
      cancelMoves();
      if (!page) return Promise.resolve();
      page.closing = true; page.selected = null;
      const ps = E.pieces, zMin = Math.min(...ps.map((p) => p.z)), zMax = Math.max(...ps.map((p) => p.z)), r = P2.rng(12);
      let tMax = 0;
      for (const p of ps) { p.manual = false; p.pendingAt = null; if (p.follow) continue; const k = (p.z - zMin) / Math.max(1e-6, zMax - zMin); p.wait = 0.05 + (1 - k) * 0.6 + r() * 0.03 + (p.host ? 0 : 0.06); p.pending = true; tMax = Math.max(tMax, p.wait); }
      for (const Lm of page.lamps) { Lm.t0 = Infinity; Lm.level = 0; }
      if (reduced) { for (const p of ps) { p.pending = false; p.spring.reset(0); } fade = { t0: E.t, dur: 0.3, dir: -1 }; }
      const pr = startPageChannel(E.t + (reduced ? 0.32 : tMax + 0.85));
      kick();
      return pr;
    },
    portrait(id) {
      if (!ROLE_IDS.includes(id)) return '';
      const q = 56, x0 = -1.0, x1 = 1.0, y0 = 1.7, y1 = 3.9, c = mk((x1 - x0) * q, (y1 - y0) * q), x = c.getContext('2d');
      for (const pt of dollParts(id)) {
        if (pt.name === 'legs') continue;
        const r = raw(`doll|${id}|${pt.name}`, () => pt.spec, q, { rimW: 0.05 }), b = r.box;
        x.drawImage(r.canvas, (b.x0 - x0) * q, (y1 - b.y1) * q, b.w * q, b.h * q);
      }
      try { return c.toDataURL('image/png'); } catch (e) { return ''; }
    },
    resize() {
      if (!page) return;
      const m = measure();
      if (F && m.W === F.W && m.H === F.H) return;
      const state = { places: {}, lamps: page.lamps.map((Lm) => Lm.level), pens: page.pennants.map((p) => p.spring.p), sel: page.selected, pins: {} };
      for (const f of Object.values(page.figs)) { state.places[f.id] = f.place; state.pins[f.id] = !f.pinL.hidden; }
      const wasOpen = !page.closing, spec = { ...page.spec, places: state.places };
      cancelMoves(); settle('page');
      build(spec);
      page.selected = state.sel;
      for (const p of E.pieces) { p.pending = false; if (!p.hold) p.spring.reset(wasOpen ? 1 : 0); }
      page.closing = !wasOpen;
      page.pennants.forEach((p, i) => p.spring.reset(state.pens[i] > 0.5 ? 1 : 0));
      page.lamps.forEach((Lm, i) => { Lm.level = state.lamps[i] || 0; Lm.t0 = Lm.level > 0 ? -10 : Infinity; });
      for (const f of Object.values(page.figs)) f.pinL.hidden = f.tagPin.hidden = !state.pins[f.id];
      fade = null; kick();
    },
    setPaused(b) { paused = !!b; if (!paused) kick(); else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } },
  };

  window.__fpScene = {
    restart() { if (lastOpen) { const p = open(lastOpen); auto = false; return p; } },
    step(sec = 0) { auto = false; const n = Math.round(sec * 60); for (let i = 0; i < n; i++) update(1 / 60); if (page && ready) E.render(); return E.t; },
    resume() { auto = true; last = performance.now(); kick(); },
    get ready() { return ready; },
    get buildMs() { return page ? page.buildMs : 0; },
    get filter() { return filterOK(); },
    get pieces() { return E.pieces.length; },
    get engine() { return E; },
    get timing() { return { ...TIM, top: TIM.top.slice().sort((a, b) => b[1] - a[1]).slice(0, 12) }; },
    fps(ms = 2000) { const f0 = frames, t0 = performance.now(); return new Promise((res) => setTimeout(() => res(+((frames - f0) / ((performance.now() - t0) / 1000)).toFixed(1)), ms)); },
    scene,
  };
  return scene;
}

window.FPScene = { create };
