// Long Odds screen. The rules live in rules.js; this file draws them, plays sound and takes input.
// One async function (run) walks the duel from start to finish. Every wait goes through wait(), which
// stops counting while the game is paused.
(function () {
  "use strict";
  var R = LORules, T = LO_THEME, ART = LO_ART;
  var $ = function (s) { return document.querySelector(s); };
  var stage = $("#stage"), row = $("#row"), tray = $("#tray"), btn = $("#btn"), hint = $("#hint"), fuse = $("#fuse"), fuseBar = $("#fuse i");
  var word = $("#word"), banner = $("#banner"), flash = $("#flash"), cv = $("#fx"), cx = cv.getContext("2d");
  var G = null, phase = "landing", paused = false, opts = { flash: true, timer: true }, best = 0;
  var timers = [], parts = [], arcs = [], fuseLeft = 0, fuseLen = 0, lastTick = 9, onGo = null, onPick = null, last = 0, els = [];
  var SHIELD = '<svg viewBox="0 0 100 116" aria-hidden="true"><defs><linearGradient id="shg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d0" stop-opacity=".95"/><stop offset="1" stop-color="#fd7a18" stop-opacity=".55"/></linearGradient></defs><path d="M50 4 L94 20 V58 C94 86 74 104 50 112 C26 104 6 86 6 58 V20 Z" fill="url(#shg)" stroke="#fff" stroke-width="4"/><path d="M50 18 L80 29 V58 C80 78 66 91 50 97 C34 91 20 78 20 58 V29 Z" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/></svg>';

  // ---------- setup ----------
  var css = document.documentElement.style, C = T.colors;
  css.setProperty("--accent", C.accent); css.setProperty("--amber", C.accentLight); css.setProperty("--pale", C.accentPale); css.setProperty("--dark", C.accentDark);
  css.setProperty("--gold", C.gold); css.setProperty("--rival", C.rival); css.setProperty("--good", C.good); css.setProperty("--bad", C.bad); css.setProperty("--ink", C.ink); css.setProperty("--text", C.text);
  function img(name) { return ART[name] ? "url(" + ART[name] + ")" : "none"; }
  css.setProperty("--img-board", img("board")); css.setProperty("--img-rival", img("murphy")); css.setProperty("--img-rival-attack", img("murphy-attack"));
  css.setProperty("--img-rival-beaten", img("murphy-beaten")); css.setProperty("--img-lead", img("lead"));
  document.title = T.title; $("#title").textContent = T.title; $("#l-title").textContent = T.title;
  $("#rival-name").textContent = T.rivalName; $("#rival-tag").textContent = T.rivalTag; $("#l-rivalname").textContent = T.rivalName;
  if (T.logo) { $("#logo").src = T.logo; $("#logo").hidden = false; }
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  opts.flash = !calm; opts.timer = T.timerOn !== false;
  $("#o-flash").checked = opts.flash; $("#o-timer").checked = opts.timer;

  function fit() {
    stage.classList.toggle("tall", innerHeight > innerWidth * 1.15);
    var r = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * r; cv.height = innerHeight * r; cx.setTransform(r, 0, 0, r, 0, 0);
  }
  addEventListener("resize", fit); fit();

  // ---------- sound (always optional) ----------
  function snd(name, o) { try { FRAudio.play(name, o); } catch (e) {} }
  function music(level) { try { FRAudio.setLevel(level); } catch (e) {} }

  // ---------- small helpers ----------
  function wait(ms) { return new Promise(function (res) { timers.push({ t: ms, res: res }); }); }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function again(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function shake(k) { if (!opts.flash) return; stage.style.animationDuration = (0.25 + 0.15 * k) + "s"; again(stage, "shake"); }
  function doFlash(col, a) { if (!opts.flash) return; flash.style.background = col; flash.style.transition = "none"; flash.style.opacity = a; requestAnimationFrame(function () { flash.style.transition = "opacity .35s"; flash.style.opacity = 0; }); }
  function slam(text, small) { word.textContent = text; word.classList.toggle("sm", !!small); again(word, "show"); }
  function say(text) { banner.textContent = text; again(banner, "show"); }
  function burst(p, n, col) { if (!opts.flash) n = Math.ceil(n / 4); for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, s = 2 + Math.random() * 7; parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, l: 1, c: col, r: 2 + Math.random() * 4 }); } }
  function arc(a, b, col) { return new Promise(function (res) { arcs.push({ a: a, b: b, t: 0, c: col, done: res }); }); }
  function setLife(id, v) { var el = $(id); if (el.textContent !== String(v)) { el.textContent = v; again(el, "bump"); } }
  function setScore() { var el = $("#h-score"); el.textContent = G.score.toLocaleString("en-US"); }
  function praise() { return T.praiseOn ? T.praise[Math.floor(Math.random() * T.praise.length)] : "Right call"; }
  function pips(n) { var h = ""; for (var k = 0; k < 10; k++) h += '<i class="pip' + (k < n ? " on" : "") + '"></i>'; return h; }
  function ev(c) { return Math.round(c.n * c.imp) / 10; }
  function why(c, strike) { return c.n + " in 10 of losing " + c.imp + " is about " + ev(c) + " a turn. A strike is worth " + strike + "."; }

  // ---------- frame loop: timers, fuse, particles ----------
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!paused) {
      for (var i = timers.length - 1; i >= 0; i--) { var tm = timers[i]; tm.t -= dt * 1000; if (tm.t <= 0) { timers.splice(i, 1); tm.res(); } }
      if (phase === "input" && fuseLen > 0 && opts.timer) {
        fuseLeft -= dt; fuseBar.style.width = Math.max(0, Math.min(1, fuseLeft / fuseLen) * 100) + "%";
        fuse.classList.toggle("low", fuseLeft < 3);
        if (fuseLeft < 3 && Math.ceil(fuseLeft) < lastTick) { lastTick = Math.ceil(fuseLeft); snd("fuse_tick"); }
        if (fuseLeft <= 0 && onGo) { var f = onGo; onGo = null; f(true); }
      }
    }
    cx.clearRect(0, 0, innerWidth, innerHeight); cx.globalCompositeOperation = "lighter";
    for (var j = arcs.length - 1; j >= 0; j--) {
      var A = arcs[j]; if (!paused) A.t += dt * 2.7;
      var t = Math.min(1, A.t), mx = (A.a.x + A.b.x) / 2 - (A.b.y - A.a.y) * 0.25, my = (A.a.y + A.b.y) / 2 - innerHeight * 0.08;
      for (var k = 0; k < 14; k++) {
        var u = Math.max(0, t - k * 0.018), x = (1 - u) * (1 - u) * A.a.x + 2 * (1 - u) * u * mx + u * u * A.b.x, y = (1 - u) * (1 - u) * A.a.y + 2 * (1 - u) * u * my + u * u * A.b.y;
        cx.fillStyle = A.c; cx.globalAlpha = (1 - k / 14) * 0.9; cx.beginPath(); cx.arc(x, y, (14 - k) * 0.9, 0, 6.283); cx.fill();
      }
      if (A.t >= 1) { arcs.splice(j, 1); A.done(); }
    }
    for (var q = parts.length - 1; q >= 0; q--) {
      var p = parts[q]; if (!paused) { p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.l -= 0.025; }
      if (p.l <= 0) { parts.splice(q, 1); continue; }
      cx.globalAlpha = p.l; cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r * p.l, 0, 6.283); cx.fill();
    }
    cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over";
    requestAnimationFrame(frame);
  }

  // ---------- drawing a turn ----------
  function drawTray() {
    var Tn = G.turn, spent = phase !== "input" && phase !== "deal", free = Tn && !spent ? R.free(G) : 0, n = Tn ? Tn.tokens : 0, s = Tn && !spent ? Tn.strike : G.lvl, lad = "";
    for (var k = 1; k <= R.MAX_LEVEL; k++) lad += '<i class="' + (k <= G.lvl ? "on" : "") + '"></i>';
    var h = '<div class="lab">Strike<b>' + s + ' each</b><div class="ladder" aria-label="Strike level ' + G.lvl + ' of ' + R.MAX_LEVEL + '">' + lad + "</div></div>";
    for (var i = 0; i < n; i++) h += '<div class="tok' + (i >= free ? " used" : "") + '">' + s + "</div>";
    tray.innerHTML = h;
    if (phase === "input") btn.textContent = free > 0 ? "Strike for " + free * s : "Hold the line";
  }
  function cardLabel(c) { return c.title + ". Happened in " + c.n + " of the last 10. If it hits, lose " + c.imp + "." + (c.sh ? " Shielded." : ""); }
  function drawCards() {
    row.innerHTML = ""; els = [];
    G.turn.cards.forEach(function (c, i) {
      var el = document.createElement("div"); el.className = "card in"; el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-pressed", "false"); el.setAttribute("aria-label", cardLabel(c));
      el.style.animationDelay = (i * 0.16) + "s";
      el.innerHTML = '<span class="key">' + (i + 1) + '</span><div class="art" style="background-image:' + img("risk-" + c.art) + '"></div><h3>' + c.title + "</h3>" +
        '<div class="rec">Happened in <b>' + c.n + '</b> of the last 10</div><div class="pips">' + pips(c.n) + "</div>" +
        '<div class="imp"><span>If it hits</span><b>-' + c.imp + "</b></div>" +
        '<div class="shield">' + SHIELD + '<span>SHIELDED</span></div><i class="res"></i><div class="call"></div>';
      el.addEventListener("click", function () { toggle(i); });
      row.appendChild(el); els.push(el);
    });
  }
  function toggle(i) {
    if (phase !== "input" || paused || !els[i]) return;
    var c = G.turn.cards[i];
    if (!R.toggle(G, i)) { again(tray, "shake"); snd("bad_call", { vol: 0.4 }); return; }
    els[i].classList.toggle("sh", c.sh); els[i].classList.remove("nudge"); els[i].setAttribute("aria-pressed", c.sh ? "true" : "false"); els[i].setAttribute("aria-label", cardLabel(c));
    if (c.sh) { burst(center(els[i]), 14, C.accentPale); snd("token_place"); } else snd("token_remove");
    drawTray();
  }
  function go() { if (phase === "input" && !paused && onGo) { var f = onGo; onGo = null; snd("ui_click"); f(false); } else if (phase === "post" && onGo) { var g = onGo; onGo = null; g(false); } }

  // ---------- one turn ----------
  async function playTurn() {
    var Tn = G.turn, k = Tn.cards.length, i;
    $("#h-turn").textContent = Tn.finale ? "Last stand " + G.finaleNo + (G.mode.type === "turns" ? " of " + G.mode.finale.turns : "") : "Turn " + G.turnNo + (G.mode.type === "turns" ? " of " + G.mode.plan.length : "");
    music(Tn.finale ? 5 : G.turnNo <= 2 ? 1 : G.turnNo <= 5 ? 2 : 3);
    phase = "deal"; btn.disabled = true; btn.textContent = "..."; hint.innerHTML = ""; fuse.hidden = true;
    drawCards(); drawTray();
    if (!Tn.finale) say(T.rivalName + " plays " + (k === 1 ? "a risk" : k + " risks"));
    for (i = 0; i < k; i++) { await wait(i === 0 ? 300 : 160); snd("card_slam", { vol: 0.9 }); shake(0.5); burst(center(els[i]), 10, C.accentPale); }
    await wait(250);
    els.forEach(function (el) { el.classList.remove("in"); el.style.animationDelay = ""; });

    if (Tn.guided) {
      var want = R.grade(Tn, G.life, G.mlife)[0];
      hint.innerHTML = want ? "This one hits <b>9 times in 10</b> and costs 8. <b>Tap it to shield it</b>, then press the button." : "This one <b>almost never happens</b>. Leave it alone and press the button to <b>strike " + T.rivalName + "</b> instead.";
      if (want) els[0].classList.add("nudge");
    } else if (G.turnNo <= 4 && !Tn.finale) hint.innerHTML = "Shield a risk only if it is likely to cost more than a strike is worth (<b>" + Tn.strike + "</b>). 1 damage = 1 life.";
    fuseLen = fuseLeft = Tn.fuse; lastTick = 9; fuse.hidden = !(fuseLen > 0 && opts.timer); fuseBar.style.width = "100%"; fuse.classList.remove("low");
    phase = "input"; btn.disabled = false; drawTray();
    var timedOut = await new Promise(function (res) { onGo = res; });

    phase = "resolving"; btn.disabled = true; hint.innerHTML = ""; fuse.hidden = true;
    els.forEach(function (el) { el.classList.remove("nudge"); });
    if (timedOut) { slam("Time!", true); snd("bad_call"); await wait(500); }
    var sLvl = G.lvl; R.resolve(G, timedOut);
    var evs = G.events.splice(0), rp = center($("#rival-port")), lp = center($("#lead-port")), struck = 0, e;
    for (i = 0; i < evs.length; i++) {
      e = evs[i];
      if (e.type === "strike") {
        var toks = tray.querySelectorAll(".tok:not(.used)"), from = toks.length ? center(toks[0]) : lp; if (toks[0]) toks[0].classList.add("used");
        snd("strike_launch"); await arc(from, rp, C.accentLight);
        snd("strike_impact", { duck: 0.5 }); setLife("#mlife", e.mlife); burst(rp, 40, C.accentPale); burst(rp, 20, C.accent); doFlash(C.accentLight, 0.35); shake(1); struck++;
        await wait(240);
      } else if (e.type === "flip") {
        if (struck) { slam("Strike!", true); struck = 0; await wait(450); }
        var el = els[e.i], res = el.querySelector(".res");
        el.classList.add("roll"); snd("flip_roll"); await wait(620); el.classList.remove("roll");
        if (!e.hit) { res.textContent = "Fizzled"; res.className = "res fiz show"; el.classList.add("fz"); burst(center(el), 18, "#9fb4c0"); snd("fizzle"); }
        else if (e.blocked) { res.textContent = "Blocked"; res.className = "res blk show"; el.classList.remove("sh"); burst(center(el), 50, C.accentPale); doFlash(C.accentPale, 0.3); shake(0.6); snd("blocked", { duck: 0.5 }); }
        else { res.textContent = "Hit -" + e.imp; res.className = "res hit show"; el.classList.add("ht"); await wait(100); await arc(center(el), lp, C.bad); setLife("#plife", e.life); burst(lp, 45, C.bad); doFlash("#ff2a1a", 0.4); shake(1.6); snd("hit", { duck: 0.4 }); }
        await wait(430);
      } else if (e.type === "calls") {
        if (struck) { slam("Strike!", true); struck = 0; await wait(450); }
        var anyBad = false;
        e.cards.forEach(function (c, idx) {
          var call = els[idx].querySelector(".call"), strike = Tn.strike; els[idx].classList.add("called");
          if (e.timedOut) { call.className = "call show na"; call.innerHTML = "Out of time<small>" + why(c, strike) + "</small>"; }
          else if (c.ok === null) { call.className = "call show na"; call.innerHTML = "Either way<small>A hit here would have ended it.</small>"; }
          else if (c.ok) { call.className = "call show ok"; call.innerHTML = praise() + "<small>" + (c.want === false && ev(c) > strike ? (Tn.finale ? "A strike finishes it." : "Others were worth more.") : why(c, strike)) + "</small>"; }
          else { anyBad = true; call.className = "call show no"; call.innerHTML = (c.want ? "Should have shielded" : "Not worth a token") + "<small>" + (c.want === false && ev(c) > strike ? (Tn.finale ? "A strike would have finished it." : "Another risk was worth the token more.") : why(c, strike)) + "</small>"; }
        });
        setScore();
        if (!e.timedOut) snd(e.clean ? "good_call" : "bad_call");
        await wait(350);
        if (!e.guided && !e.timedOut) slam(e.clean ? "Clean turn!" : "Rough call", true);
        if (e.lvl !== e.was) { await wait(650); snd(e.lvl > e.was ? "ladder_up" : "ladder_down"); slam("Strike " + (e.lvl > e.was ? "up" : "down") + ": " + e.lvl, true); drawTray(); }
        // read time: short after a clean turn, longer when there is a "why" to read. Any key skips.
        phase = "post"; btn.disabled = false; btn.textContent = "Next";
        var hold = e.guided ? 4500 : anyBad || e.timedOut ? 5000 : 1700, tm = { t: hold, res: null };
        await new Promise(function (res) { onGo = res; tm.res = function () { if (onGo === res) { onGo = null; res(); } }; timers.push(tm); });
        tm.t = 0; tm.res = function () {};
      }
    }
    btn.disabled = true;
  }

  // ---------- gamble pick ----------
  async function playPick() {
    var p = G.pick, what = p.kind === "heal" ? "Restore your life" : "Damage to " + T.rivalName, sure = $("#boon-sure"), chance = $("#boon-chance"), whyEl = $("#pick-why");
    phase = "pick"; row.innerHTML = ""; els = []; hint.innerHTML = ""; fuse.hidden = true; btn.disabled = true; $("#h-turn").textContent = "Pick one";
    $("#bs-amt").textContent = (p.kind === "heal" ? "+" : "-") + p.sure; $("#bs-what").textContent = what;
    $("#bc-odds").textContent = "Works " + p.n + " times in 10"; $("#bc-pips").innerHTML = pips(p.n);
    $("#bc-amt").textContent = (p.kind === "heal" ? "+" : "-") + p.big; $("#bc-what").textContent = what + ", or nothing";
    [sure, chance].forEach(function (b) { b.classList.remove("dim"); b.querySelector(".res").className = "res"; b.disabled = false; });
    whyEl.textContent = ""; whyEl.className = "";
    $("#pick").hidden = false; snd("boon_reveal"); sure.focus();
    var choice = await new Promise(function (res) { onPick = res; });
    onPick = null; sure.disabled = chance.disabled = true;
    var out = R.choose(G, choice), e = G.events.splice(0).pop(), mine = choice === "sure" ? sure : chance, other = choice === "sure" ? chance : sure, res = mine.querySelector(".res");
    other.classList.add("dim");
    if (choice === "chance") { snd("flip_roll"); await wait(620); }
    if (out.won) { res.textContent = (p.kind === "heal" ? "+" : "-") + out.amt; res.className = "res win show"; burst(center(mine), 40, C.accentPale); doFlash(C.accentPale, 0.25); snd(p.kind === "heal" ? "good_call" : "strike_impact"); }
    else { res.textContent = "Nothing"; res.className = "res fiz show"; snd("fizzle"); }
    setLife("#plife", G.life); setLife("#mlife", G.mlife); setScore();
    var evc = Math.round(p.n * p.big) / 10, line = "A sure " + p.sure + " against " + p.n + " in 10 of " + p.big + ", which is worth about " + evc + ".";
    whyEl.className = e.ok === null ? "" : e.ok ? "ok" : "no";
    whyEl.textContent = (e.ok === null ? "Either pick is fair when you are this low. " : e.ok ? praise() + " " : "The other one was the better bet. ") + line;
    phase = "post";
    var tm = { t: e.ok === false ? 5000 : 2600, res: null };
    await new Promise(function (r) { onGo = r; tm.res = function () { if (onGo === r) { onGo = null; r(); } }; timers.push(tm); });
    tm.t = 0; tm.res = function () {};
    $("#pick").hidden = true;
  }

  // ---------- finale intro, ending, results ----------
  async function finaleIntro(gained) {
    phase = "cut"; row.innerHTML = ""; els = []; hint.innerHTML = "";
    stage.classList.add("finale"); snd("finale_start", { duck: 0.3, duckFor: 1.5 }); doFlash("#cfeaff", 0.6); shake(2);
    slam("Last stand"); await wait(900);
    snd("murphy_laugh"); if (gained > 0) { setLife("#mlife", G.mlife); burst(center($("#rival-port")), 40, "#9fd8ff"); say(T.rivalName + " digs in: +" + gained); }
    await wait(900);
  }
  function label(d) { return d.kind === "unlucky" ? "Good call, bad break" : d.kind === "lucky" ? "Bad call, got lucky" : "Bad call"; }
  async function ending() {
    phase = "cut"; row.innerHTML = ""; hint.innerHTML = ""; fuse.hidden = true; btn.disabled = true; tray.innerHTML = "";
    try { FRAudio.musicStop(); } catch (e) {}
    if (G.win) { stage.classList.remove("finale"); stage.classList.add("won"); snd("victory"); slam(G.mlife <= 0 ? "Victory!" : "You outlast him!", G.mlife > 0); doFlash(C.accentPale, 0.6); shake(2); for (var i = 0; i < 5; i++) { burst({ x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight * (0.2 + Math.random() * 0.4) }, 40, i % 2 ? C.accentPale : C.accent); await wait(180); } }
    else { snd("defeat"); slam(G.life <= 0 ? "Out of luck" : T.rivalName + " holds on", true); doFlash("#ff2a1a", 0.5); shake(2); await wait(600); snd("murphy_laugh"); }
    await wait(1500);
    var rank = R.rank(G.score, G.right, G.graded); best = Math.max(best, G.score);
    $("#r-kicker").textContent = G.win ? (G.mlife <= 0 ? "Victory" : "Win on life") : "Defeat";
    $("#r-rank").textContent = rank.name; $("#r-clean").textContent = G.right + " of " + G.graded; $("#r-best").textContent = best.toLocaleString("en-US");
    $("#r-cap").textContent = rank.capped ? "Your score earned " + rank.earned + ". Rank is capped by how many decisions you called right, so luck alone cannot carry it." : "Rank comes from your score, capped by how many decisions you called right.";
    var list = $("#r-debrief"); list.innerHTML = "";
    R.debrief(G).forEach(function (d) { var li = document.createElement("li"); li.className = d.kind; li.innerHTML = "<b>" + label(d) + "</b>" + d.c.title + ": " + (d.c.sh ? "shielded" : "left open") + ", " + (d.c.hit ? "it hit" : "it fizzled") + ". " + why(d.c, d.c.strike); list.appendChild(li); });
    $("#results").hidden = false; phase = "results"; $("#b-again").focus();
    var shown = 0, target = G.score, el = $("#r-score");
    while (shown < target) { shown = Math.min(target, shown + Math.ceil(target / 40)); el.textContent = shown.toLocaleString("en-US"); await wait(25); }
    el.textContent = target.toLocaleString("en-US");
  }

  async function run() {
    G = R.newGame(LO_CARDS, Math.random, R.MODES[T.mode] || R.MODES[R.DEFAULT_MODE]);
    window.__lo.G = G;
    stage.classList.remove("finale", "won"); stage.classList.toggle("calm", !opts.flash);
    $("#landing").hidden = true; $("#results").hidden = true; $("#pick").hidden = true;
    $("#plife").textContent = G.life; $("#mlife").textContent = G.mlife; setScore(); drawTray();
    phase = "cut"; snd("turn_banner"); slam("Duel!"); await wait(1000);
    R.advance(G);
    while (G.state !== "over") {
      var pre = G.events.splice(0), fin = null;
      pre.forEach(function (e) { if (e.type === "finale") fin = e; });
      if (fin) await finaleIntro(fin.gained);
      if (G.state === "turn") await playTurn(); else if (G.state === "pick") await playPick();
      R.advance(G);
    }
    G.events.length = 0;
    await ending();
  }

  // ---------- input ----------
  function start() {
    if (phase !== "landing" && phase !== "results") return;
    opts.flash = $("#o-flash").checked; opts.timer = $("#o-timer").checked; phase = "cut";
    var boot; try { boot = FRAudio.init(); } catch (e) { boot = Promise.resolve(false); }
    boot.then(function () { try { FRAudio.musicStop(); FRAudio.musicStart(); FRAudio.setLevel(1); } catch (e) {} }, function () {}).then(run);
  }
  function setPaused(on) {
    if (phase === "landing" || phase === "results") return;
    paused = on; $("#paused").hidden = !on; try { FRAudio.pause(on); } catch (e) {}
    if (on) $("#b-resume").focus();
  }
  $("#b-start").addEventListener("click", start); $("#b-again").addEventListener("click", start);
  btn.addEventListener("click", go);
  $("#boon-sure").addEventListener("click", function () { if (onPick && !paused) onPick("sure"); });
  $("#boon-chance").addEventListener("click", function () { if (onPick && !paused) onPick("chance"); });
  $("#pick").addEventListener("click", function (e) { if (phase === "post" && !e.target.closest(".boon")) go(); });
  $("#b-pause").addEventListener("click", function () { setPaused(!paused); }); $("#b-resume").addEventListener("click", function () { setPaused(false); });
  $("#b-mute").addEventListener("click", function () { var m = true; try { m = !FRAudio.isMuted(); FRAudio.setMuted(m); } catch (e) {} this.setAttribute("aria-pressed", m ? "true" : "false"); this.setAttribute("aria-label", m ? "Sound off" : "Sound on"); });
  addEventListener("keydown", function (e) {
    if (e.repeat) return;
    var k = e.key;
    if (k === "p" || k === "P" || k === "Escape") { setPaused(!paused); return; }
    if (k === "m" || k === "M") { $("#b-mute").click(); return; }
    if (paused) return;
    if (phase === "pick" && onPick) { if (k === "1" || k === "ArrowLeft") onPick("sure"); else if (k === "2" || k === "ArrowRight") onPick("chance"); return; }
    if (k >= "1" && k <= "4") { toggle(+k - 1); return; }
    if (k === "Enter" || k === " ") {
      var at = els.indexOf(document.activeElement);
      if (at >= 0 && phase === "input" && k === " ") { e.preventDefault(); toggle(at); return; }   // Space on a focused card shields it
      if (phase === "landing" || phase === "results") return;   // the focused button handles it
      e.preventDefault(); go();
    }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden && !paused) setPaused(true); });

  window.__lo = { G: null, R: R, opts: opts, phase: function () { return phase; }, go: go, toggle: toggle, pick: function (c) { if (onPick) onPick(c); }, skipFuse: function () { fuseLeft = 9999; } };
  requestAnimationFrame(frame);
  $("#b-start").focus();
})();
