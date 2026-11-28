// Flag Rush screen: draws the arena on a 192 x 192 canvas scaled up with hard pixels, turns the
// events from FRRules into effects and sound, and owns input. Game rules live in rules.js.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var R = FRRules, T = FR_THEME, K = T.colors, A = FRAudio;
  var LOG = 192, C = 96, LANE = 84;
  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];             // up, right, down, left
  var NOISE = ["noise_static", "noise_junk", "noise_bug", "noise_spike"];
  var HOT = [K.accent, K.accentLight, K.white, K.gold];

  var cv = $("cv"), cx = cv.getContext("2d"), stage = $("stage");
  var fxc = $("fx"), fx = fxc.getContext("2d"), fxParts = [], dpr = 1;
  var floor = document.createElement("canvas"), fl = floor.getContext("2d");
  var sheet = new Image(); sheet.src = FR_ART.png;
  var G = null, paused = false, lite = false, prev = 0, freeze = 0, shake = 0, shown = 0, sessionBest = 0, time = 0;
  var parts = [], rings = [], beams = [], kick = [0, 0], flashes = [], held = {}, cardOpen = false, timers = [], segGone = [0, 0, 0, 0], segHit = [0, 0, 0, 0];

  // ---------- theme ----------
  var css = document.documentElement.style;
  css.setProperty("--bg", K.bg); css.setProperty("--accent", K.accent); css.setProperty("--accent-l", K.accentLight); css.setProperty("--accent-d", K.accentDark);
  css.setProperty("--gold", K.gold); css.setProperty("--bad", K.bad); css.setProperty("--ink", K.ink); css.setProperty("--paper", K.paper);
  $("title").textContent = T.title; $("l-title").textContent = T.title; document.title = T.title;
  if (T.logo) { $("logo").src = T.logo; $("logo").hidden = false; }
  $("l-flag").textContent = T.flagLabel; $("l-clear").textContent = T.clearLabel;
  try { if (matchMedia("(prefers-reduced-motion: reduce)").matches) $("lite").checked = true; } catch (e) {}

  // ---------- layout ----------
  function layout() {
    var w = innerWidth - 24, h = innerHeight - $("hud").offsetHeight - $("foot").offsetHeight - 24, s = Math.max(200, Math.floor(Math.min(w, h)));
    stage.style.width = stage.style.height = s + "px"; stage.style.setProperty("--s", s + "px");
    dpr = Math.min(devicePixelRatio || 1, 2); fxc.width = innerWidth * dpr; fxc.height = innerHeight * dpr;
  }
  addEventListener("resize", layout);
  function later(fn, ms) { var g = G; timers.push(setTimeout(function () { if (g === G) fn(); }, ms)); }

  // ---------- floor (drawn once, then scorched as you play) ----------
  function buildFloor() {
    floor.width = floor.height = LOG; fl.imageSmoothingEnabled = false;
    fl.fillStyle = K.floor; fl.fillRect(0, 0, LOG, LOG);
    fl.fillStyle = K.lane; fl.fillRect(C - 13, 0, 26, LOG); fl.fillRect(0, C - 13, LOG, 26);
    fl.fillStyle = K.floorLine; for (var i = 0; i <= LOG; i += 24) { fl.fillRect(i, 0, 1, LOG); fl.fillRect(0, i, LOG, 1); }
    fl.fillStyle = K.wall; fl.fillRect(0, 0, LOG, 6); fl.fillRect(0, LOG - 6, LOG, 6); fl.fillRect(0, 0, 6, LOG); fl.fillRect(LOG - 6, 0, 6, LOG);
    fl.fillStyle = K.bg; for (var j = 10; j < LOG; j += 16) { fl.fillRect(j, 2, 2, 2); fl.fillRect(j, LOG - 4, 2, 2); fl.fillRect(2, j, 2, 2); fl.fillRect(LOG - 4, j, 2, 2); }
    fl.fillStyle = K.accentDark; fl.fillRect(C - 15, 0, 30, 6); fl.fillRect(C - 15, LOG - 6, 30, 6); fl.fillRect(0, C - 15, 6, 30); fl.fillRect(LOG - 6, C - 15, 6, 30);
    fl.fillStyle = K.floorLine;                               // chevrons pointing down each lane
    DIRS.forEach(function (d) { for (var k = 0; k < 3; k++) { var r = 30 + k * 20, x = C + d[0] * r, y = C + d[1] * r; fl.fillRect(x - (d[1] ? 4 : 1), y - (d[0] ? 4 : 1), d[1] ? 8 : 2, d[0] ? 8 : 2); } });
    fl.fillStyle = K.wall; fl.fillRect(C - 12, C - 12, 24, 24); fl.fillStyle = K.bg; fl.fillRect(C - 10, C - 10, 20, 20);
  }
  function scorch(x, y, big) {
    var n = big ? 16 : 7, sp = big ? 11 : 6;
    fl.fillStyle = "rgba(10,3,8,.34)";
    for (var i = 0; i < n; i++) { var s = 1 + Math.floor(Math.random() * 3); fl.fillRect(Math.round(x + (Math.random() - 0.5) * sp * 2), Math.round(y + (Math.random() - 0.5) * sp * 2), s, s); }
  }

  // ---------- effects ----------
  function burst(x, y, n, colors, speed) {
    n = Math.round(n * (lite ? 0.35 : 1));
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = (speed || 90) * (0.25 + Math.random()); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0, m: 0.25 + Math.random() * 0.45, c: colors[Math.floor(Math.random() * colors.length)], s: 1 + Math.floor(Math.random() * 3) }); }
    if (parts.length > 700) parts.splice(0, parts.length - 700);
  }
  function ring(x, y, r, c) { rings.push({ x: x, y: y, r: r, l: 0, c: c || K.white }); }
  function doShake(px) { if (!lite) shake = Math.max(shake, px); }
  function hitstop(s) { if (!lite) freeze = Math.max(freeze, s); }
  // Full-screen flashes are capped at 2 in any second. With reduced effects the frame color changes instead.
  function flash(color, edge) {
    var now = performance.now();
    if (lite) { stage.classList.add(edge); setTimeout(function () { stage.classList.remove(edge); }, 260); return; }
    flashes = flashes.filter(function (t) { return now - t < 1000; });
    if (flashes.length >= 2) return;
    flashes.push(now); (window.__frFlashLog = window.__frFlashLog || []).push(now);
    var f = $("flash"); f.style.background = color; f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
  }
  function pop(text, x, y, cls) {
    var d = document.createElement("div"); d.className = "pop" + (cls ? " " + cls : ""); d.textContent = text;
    d.style.left = (x / LOG * 100) + "%"; d.style.top = (y / LOG * 100) + "%";
    var box = $("pops"); box.appendChild(d); if (box.children.length > 10) box.removeChild(box.firstChild);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 720);
  }
  function word(text, cls) { var w = $("word"); w.textContent = text; w.className = cls || ""; void w.offsetWidth; w.className = (cls ? cls + " " : "") + "go"; }
  function banner(text, cls) { var b = $("banner"); b.textContent = text; b.className = cls || ""; void b.offsetWidth; b.className = (cls ? cls + " " : "") + "go"; }
  function screenBurst(n, colors, rain) {
    n = Math.round(n * (lite ? 0.3 : 1));
    var r = stage.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, v = 200 + Math.random() * 700;
      fxParts.push(rain ? { x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.6, vx: (Math.random() - 0.5) * 80, vy: 160 + Math.random() * 300, g: 60, l: 0, m: 5, c: colors[i % colors.length], s: 6 + Math.floor(Math.random() * 3) * 4 }
        : { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 900, l: 0, m: 0.6 + Math.random() * 0.7, c: colors[i % colors.length], s: 6 + Math.floor(Math.random() * 3) * 4 });
    }
    if (fxParts.length > 500) fxParts.splice(0, fxParts.length - 500);
  }
  // The boss is four big segments, one per lane, that creep toward the scanner as its timer runs down.
  function bossR() { return G.boss ? 0.78 - 0.4 * (1 - Math.max(0, G.boss.t) / G.boss.total) : 0.78; }
  function bossPos(d) { return lanePos(d, bossR()); }
  function lanePos(d, r, jit) { var p = DIRS[d]; return [C + p[0] * r * LANE + p[1] * (jit || 0), C + p[1] * r * LANE + p[0] * (jit || 0)]; }
  function jitter(e) { return ((e.id * 37) % 11) - 5; }

  // ---------- HUD ----------
  function fmt(t) { var s = Math.max(0, Math.ceil(t)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }
  function paintLadder(bump) {
    var li = $("ladder").children;
    for (var i = 0; i < li.length; i++) { var n = i + 1; li[i].className = (n <= G.lvl ? "on" : "") + (n === G.lvl ? " cur" : "") + (G.lvl === 5 && n <= 5 ? " gold" : "") + (bump && n === G.lvl ? " bump" : ""); }
    stage.classList.toggle("gold", G.lvl === 5 && !lite);
  }
  function paintNext() {
    if (G.state === "finale" || G.state === "outro") { $("next").textContent = "Final boss. Shoot the lane where it glows. Aim straight at it for double damage."; return; }
    var pi = G.order[Math.floor(Math.min(G.wave, G.mode.waves - 1) / R.BLOCK) % G.order.length];
    $("next").textContent = "Wave " + Math.min(G.wave + 1, G.mode.waves) + " of " + G.mode.waves + ". Next record tests: " + G.patterns[pi].name;
  }
  function paintChain(bump) {
    var c = $("chain"); c.textContent = G.chain >= 3 ? "Chain x" + G.chain : ""; c.classList.toggle("hot", G.chain >= R.CHAIN_CAP);
    if (bump) { c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
  }

  // ---------- the record card ----------
  function showCard(ev) {
    var c = ev.card, p = ev.pattern, card = $("card");
    $("c-num").textContent = "Record " + (G.wave + 1) + " of " + G.mode.waves;
    $("c-pat").textContent = p.name; $("c-tell").textContent = p.tell + " " + p.hint; $("c-ctx").textContent = c.ctx;
    var tb = $("c-rows"); tb.textContent = "";
    c.rows.forEach(function (r) { var tr = document.createElement("tr"), a = document.createElement("td"), b = document.createElement("td"); a.textContent = r[0]; b.textContent = r[1]; tr.appendChild(a); tr.appendChild(b); tb.appendChild(tr); });
    $("c-why").hidden = true; $("b-flag").disabled = $("b-clear").disabled = true;
    var bar = $("c-lockbar"); bar.style.transition = "none"; bar.style.width = "0"; void bar.offsetWidth; bar.style.transition = "width " + R.LOCK + "s linear"; bar.style.width = "100%";
    card.hidden = false; card.className = "in"; cardOpen = true;
    stage.classList.add("slow"); A.slowmo(true); A.play("boss_arrive", { duck: 0.3, vary: 0 });
  }
  function hideCard(cls) {
    if (!cardOpen) return; cardOpen = false;
    var card = $("card"); card.className = cls; setTimeout(function () { if (!cardOpen) card.hidden = true; }, 330);
    stage.classList.remove("slow"); A.slowmo(false);
  }

  // ---------- events from the rules ----------
  function drain() {
    var ev = G.events, kills = 0, pts = 0, at = null, i, e, p;
    for (i = 0; i < ev.length; i++) {
      e = ev[i];
      if (e.e === "fire") {
        A.play(e.lvl >= 5 ? "overdrive" : e.lvl >= 3 ? "beam" : "shot", { vol: e.lvl >= 5 ? 0.8 : 1 });
        e.lanes.forEach(function (ln) { beams.push({ d: ln, l: 0, w: e.lvl >= 5 ? 22 : e.lvl >= 3 ? 14 : 3 + e.lvl * 2, gold: e.lvl >= 5 }); });
        kick = [-DIRS[e.d][0] * 3, -DIRS[e.d][1] * 3]; doShake(1 + e.lvl);
      } else if (e.e === "kill") {
        p = lanePos(e.d, Math.min(e.r, 1.05)); kills++; pts += e.pts; at = p;
        burst(p[0], p[1], 9, HOT, 110); ring(p[0], p[1], 9); scorch(p[0], p[1]);
      } else if (e.e === "jam") {
        A.play("jam"); pop("Jam", C, C - 16, "neg"); paintChain();
      } else if (e.e === "breach") {
        A.play("breach", { duck: 0.5 }); flash(K.bad, "edge-bad"); doShake(11); hitstop(0.05);
        burst(C, C, 26, [K.bad, K.white, K.gray], 130); ring(C, C, 22, K.bad); scorch(C, C, true);
        pop("-" + R.BREACH * G.lvl, C, C - 18, "neg"); word("Breach", "small bad"); paintChain();
      } else if (e.e === "boss") {
        showCard(e);
      } else if (e.e === "unlock") {
        $("b-flag").disabled = $("b-clear").disabled = false; A.play("tick");
      } else if (e.e === "right") {
        hideCard("boom"); A.play("flag_right", { duck: 0.3, vary: 0 }); flash(K.accentLight, "edge-good"); doShake(14); hitstop(0.09);
        e.cleared.forEach(function (en) { var q = lanePos(en.d, Math.min(en.r, 1.05), jitter(en)); burst(q[0], q[1], 8, HOT, 120); ring(q[0], q[1], 8); scorch(q[0], q[1]); });
        burst(C, C, 110, HOT, 260); ring(C, C, 60); ring(C, C, 34, K.accentLight); screenBurst(70, HOT);
        pop("+" + e.pts, C, C - 30, "big");
        if (T.praiseOn && T.praise.length) word(T.praise[Math.floor(Math.random() * T.praise.length)]); else word("Correct");
      } else if (e.e === "levelup") {
        (function (lvl) { later(function () { A.play("level_up", { rate: 1 + (lvl - 2) * 0.06, vary: 0 }); banner("Level " + lvl + ": " + R.WEAPONS[lvl], lvl === 5 ? "gold" : ""); if (lvl === 5) { later(function () { word("Overdrive", "gold"); }, 700); } }, 480); })(e.lvl);
        A.setLevel(e.lvl); paintLadder(true);
      } else if (e.e === "wrong") {
        A.play("flag_wrong", { duck: 0.3, vary: 0 }); flash(K.bad, "edge-bad"); doShake(12);
        var card = $("card"); card.className = "wrong"; $("b-flag").disabled = $("b-clear").disabled = true;
        var why = $("c-why"), lab = document.createElement("b"); why.textContent = ""; lab.textContent = e.card.a ? "That was a flag" : "That was clean"; why.appendChild(lab); why.appendChild(document.createTextNode(e.card.why)); why.hidden = false;
        paintChain();
      } else if (e.e === "leveldown") {
        (function (lvl) { later(function () { A.play("level_down", { vary: 0 }); banner("Down to level " + lvl + ": " + R.WEAPONS[lvl], "down top"); }, 420); })(e.lvl);
        A.setLevel(e.lvl); paintLadder(true);
      } else if (e.e === "wave") {
        if (cardOpen) { hideCard("drop"); DIRS.forEach(function (d, k) { var q = lanePos(k, 1); burst(q[0], q[1], 14, [K.gray, K.grayLight, K.bad], 100); }); }
        paintNext();
      } else if (e.e === "warn") {
        A.play("warn", { vary: 0 }); $("p-time").classList.add("low");
      } else if (e.e === "finale") {
        if (cardOpen) hideCard("drop");
        segGone = [0, 0, 0, 0]; $("bosshp").hidden = false; $("bosshp-fill").style.width = "100%"; $("p-time").classList.remove("low");
        A.slowmo(false); A.play("boss_arrive", { duck: 0.3, vary: 0 }); word("Boss incoming", "small bad"); doShake(8); paintNext();
        DIRS.forEach(function (d, k) { var q = lanePos(k, 0.95); burst(q[0], q[1], 18, [K.gray, K.grayLight, K.bad], 110); });
      } else if (e.e === "weak") {
        p = bossPos(e.d); ring(p[0], p[1], 16, K.accentLight); A.play("tick", { vary: 0 });
      } else if (e.e === "hit") {
        p = bossPos(e.d); segHit[e.d] = 0.09;
        burst(p[0], p[1], e.direct ? 16 : 8, HOT, 140); ring(p[0], p[1], e.direct ? 16 : 10); doShake(e.direct ? 6 : 3);
        A.play(e.direct ? "kill_big" : "kill", { vol: e.direct ? 0.7 : 1, rate: 1.1 + (1 - e.hp / G.boss.max) * 0.5 });
        pop("+" + e.pts, p[0], p[1], e.direct ? "big" : ""); paintChain(true);
        $("bosshp-fill").style.width = (e.hp / G.boss.max * 100) + "%";
        var hb = $("bosshp"); hb.classList.remove("hit"); void hb.offsetWidth; hb.classList.add("hit");
      } else if (e.e === "bosskill") {
        hitstop(0.1); flash(K.white, "edge-good"); doShake(18); A.play("flag_right", { duck: 0.2, vary: 0 });
        (function (bonus) {
          [0, 1, 2, 3].forEach(function (k) { later(function () { var q = bossPos(k); segGone[k] = 1; burst(q[0], q[1], 70, HOT, 240); ring(q[0], q[1], 34); ring(q[0], q[1], 20, K.accentLight); scorch(q[0], q[1], true); doShake(12); A.play("kill_big", { rate: 0.8 + k * 0.1 }); }, k * 150); });
          later(function () { word("Boss down!", "gold"); pop("+" + bonus, C, C - 30, "big"); screenBurst(140, HOT); flash(K.gold, "edge-good"); $("bosshp").hidden = true; }, 620);
        })(e.bonus);
      } else if (e.e === "bossout") {
        A.play("breach", { duck: 0.3 }); flash(K.bad, "edge-bad"); doShake(16); hitstop(0.06);
        burst(C, C, 60, [K.bad, K.white, K.gray], 200); ring(C, C, 50, K.bad); scorch(C, C, true); word("Overrun", "bad");
      } else if (e.e === "end") {
        finish();
      }
    }
    ev.length = 0;
    if (kills) {
      if (kills >= 3) { A.play("kill_big", { vol: 0.85, rate: 1 + Math.min(G.chain, 20) * 0.012 }); doShake(4 + kills); hitstop(0.035); if (kills >= 6) flash(K.white, "edge-good"); }
      else A.play("kill", { rate: 1 + Math.min(G.chain, 20) * 0.03 });
      pop("+" + pts, at[0], at[1], kills >= 4 ? "big" : ""); paintChain(true);
      var sc = $("p-score"); sc.classList.remove("bump"); void sc.offsetWidth; sc.classList.add("bump");
      if (G.chain >= 10 && Math.floor(G.chain / 10) > Math.floor((G.chain - kills) / 10)) word(Math.floor(G.chain / 10) * 10 + " chain", "small");
    }
  }

  // ---------- drawing ----------
  function spr(name, x, y, flip) {
    var f = FR_ART.frames[name]; if (!f || !sheet.complete) return;
    var dx = Math.round(x - f[2] / 2), dy = Math.round(y - f[3] / 2);
    if (flip) { cx.save(); cx.translate(dx + f[2], dy); cx.scale(-1, 1); cx.drawImage(sheet, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]); cx.restore(); }
    else cx.drawImage(sheet, f[0], f[1], f[2], f[3], dx, dy, f[2], f[3]);
  }
  function draw(dt) {
    cx.imageSmoothingEnabled = false; cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.drawImage(floor, 0, 0);
    if (!G) return;
    var i, e, p;
    // doors light up when their lane is occupied
    var busy = [0, 0, 0, 0]; G.en.forEach(function (en) { busy[en.d]++; });
    for (i = 0; i < 4; i++) if (busy[i]) { cx.fillStyle = (Math.floor(time * 8) % 2) ? K.accent : K.accentLight; p = DIRS[i]; if (p[1]) cx.fillRect(C - 15, p[1] < 0 ? 0 : LOG - 6, 30, 6); else cx.fillRect(p[0] < 0 ? 0 : LOG - 6, C - 15, 6, 30); }
    // beams
    for (i = beams.length - 1; i >= 0; i--) {
      var b = beams[i]; b.l += dt; if (b.l > 0.16) { beams.splice(i, 1); continue; }
      var k = 1 - b.l / 0.16, w = Math.max(1, Math.round(b.w * k)), d = DIRS[b.d];
      cx.fillStyle = b.gold ? K.gold : K.accent; if (d[1]) cx.fillRect(C - w / 2, d[1] < 0 ? 6 : C, w, C - 6); else cx.fillRect(d[0] < 0 ? 6 : C, C - w / 2, C - 6, w);
      var w2 = Math.max(1, Math.round(w * 0.45)); cx.fillStyle = K.white; if (d[1]) cx.fillRect(C - w2 / 2, d[1] < 0 ? 6 : C, w2, C - 6); else cx.fillRect(d[0] < 0 ? 6 : C, C - w2 / 2, C - 6, w2);
    }
    // noise
    for (i = 0; i < G.en.length; i++) {
      e = G.en[i]; p = lanePos(e.d, e.r, jitter(e));
      spr(NOISE[e.type], p[0], p[1] + Math.round(Math.sin(time * 9 + e.id) * 1.2), (Math.floor(time * 4 + e.id) % 2) === 0);
    }
    // boss segments
    if (G.boss && (G.state === "finale" || G.state === "outro")) {
      for (i = 0; i < 4; i++) {
        if (segGone[i]) continue;
        var f = FR_ART.frames[NOISE[i]], weak = G.state === "finale" && G.boss.weak === i, q = bossPos(i), sc = 3;
        var jx = weak ? Math.round((Math.random() - 0.5) * 2) : 0, bx = Math.round(q[0] - f[2] * sc / 2) + jx, by = Math.round(q[1] - f[3] * sc / 2);
        if (!weak) cx.globalAlpha = 0.7;
        if (sheet.complete) cx.drawImage(sheet, f[0], f[1], f[2], f[3], bx, by, f[2] * sc, f[3] * sc);
        cx.globalAlpha = 1;
        if (segHit[i] > 0) { segHit[i] -= dt; cx.fillStyle = K.white; cx.fillRect(bx + 3, by + 3, f[2] * sc - 6, f[3] * sc - 6); }
        if (weak) {
          var on = Math.floor(time * 10) % 2, hw = f[2] * sc / 2 + 3, hh = f[3] * sc / 2 + 3, X = Math.round(q[0]), Y = Math.round(q[1]);
          cx.fillStyle = on ? K.white : K.accent; cx.fillRect(X - 5, Y - 5, 10, 10); cx.fillStyle = on ? K.accent : K.gold; cx.fillRect(X - 3, Y - 3, 6, 6);
          cx.fillStyle = on ? K.accent : K.white;               // corner brackets around the weak point
          [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { cx.fillRect(X + s[0] * hw - (s[0] > 0 ? 6 : 0), Y + s[1] * hh - (s[1] > 0 ? 2 : 0), 6, 2); cx.fillRect(X + s[0] * hw - (s[0] > 0 ? 2 : 0), Y + s[1] * hh - (s[1] > 0 ? 6 : 0), 2, 6); });
        }
      }
    }
    // rings: a white disc, then a black one, then an expanding outline
    for (i = rings.length - 1; i >= 0; i--) {
      var r = rings[i]; r.l += dt; if (r.l > 0.22) { rings.splice(i, 1); continue; }
      cx.fillStyle = r.l < 0.05 ? r.c : r.l < 0.1 ? K.bg : null;
      if (cx.fillStyle && r.l < 0.1) { cx.beginPath(); cx.arc(Math.round(r.x), Math.round(r.y), r.r * (r.l < 0.05 ? 1 : 0.8), 0, 6.3); cx.fill(); }
      else { cx.strokeStyle = r.c; cx.lineWidth = 2; cx.beginPath(); cx.arc(Math.round(r.x), Math.round(r.y), r.r * (1 + (r.l - 0.1) * 5), 0, 6.3); cx.stroke(); }
    }
    // scanner
    kick[0] *= 0.7; kick[1] *= 0.7;
    if (G.lvl === 5 && !lite && Math.random() < 0.6) burst(C + (Math.random() - 0.5) * 14, C + (Math.random() - 0.5) * 14, 1, [K.gold, K.white], 40);
    if (G.jam > 0) cx.globalAlpha = 0.45;
    spr(G.lvl === 5 ? "scanner_gold" : "scanner", C + kick[0], C + kick[1]); cx.globalAlpha = 1;
    // particles
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i]; p.l += dt; if (p.l > p.m) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93;
      cx.fillStyle = p.c; cx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
  }
  function drawFx(dt) {
    fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, innerWidth, innerHeight);
    for (var i = fxParts.length - 1; i >= 0; i--) {
      var p = fxParts[i]; p.l += dt; if (p.l > p.m || p.y > innerHeight + 30) { fxParts.splice(i, 1); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      fx.fillStyle = p.c; fx.fillRect(Math.round(p.x / 4) * 4, Math.round(p.y / 4) * 4, p.s, p.s);
    }
  }

  // ---------- loop ----------
  function frame(t) {
    var dt = Math.min(0.05, (t - prev) / 1000 || 0); prev = t;
    if (G && !paused) {
      if (freeze > 0) freeze -= dt; else { R.step(G, dt); drain(); }   // step is a no-op once the run has ended; drain still runs so the final events land
    }
    if (!paused) {
      time += dt;
      if (shake > 0.4) { stage.style.transform = "translate(" + ((Math.random() - 0.5) * shake * 2).toFixed(1) + "px," + ((Math.random() - 0.5) * shake * 2).toFixed(1) + "px)"; shake *= Math.pow(0.0008, dt); }
      else if (stage.style.transform) stage.style.transform = "";
      draw(dt); drawFx(dt);
      if (G) {
        $("h-time").textContent = fmt(G.boss && G.state !== "end" ? G.boss.t : G.t);
        if (shown !== G.score) { shown += (G.score - shown) * Math.min(1, dt * 14); if (Math.abs(G.score - shown) < 1) shown = G.score; $("h-score").textContent = Math.round(shown); }
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- flow ----------
  function start() {
    lite = $("lite").checked;
    timers.forEach(clearTimeout); timers = [];
    G = R.newGame(FR_PATTERNS, Math.random); window.__fr = { G: G, R: R };
    parts = []; rings = []; beams = []; fxParts = []; segGone = [0, 0, 0, 0]; $("bosshp").hidden = true; shown = 0; freeze = 0; shake = 0; paused = false; cardOpen = false; held = {};
    buildFloor();
    $("landing").hidden = true; $("end").hidden = true; $("pause").hidden = true; $("app").hidden = false; $("card").hidden = true;
    $("p-time").classList.remove("low"); $("h-score").textContent = "0"; stage.className = "";
    layout(); paintLadder(); paintNext(); paintChain();
    A.init().then(function () { A.pause(false); A.musicStart(); A.setLevel(G.lvl); A.slowmo(false); A.play("start", { vary: 0 }); });
    word("Go", ""); later(function () { banner("Level " + G.lvl + ": " + R.WEAPONS[G.lvl]); }, 500);
  }
  function finish() {
    hideCard("drop"); stage.classList.remove("gold"); $("p-time").classList.remove("low"); $("bosshp").hidden = true;
    A.play("end", { duck: 0.2, vary: 0 }); word(G.boss ? "Run complete" : "Time", "small"); screenBurst(90, HOT);
    later(function () { A.musicStop(); results(); }, 1200);
  }
  function results() {
    var rk = R.rank(G.score, G.right, G.answered), best = G.score > sessionBest && G.score > 0; if (best) sessionBest = G.score;
    $("e-best").hidden = !best; $("e-rank").textContent = rk.name;
    var cap = $("e-cap"); cap.hidden = !rk.capped;
    if (rk.capped) cap.textContent = "Your shooting earned " + rk.earned + ". Your calls on the records held you at " + rk.name + ". Call more of them right to rank up.";
    $("e-calls").textContent = G.right + "/" + G.answered; $("e-chain").textContent = G.bestChain; $("e-lvl").textContent = G.lvl; $("e-boss").textContent = G.bossDown === null ? "-" : G.bossDown ? "Down" : "Got away";
    var list = $("e-list"); list.textContent = ""; var miss = G.missed.slice(0, 3); $("e-missed").hidden = !miss.length;
    miss.forEach(function (m) {
      var li = document.createElement("li"), sm = document.createElement("small"), sp = document.createElement("span"), em = document.createElement("em");
      sm.textContent = m.pattern.name + ". You " + (m.said ? "flagged" : "cleared") + " it.";
      sp.textContent = m.card.ctx + " | " + m.card.rows.map(function (r) { return r[1]; }).join(" | ");
      em.textContent = (m.card.a ? "It was a flag. " : "It was clean. ") + m.card.why;
      li.appendChild(sm); li.appendChild(sp); li.appendChild(em); list.appendChild(li);
    });
    $("end").hidden = false;
    var el = $("e-score"), t0 = performance.now(), target = G.score;
    (function count() { var k = Math.min(1, (performance.now() - t0) / 1200); el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(count); })();
    screenBurst(Math.min(160, 40 + Math.round(G.score / 250)), HOT, true);
  }
  function setPaused(on) {
    if (!G || G.state === "end" || !$("landing").hidden || !$("end").hidden) return;
    paused = on; $("pause").hidden = !on; A.pause(on); held = {};
  }

  // ---------- input ----------
  function fire(d) { if (G && !paused && (G.state === "wave" || G.state === "finale")) R.fire(G, d); }
  function answer(flag) {
    if (!G || paused || G.state !== "boss") return;
    var b = $(flag ? "b-flag" : "b-clear"); if (b.disabled) return;
    b.classList.add("hit"); setTimeout(function () { b.classList.remove("hit"); }, 140);
    R.answer(G, flag);
  }
  var KEY = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "p" || e.key === "P" || e.key === "Escape") { setPaused(!paused); e.preventDefault(); return; }
    if (e.key === "m" || e.key === "M") { toggleMute(); return; }
    var d = KEY[e.key]; if (d === undefined || !G || !$("landing").hidden) return;
    e.preventDefault();
    if (e.repeat || held[d]) return;                          // a key still held from the wave cannot answer a card
    held[d] = true;
    if (G.state === "wave" || G.state === "finale") fire(d); else if (G.state === "boss") { if (d === 3) answer(true); else if (d === 1) answer(false); }
  });
  document.addEventListener("keyup", function (e) { var d = KEY[e.key]; if (d !== undefined) held[d] = false; });
  cv.addEventListener("pointerdown", function (e) {
    var r = cv.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    fire(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); e.preventDefault();
  });
  function toggleMute() { var m = !A.isMuted(); A.setMuted(m); var b = $("b-mute"); b.setAttribute("aria-pressed", m ? "true" : "false"); b.setAttribute("aria-label", m ? "Sound off" : "Sound on"); }
  $("b-flag").addEventListener("click", function () { answer(true); });
  $("b-clear").addEventListener("click", function () { answer(false); });
  $("b-start").addEventListener("click", start);
  $("b-again").addEventListener("click", start);
  $("b-pause").addEventListener("click", function () { setPaused(true); });
  $("b-resume").addEventListener("click", function () { setPaused(false); });
  $("b-mute").addEventListener("click", toggleMute);
  document.addEventListener("visibilitychange", function () { if (document.hidden) setPaused(true); });

  buildFloor(); layout(); requestAnimationFrame(frame);
})();
