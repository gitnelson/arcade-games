// Long Odds screen. The rules live in rules.js; this file draws them, plays sound and takes input.
// One async function (run) walks the duel from start to finish. Every wait goes through wait(), which
// stops counting while the game is paused.
(function () {
  "use strict";
  var R = LORules, T = LO_THEME, ART = LO_ART;
  var $ = function (s) { return document.querySelector(s); };
  var stage = $("#stage"), row = $("#row"), tray = $("#tray"), btn = $("#btn"), hint = $("#hint"), fuse = $("#fuse"), fuseBar = $("#fuse i");
  var word = $("#word"), banner = $("#banner"), flash = $("#flash"), cv = $("#fx"), cx = cv.getContext("2d"), bank = $("#bank");
  var G = null, phase = "landing", paused = false, opts = { flash: true, timer: true }, best = 0;
  var timers = [], parts = [], arcs = [], fuseLeft = 0, fuseLen = 0, lastTick = 9, onGo = null, onPick = null, last = 0;
  var riskEls = [], handEls = [], chips = [], back = {}, sel = -1, step = "move", skip = null, want = null, guide = null, ugKind = null, standOn = false, shownLife = 0, shownRes = 0;
  var TIERS = ["Iron", "Bronze", "Silver", "Gold", "Ember"], KEYS = ["A", "S", "D"], C = T.colors;
  var SHIELD = '<svg viewBox="0 0 100 116" aria-hidden="true"><defs><linearGradient id="shg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d0" stop-opacity=".95"/><stop offset="1" stop-color="#fd7a18" stop-opacity=".55"/></linearGradient></defs><path d="M50 4 L94 20 V58 C94 86 74 104 50 112 C26 104 6 86 6 58 V20 Z" fill="url(#shg)" stroke="#fff" stroke-width="4"/><path d="M50 18 L80 29 V58 C80 78 66 91 50 97 C34 91 20 78 20 58 V29 Z" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/></svg>';

  // ---------- setup ----------
  var css = document.documentElement.style;
  css.setProperty("--accent", C.accent); css.setProperty("--amber", C.accentLight); css.setProperty("--pale", C.accentPale); css.setProperty("--dark", C.accentDark);
  css.setProperty("--gold", C.gold); css.setProperty("--rival", C.rival); css.setProperty("--good", C.good); css.setProperty("--bad", C.bad); css.setProperty("--ink", C.ink); css.setProperty("--text", C.text);
  function img(name) { return ART[name] ? "url(" + ART[name] + ")" : "none"; }
  css.setProperty("--img-board", img("board")); css.setProperty("--img-rival", img("murphy")); css.setProperty("--img-rival-attack", img("murphy-attack"));
  css.setProperty("--img-rival-beaten", img("murphy-beaten")); css.setProperty("--img-lead", img("lead"));
  document.title = T.title; $("#title").textContent = T.title; $("#l-title").textContent = T.title;
  $("#rival-name").textContent = T.rivalName; $("#rival-tag").textContent = T.rivalTag; $("#l-rivalname").textContent = T.rivalName; $("#lead-name").textContent = T.playerName;
  if (T.logo) { $("#logo").src = T.logo; $("#logo").hidden = false; }
  var calm = false; try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  opts.flash = !calm; opts.timer = T.timerOn !== false;
  $("#o-flash").checked = opts.flash; $("#o-timer").checked = opts.timer;

  function fit() {
    stage.classList.toggle("tall", innerHeight > innerWidth * 1.15);
    var r = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * r; cv.height = innerHeight * r; cx.setTransform(r, 0, 0, r, 0, 0);
  }
  addEventListener("resize", fit); fit();
  hint.addEventListener("animationend", function () { hint.classList.remove("wrong"); });

  // ---------- sound (always optional) ----------
  function snd(name, o) { try { FRAudio.play(name, o); } catch (e) {} }
  function music(level) { try { FRAudio.setLevel(level); } catch (e) {} }

  // ---------- small helpers ----------
  function wait(ms) { return new Promise(function (res) { timers.push({ t: ms, res: res }); }); }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function again(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function shake(k) { if (!opts.flash) return; stage.style.animationDuration = (0.25 + 0.15 * k) + "s"; again(stage, "shake"); }
  function doFlash(col, a) { if (!opts.flash) return; flash.style.background = col; flash.style.transition = "none"; flash.style.opacity = a; requestAnimationFrame(function () { flash.style.transition = "opacity .35s"; flash.style.opacity = 0; }); }
  function slam(text, small, hold) { word.textContent = text; word.classList.toggle("sm", !!small); word.classList.toggle("hold", !!hold); again(word, "show"); }
  function say(text) { banner.textContent = text; again(banner, "show"); }
  function burst(p, n, col) { if (!opts.flash) n = Math.ceil(n / 4); for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, s = 2 + Math.random() * 7; parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, l: 1, c: col, r: 2 + Math.random() * 4 }); } }
  function arc(a, b, col) { return new Promise(function (res) { arcs.push({ a: a, b: b, t: 0, c: col, done: res }); }); }
  function setLife(id, v) { var el = $(id); if (el.textContent !== String(v)) { el.textContent = v; again(el, "bump"); } }
  function setScore() { $("#h-score").textContent = G.score.toLocaleString("en-US"); }
  // The last-stand reserve bar under his life. n = null hides it; live = he is on the floor, so hits now drain it.
  function setReserve(n, live) {
    bank.classList.remove("shatter");
    if (n === null) { bank.hidden = true; return; }
    bank.hidden = false; bank.classList.toggle("live", !!live);
    $("#bank-n").textContent = n; $("#bank i").style.width = Math.max(0, Math.min(1, n / R.LAST_STAND)) * 100 + "%";
    bank.setAttribute("aria-label", "Last stand reserve: " + n + " of " + R.LAST_STAND);
  }
  // The big badge under his portrait shows his life; once he is on the floor before the finale it shows the last-stand reserve instead.
  function labelMl() { var el = $("#mlife"); el.setAttribute("aria-label", (standOn ? "Last stand reserve, " : "Life, ") + el.textContent + (standOn ? " left" : "")); }
  function setStandStyle(on) { standOn = !!on; $("#mlife").classList.toggle("stand", standOn); }
  function paintRival(fin) {
    var res = R.reserve(G), stand = !fin && G.mlife <= R.FLOOR;
    shownLife = G.mlife; shownRes = res; setStandStyle(stand); $("#mlife").textContent = stand ? res : G.mlife; labelMl();
    if (fin) setReserve(null); else setReserve(res, stand);
  }
  // Life has just reached the floor: the badge cracks and becomes the last-stand number.
  async function crackToStand(n) {
    var el = $("#mlife"); again(el, "crack"); snd("turn_banner"); burst(center(el), 30, "#c79bff"); doFlash("#c79bff", 0.3); shake(1.2);
    await wait(450); el.classList.remove("crack"); setStandStyle(true); el.textContent = n; again(el, "bump"); labelMl(); setReserve(n, true); if (stage.classList.contains("tall")) hint.innerHTML = "<b>Last stand</b>"; else say("Last stand");
    await wait(550);
  }
  function praise() { return T.praiseOn ? T.praise[Math.floor(Math.random() * T.praise.length)] : "Right call"; }
  function pips(n) { var h = ""; for (var k = 0; k < 10; k++) h += '<i class="pip' + (k < n ? " on" : "") + '"></i>'; return h; }
  function fmt(x) { return String(Math.round(x * 10) / 10); }
  function xy(p, r) { return "translate(" + (p.x - r.width / 2) + "px," + (p.y - r.height / 2) + "px)"; }
  function tierName() { return TIERS[G.lvl - 1]; }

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

  // ---------- cards ----------
  function drawTier() {
    var h = ""; for (var k = 1; k <= R.MAX_LEVEL; k++) h += '<i class="pip' + (k <= G.lvl ? " on" : "") + '"></i>';
    $("#tier-pips").innerHTML = h; $("#tier-name").textContent = tierName();
    $("#tier").setAttribute("aria-label", "Deck tier " + G.lvl + " of " + R.MAX_LEVEL + ", " + tierName());
  }
  function riskLabel(c) { return c.title + ". Happened in " + c.n + " of the last 10. If it hits, lose " + c.imp + "." + (c.by !== null ? " Blocked by " + G.turn.hand[c.by].title + "." : ""); }
  function moveLabel(c) { return c.title + ". " + (c.n ? "Long shot, lands " + c.n + " of 10, for " + c.pow : "Sure attack " + c.pow) + "." + (c.drafted ? " Drafted card." : "") + (c.on !== null ? " Blocking risk " + (c.on + 1) + "." : ""); }
  function moveHTML(c, key, showWorth) {
    var mid = c.n ? '<span class="lands">Lands <b>' + c.n + '</b> of 10</span><div class="pips">' + pips(c.n) + '</div><div class="forrow"><span class="lab">for</span><span class="pow">' + c.pow + "</span></div>"
      : '<span class="lab">Attack</span><span class="pow">' + c.pow + "</span>";
    return (key ? '<span class="key">' + key + "</span>" : "") + (c.drafted ? '<i class="dtag">Drafted</i>' : "") + '<div class="art" style="background-image:' + img("move-" + c.art) + '"></div><h4>' + c.title + '</h4><div class="body">' + mid + "</div>" +
      (showWorth ? '<div class="worth hid">Worth <b>' + fmt(c.worth) + "</b></div>" : "") + '<i class="res"></i><div class="call"></div>';
  }
  function drawTurn() {
    var Tn = G.turn, quiz = Tn.guided && Tn.chance;
    row.innerHTML = ""; tray.innerHTML = ""; riskEls = []; handEls = []; chips = []; back = {}; sel = -1; step = "move";
    stage.classList.toggle("k4", Tn.cards.length === 4);
    Tn.cards.forEach(function (c, i) {
      var el = document.createElement("div"); el.className = "card in"; el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", riskLabel(c));
      el.style.animationDelay = (i * 0.16) + "s";
      el.innerHTML = '<span class="key">' + (i + 1) + '</span><div class="art" style="background-image:' + img("risk-" + c.art) + '"></div><h3>' + c.title + "</h3>" +
        '<div class="rec">Happened in <b>' + c.n + '</b> of the last 10</div><div class="pips">' + pips(c.n) + "</div>" +
        '<div class="imp"><span>If it hits</span><b>-' + c.imp + "</b></div>" +
        '<div class="shield">' + SHIELD + '<span>COVERED</span></div><i class="res"></i><div class="call"></div>';
      el.addEventListener("click", function () { onRisk(i); });
      row.appendChild(el); riskEls.push(el);
    });
    Tn.hand.forEach(function (c, i) {
      var el = document.createElement("div"); el.className = "mcard t" + Tn.tier + (c.n ? " long" : "") + (c.drafted ? " gild" : "") + " in"; el.tabIndex = 0; el.setAttribute("role", "button");
      el.style.animationDelay = (0.5 + i * 0.12) + "s";
      el.innerHTML = moveHTML(c, KEYS[i], quiz);
      el.addEventListener("click", function () { onHand(i); });
      tray.appendChild(el); handEls.push(el);
    });
  }
  function atkLabel() {
    var sure = 0, shots = [], out = [];
    G.turn.hand.forEach(function (c) { if (c.on !== null) return; if (c.n) shots.push(c); else sure += c.pow; });
    if (!sure && !shots.length) return "Hold the line";
    if (sure) out.push("Attack for " + sure);
    shots.forEach(function (c) { out.push((out.length ? "" : "Attack with ") + '<span style="white-space:nowrap">a ' + c.n + "-in-10 shot at " + c.pow + "</span>"); });
    return out.join(" + ");
  }
  // The turn's right setup, for the guided turns: every card in the role the rules want.
  function okSetup() {
    if (!want || !want.cards[0] && !want.risks[0]) return true;   // guided turns come back ungraded but carry the taught roles
    var Tn = G.turn, i;
    for (i = 0; i < Tn.hand.length; i++) if ((want.cards[i] === "block") !== (Tn.hand[i].on !== null)) return false;
    for (i = 0; i < Tn.cards.length; i++) if (want.risks[i] !== (Tn.cards[i].by !== null)) return false;
    return true;
  }
  // Everything on screen is drawn from G.turn, so any rules call is followed by refresh().
  function refresh() {
    var Tn = G.turn; if (!Tn) return;
    var live = phase === "input" && step === "move";
    handEls.forEach(function (el, i) {
      var c = Tn.hand[i]; el.classList.toggle("sel", sel === i); el.classList.toggle("away", c.on !== null || !!back[i]);
      el.classList.remove("nudge"); el.setAttribute("aria-label", moveLabel(c));
    });
    riskEls.forEach(function (el, r) {
      el.classList.toggle("tgt", live && sel >= 0); el.classList.toggle("sh", Tn.cards[r].by !== null); el.setAttribute("aria-label", riskLabel(Tn.cards[r]));
    });
    chips.forEach(function (ch) { if (ch) ch.classList.remove("nudge"); });
    if (phase !== "input") return;
    if (step !== "move") {
      btn.disabled = true; btn.className = "cta"; btn.textContent = step === "ask" ? "Pick a card" : "Compare the cards";
      if (step === "ask") handEls.forEach(function (el) { el.classList.add("nudge"); });
      return;
    }
    btn.disabled = false; btn.innerHTML = atkLabel(); if (ugKind) hint.innerHTML = ugHint();
    var ok = okSetup(); btn.classList.toggle("dim", Tn.guided && !ok);
    if (!Tn.guided) return;
    hint.innerHTML = ok ? guide.ready : sel >= 0 ? guide.hint + " <b>Now tap the risk.</b>" : guide.hint;
    if (ok) return;
    Tn.hand.forEach(function (c, i) {
      if (want.cards[i] === "block" && c.on === null && sel !== i) handEls[i].classList.add("nudge");
      else if (want.cards[i] === "attack" && c.on !== null && chips[c.on]) chips[c.on].classList.add("nudge");
    });
  }

  // ---------- guided turns ----------
  function guideFor(Tn) {
    var n = G.turnNo, c0 = Tn.cards[0], h = Tn.hand, g = {}, a = h[0], lo, sure, strong;
    if (n === 1) {
      g.hint = "This risk hits <b>" + c0.n + " times in 10</b> and costs <b>" + c0.imp + "</b>. Your " + a.title + " is only worth <b>" + a.pow + "</b> as an attack. Tap <b>" + a.title + "</b>, then tap the risk to block it. A block always works.";
      g.ready = a.title + " now blocks the risk. Press the button.";
      g.after = "Blocked. The risk hits " + c0.n + " times in 10 and would have cost " + c0.imp + ", and " + a.title + " was only worth " + a.pow + " as an attack. That is a good trade.";
    } else if (n === 2) {
      g.hint = "This almost never happens: <b>" + c0.n + " time in 10</b>. Leave your card in hand and press the button to <b>attack " + T.rivalName + "</b>. Cards left in hand attack.";
      g.ready = "Nothing is blocked, so " + a.title + " attacks. Press the button.";
      g.after = c0.title + " fizzled, and your " + a.title + " hit " + T.rivalName + " for " + a.pow + ". When a risk is unlikely, keep the card for attacking.";
    } else {
      lo = h[0].n ? h[0] : h[1]; sure = h[0].n ? h[1] : h[0]; strong = h[0].worth > h[1].worth ? 0 : 1;
      g.strong = strong;
      g.ask = "Which of your two cards hits harder on average? <b>Tap it.</b>";
      g.l1 = lo.worth < sure.worth ? lo.title + " says " + lo.pow + ", but it lands only " + lo.n + " times in 10. That is about " + fmt(lo.worth) + " a turn. " + sure.title + " is a sure " + sure.pow + "."
        : "Same card, better odds. Landing " + lo.n + " times in 10, " + lo.title + " is worth about " + fmt(lo.worth) + " a turn. " + sure.title + " is a sure " + sure.pow + ".";
      g.hint = "Any move covers a risk completely. Its odds only matter when you attack. So block with the <b>weaker</b> card and attack with the <b>stronger</b> one.";
      g.bad = "Block with the <b>WEAKER</b> attack. Keep the stronger one in your hand.";
      g.ready = h[1 - strong].title + " covers the risk. " + h[strong].title + " will attack. Press the button.";
      g.after = n === 3 ? "A big number with long odds made a better shield than a sword." : "Same card, better odds, opposite job.";
      return g;
    }
    g.bad = g.hint;
    return g;
  }
  function skipNow() { if (skip) { var f = skip; skip = null; f(); } }
  async function countUp(b, w) { for (var k = 1; k <= 12; k++) { b.textContent = fmt(w * k / 12); await wait(35); } }
  async function answer(i) {
    var Tn = G.turn, right = i === guide.strong, skipP = new Promise(function (res) { skip = res; });
    step = "reveal"; sel = -1; refresh();
    hint.innerHTML = (right ? "" : "Not this time. ") + guide.l1;
    Tn.hand.forEach(function (c, j) {
      var el = handEls[j], w = el.querySelector(".worth"), rb = document.createElement("i");
      w.classList.remove("hid"); countUp(w.querySelector("b"), c.worth);
      rb.className = "rib " + (j === guide.strong ? "up" : "dn"); rb.innerHTML = (j === guide.strong ? "Stronger" : "Weaker") + "<br>attack"; el.appendChild(rb);
      if (j === guide.strong) burst(center(el), 34, C.accentPale);
    });
    if (right) { slam(praise(), true); doFlash(C.accentPale, 0.2); snd("good_call"); } else { again(handEls[i], "nope"); snd("bad_call", { vol: 0.5 }); }
    await Promise.race([wait(3200), skipP]);
    skip = null; step = "move"; refresh();
  }

  // ---------- picking and docking ----------
  function mkChip(h, mode) {
    var c = G.turn.hand[h], el = document.createElement("div"), lab = mode === "block" ? "Blocks" : c.n ? c.n + " in 10 for " + c.pow : "Attack " + c.pow;
    el.className = "chip t" + G.turn.tier; el._h = h;
    el.innerHTML = '<div class="cart" style="background-image:' + img("move-" + c.art) + '"></div><div class="ct"><b>' + c.title + "</b><span>" + lab + "</span></div>";
    return el;
  }
  function fly(a, b, h, done) {
    var f = mkChip(h, "block"), r;
    f.className += " fly"; stage.appendChild(f); r = f.getBoundingClientRect();
    f.style.transform = xy(a, r) + " scale(1.5)"; void f.offsetWidth; f.style.transform = xy(b, r) + " scale(1)";
    wait(320).then(function () { f.remove(); done(); });
  }
  function flyBack(chip, h) {
    var a = center(chip); chip.remove(); back[h] = true; refresh();
    fly(a, center(handEls[h]), h, function () { back[h] = false; if (phase === "input" || phase === "deal") refresh(); });
  }
  // Sends hand card h to risk r, or back to the hand when r is null. The rules decide; this follows.
  function assign(h, r) {
    if (phase !== "input" || paused || step !== "move" || !G.turn.hand[h]) return false;
    var Tn = G.turn, prev = Tn.hand[h].on, bumped = r !== null && Tn.cards[r] ? Tn.cards[r].by : null, old = chips.slice(), src = prev !== null ? old[prev] : null, from = center(src || handEls[h]);
    if (prev === r || !R.assign(G, h, r)) return false;
    if (prev !== null) { if (r === null && src) flyBack(src, h); else if (src) src.remove(); chips[prev] = null; }
    if (r !== null) {
      if (old[r]) { if (bumped !== null && bumped !== h) flyBack(old[r], bumped); else old[r].remove(); }
      var chip = mkChip(h, "block"); chip.style.visibility = "hidden"; chip.setAttribute("role", "button"); chip.setAttribute("aria-label", "Blocking with " + Tn.hand[h].title + ". Tap to send back.");
      chip.addEventListener("click", function (e) { e.stopPropagation(); assign(chip._h, null); });
      riskEls[r].appendChild(chip); chips[r] = chip;
      fly(from, center(chip), h, function () { chip.style.visibility = ""; burst(center(chip), 16, C.accentPale); });
      snd("token_place");
    } else snd("token_remove");
    sel = -1; refresh();
    return true;
  }
  function onHand(i) {
    if (phase !== "input" || paused || !handEls[i]) return;
    if (step === "ask") { answer(i); return; }
    if (step === "reveal") { skipNow(); return; }
    if (G.turn.hand[i].on !== null) return;
    sel = sel === i ? -1 : i; snd("ui_click", { vol: 0.4 }); refresh();
  }
  function onRisk(r) {
    if (phase !== "input" || paused || !riskEls[r]) return;
    if (step === "reveal") { skipNow(); return; }
    if (step === "ask") return;
    if (sel < 0) {
      if (chips[r]) { again(chips[r], "nudge"); return; }
      hint.innerHTML = G.turn.guided ? guide.hint : "Tap a card in your hand first, then tap the risk you want it to block."; again(hint, "wrong"); return;
    }
    assign(sel, r);
  }
  function go() {
    if (phase === "input" && !paused && onGo) {
      if (step === "reveal") { skipNow(); return; }
      if (step === "ask") return;
      if (G.turn.guided && !okSetup()) { hint.innerHTML = guide.bad; again(hint, "wrong"); snd("bad_call", { vol: 0.4 }); return; }
      var f = onGo; onGo = null; snd("ui_click"); f(false);
    } else if (phase === "post" && onGo) { var g = onGo; onGo = null; g(false); }
  }

  // ---------- the calls, in words ----------
  function riskCall(c, k) {
    var line = "About " + fmt(R.ev(c)) + " a turn";
    if (k.finish) return c.ok ? { ok: true, head: praise(), why: "Your attacks finish him first." } : { ok: false, head: "Should have attacked", why: "Your attacks finish him first." };
    if (c.ok) return { ok: true, head: praise(), why: c.want ? line + ". More than your cheapest card (" + fmt(k.minW) + ")." : k.nextT ? line + ". Less than a spare card (" + fmt(k.nextW) + ")." : "The weakest risk, and every card was busy." };
    if (c.want) return { ok: false, head: "Should have blocked", why: line + ". More than your cheapest card (" + fmt(k.minW) + ")." };
    return { ok: false, head: "Not worth a card", why: line + ". Your card hits for " + fmt(k.hand[c.by].worth) + " instead." };
  }
  function moveCall(c, k) {
    var w = fmt(c.worth);
    if (k.finish) return c.ok ? { ok: true, head: praise(), why: "Attacks finish the duel." } : { ok: false, head: "Should have attacked", why: "Attacks finish the duel." };
    if (c.ok) return c.want === "attack" ? { ok: true, head: praise(), why: c.n ? "Worth " + w + ". " + (c.landed ? "It landed." : "It whiffed: bad luck.") : "Worth " + w + " attacking." } : { ok: true, head: praise(), why: "Worth only " + w + ", so it blocks." };
    if (c.want === "attack") return k.cards[c.on] && k.cards[c.on].want ? { ok: false, head: "Right risk, wrong card", why: "Spend your cheapest card." } : { ok: false, head: "Should have attacked", why: "Worth " + w + ". That risk was not worth it." };
    return c.on === null ? { ok: false, head: "Should have blocked", why: "Worth only " + w + ". A risk costs more." } : { ok: false, head: "Wrong risk", why: "Block the costliest risk." };
  }
  function putCall(el, o) {
    var call = el.querySelector(".call"); el.classList.add("called");
    call.className = "call show " + (o.ok === null ? "na" : o.ok ? "ok" : "no"); call.innerHTML = '<span class="st">' + o.head + "</span><small>" + o.why + "</small>";
  }
  // The warning for a turn the rules do not grade. The danger is shown in numbers and follows the risks left unblocked right now.
  function ugHint() {
    var open = 0; G.turn.cards.forEach(function (c) { if (c.by === null) open += c.imp; });
    var lose = "up to " + open + " of your " + G.life + " life";
    if (open === 0) {
      var atk = 0, ls = false; G.turn.hand.forEach(function (c) { if (c.on === null) { atk++; if (c.n) ls = true; } });
      if (ugKind === "finale-longshot" || ugKind === "knockout-longshot") return ls ? "If your long shot lands, he is out. Every risk is covered. Your call. This turn is not scored." : atk ? "Every risk is covered. This turn is not scored." : "Every risk is covered, and nothing is attacking. This turn is not scored.";
      return "Every risk is covered. This turn is not scored.";
    }
    if (ugKind === "finale-longshot" || ugKind === "knockout-longshot") return "If your long shot lands, he is out. If it misses, open risks could cost " + lose + ". Your call. This turn is not scored.";
    return "One hit here could end it. Leave risks open and you could lose " + lose + ". This turn is not scored.";
  }
  function ugAfter() { return ugKind === "finale-longshot" || ugKind === "knockout-longshot" ? "A landing could have knocked him out, so this turn was not scored." : "One hit could have ended the duel, so this turn was not scored."; }

  // ---------- one turn ----------
  async function doAttack(e) {
    if (stage.classList.contains("won")) return;   // he is already out: later attacks of the same turn are not played
    var el = handEls[e.i], rp = center($("#rival-port")), a = center(el), f = mkChip(e.i, "atk"), r, mid = { x: innerWidth * 0.5, y: innerHeight * 0.46 };
    f.className += " fly" + (e.chance ? " big" : ""); f.style.visibility = "hidden"; stage.appendChild(f); r = f.getBoundingClientRect();
    f.style.visibility = ""; f.style.transition = "none"; f.style.transform = xy(a, r) + " scale(.8)"; el.classList.add("away"); void f.offsetWidth; f.style.transition = "";
    snd("strike_launch");
    if (e.chance) {
      f.style.transform = xy(mid, r) + " scale(1.4)"; await wait(360);
      f.classList.add("spin"); snd("flip_roll"); await wait(780); f.classList.remove("spin");
      var rs = document.createElement("i"); rs.className = "res show " + (e.landed ? "win" : "fiz"); rs.textContent = e.landed ? "Lands" : "Whiffs"; f.appendChild(rs);
      if (!e.landed) { burst(mid, 24, "#9fb4c0"); snd("fizzle"); await wait(850); f.classList.add("fade"); await wait(320); f.remove(); return; }
      burst(mid, 30, C.accentPale); await wait(650);
    }
    f.style.transform = xy(rp, r) + " scale(.9)"; await wait(340); f.remove();
    var fin = G.turn.finale, bp = center(bank);
    snd("strike_impact", { duck: 0.5 }); burst(rp, 40, C.accentPale); burst(rp, 20, C.accent); doFlash(C.accentLight, 0.35); shake(1);
    if (fin) { setLife("#mlife", e.mlife); shownLife = e.mlife; labelMl(); slam("-" + e.dmg, true); await wait(520); return; }
    // before the finale a hit takes life down to the floor, then (the badge having flipped) the reserve
    var lifePart = standOn ? 0 : Math.max(0, shownLife - e.mlife), rest = e.dmg - lifePart;
    if (lifePart > 0) { setLife("#mlife", e.mlife); shownLife = e.mlife; labelMl(); slam("-" + lifePart, true); await wait(e.mlife <= R.FLOOR ? 500 : 520); }
    if (!standOn && e.mlife <= R.FLOOR) await crackToStand(shownRes);
    if (rest > 0) { setLife("#mlife", e.reserve); shownRes = e.reserve; labelMl(); setReserve(e.reserve, true); again(bank, "bump2"); burst(bp, 24, "#c79bff"); if (lifePart > 0) { snd("strike_impact", { duck: 0.5 }); doFlash(C.accentLight, 0.25); } slam("-" + rest, true); }
    if (e.reserve <= 0) await earlyKnockout(bp, rp);
    else await wait(520);
  }
  // The reserve is empty before the finale: the duel ends on this attack.
  async function earlyKnockout(bp, rp) {
    await wait(350);
    stage.classList.remove("finale"); stage.classList.add("won"); bank.classList.add("shatter");
    setLife("#mlife", 0); snd("victory"); slam("Early knockout!", false, true); doFlash("#ffffff", 0.8); shake(2.5);
    burst(bp, 60, "#7fd0ff"); burst(rp, 70, C.accentPale); burst(rp, 40, C.accent);
    await wait(1100); burst({ x: innerWidth / 2, y: innerHeight * 0.3 }, 60, C.accentPale); await wait(800);
  }
  async function doFlip(e) {
    var el = riskEls[e.i], res = el.querySelector(".res"), chip = chips[e.i], lp = center($("#lead-port"));
    el.classList.add("roll"); snd("flip_roll"); await wait(620); el.classList.remove("roll");
    if (!e.hit) {
      res.textContent = "Fizzled"; res.className = "res fiz show"; el.classList.add("fz"); el.classList.remove("sh"); burst(center(el), 18, "#9fb4c0"); snd("fizzle");
      if (chip) chip.classList.add("spent");
    } else if (e.blocked && chip) {
      el.classList.add("lunge"); chip.classList.add("lunge"); await wait(270);
      var mp = { x: (center(el).x + center(chip).x) / 2, y: (center(el).y + center(chip).y) / 2 + 30 };
      burst(mp, 70, C.accentPale); burst(mp, 30, C.accent); doFlash(C.accentPale, 0.45); shake(1.4); slam("Blocked!", true); snd("blocked", { duck: 0.5 });
      res.textContent = "Blocked"; res.className = "res blk show"; el.classList.remove("sh"); chip.classList.add("spent");
      await wait(260); el.classList.remove("lunge");
    } else {
      res.textContent = "Hit -" + e.imp; res.className = "res hit show"; el.classList.add("ht"); await wait(100);
      await arc(center(el), lp, C.bad); setLife("#plife", e.life); burst(lp, 45, C.bad); doFlash("#ff2a1a", 0.4); shake(1.6); slam("-" + e.imp, true); snd("hit", { duck: 0.4 });
    }
    await wait(600);
  }
  async function doCalls(e, Tn, pre) {
    hint.innerHTML = "";
    var anyBad = false, k = { hand: e.hand, cards: e.cards, minW: 99, nextT: "", nextW: 99, finish: false }, sure = 0;
    chips.forEach(function (ch) { if (ch) ch.remove(); }); chips = [];
    e.hand.forEach(function (c, i) {
      if (!c.n) sure += c.pow;
      if (c.worth < k.minW) k.minW = c.worth;
      if (c.want === "attack" && c.worth < k.nextW) { k.nextW = c.worth; k.nextT = c.title; }
      handEls[i].classList.remove("away", "sel", "nudge");
    });
    k.finish = sure >= pre.ko;
    riskEls.forEach(function (el) { el.classList.remove("tgt", "sh"); });
    if (e.guided) hint.innerHTML = guide.after;
    else if (!e.graded) { slam("Not graded", true); hint.classList.remove("alert"); hint.innerHTML = ugAfter(); snd("ui_click", { vol: 0.5 }); }
    else {
      e.cards.forEach(function (c, i) { var o = riskCall(c, k); if (!o.ok) anyBad = true; putCall(riskEls[i], o); });
      e.hand.forEach(function (c, i) { var o = moveCall(c, k); if (!o.ok) anyBad = true; putCall(handEls[i], o); });
      if (e.timedOut) hint.innerHTML = "Out of time: no credit for this turn.";
      else snd(e.clean ? "good_call" : "bad_call");
    }
    setScore();
    await wait(350);
    if (!e.guided && e.graded && !e.timedOut) slam(e.clean ? "Clean turn!" : "Rough call", true);
    if (e.lvl !== e.was) { await wait(650); snd(e.lvl > e.was ? "ladder_up" : "ladder_down"); slam("Deck " + (e.lvl > e.was ? "up" : "down") + ": " + tierName(), true); drawTier(); }
    // read time: short after a clean turn, longer when there is a "why" to read. Any key skips.
    phase = "post"; btn.disabled = false; btn.className = "cta"; btn.textContent = "Next";
    var hold = e.guided ? 7000 : anyBad || e.timedOut || !e.graded ? 5000 : 1900, tm = { t: hold, res: null };
    await new Promise(function (res) { onGo = res; tm.res = function () { if (onGo === res) { onGo = null; res(); } }; timers.push(tm); });
    tm.t = 0; tm.res = function () {};
  }
  async function playTurn() {
    var Tn = G.turn, k = Tn.cards.length, i;
    $("#h-turn").textContent = Tn.finale ? "Last stand " + G.finaleNo + (G.mode.type === "turns" ? " of " + G.mode.finale.turns : "") : "Turn " + G.turnNo + (G.mode.type === "turns" ? " of " + G.mode.plan.length : "");
    music(Tn.finale ? 5 : G.turnNo <= 3 ? 1 : G.turnNo <= 7 ? 2 : 3);
    banner.classList.remove("low");
    phase = "deal"; btn.disabled = true; btn.className = "cta"; btn.textContent = "..."; hint.innerHTML = ""; fuse.hidden = true;
    want = R.grade(Tn, G.life, G.mlife, G.banked); guide = Tn.guided ? guideFor(Tn) : null; ugKind = !Tn.guided && !want.graded ? want.reason : null;
    drawTurn(); drawTier(); paintRival(Tn.finale);
    if (!Tn.finale) say(T.rivalName + " plays " + (k === 1 ? "a risk" : k + " risks"));
    for (i = 0; i < k; i++) { await wait(i === 0 ? 300 : 160); snd("card_deal_light", { vol: 0.9 }); shake(0.5); burst(center(riskEls[i]), 10, C.accentPale); }
    await wait(150); snd("card_deal_light", { vol: 0.5 }); await wait(550);
    riskEls.concat(handEls).forEach(function (el) { el.classList.remove("in"); el.style.animationDelay = ""; });

    fuseLen = fuseLeft = Tn.fuse; lastTick = 9; fuse.hidden = !(fuseLen > 0 && opts.timer); fuseBar.style.width = "100%"; fuse.classList.remove("low");
    hint.classList.toggle("alert", !!ugKind);
    if (ugKind) hint.innerHTML = ugHint();
    else if (!Tn.guided && !Tn.finale && G.turnNo <= 7) hint.innerHTML = "Block a risk only if it is likely to cost more than the card you spend is worth.";
    step = Tn.guided && Tn.chance ? "ask" : "move"; phase = "input";
    if (step === "ask") hint.innerHTML = guide.ask;
    refresh();
    var timedOut = await new Promise(function (res) { onGo = res; });

    phase = "resolving"; btn.disabled = true; hint.innerHTML = ""; hint.classList.remove("alert"); fuse.hidden = true; sel = -1; step = "move"; skip = null;
    riskEls.forEach(function (el) { el.classList.remove("tgt"); }); handEls.forEach(function (el) { el.classList.remove("sel", "nudge"); }); chips.forEach(function (ch) { if (ch) ch.classList.remove("nudge"); });
    if (timedOut) { slam("Time!", true); snd("bad_call"); await wait(500); }
    var pre = { life: G.life, mlife: G.mlife, banked: G.banked, ko: R.toKnockout(G, Tn.finale) };
    R.resolve(G, timedOut);
    var evs = G.events.splice(0), e;
    for (i = 0; i < evs.length; i++) {
      e = evs[i];
      if (e.type === "attack") await doAttack(e);
      else if (e.type === "flip") await doFlip(e);
      else if (e.type === "calls") await doCalls(e, Tn, pre);
    }
    btn.disabled = true;
  }

  // ---------- draft ----------
  async function playDraft() {
    var D = G.draft, els = { sure: $("#boon-sure"), chance: $("#boon-chance") }, whyEl = $("#pick-why"), keys = { sure: "1", chance: "2" };
    phase = "pick"; row.innerHTML = ""; tray.innerHTML = ""; riskEls = []; handEls = []; chips = []; hint.innerHTML = ""; fuse.hidden = true; btn.disabled = true; btn.textContent = "..."; $("#h-turn").textContent = "Draft a move";
    stage.classList.remove("k4"); paintRival(false);
    ["sure", "chance"].forEach(function (key) {
      var el = els[key], c = D[key]; el.className = "mcard boon t" + G.lvl + (c.n ? " long" : ""); el.removeAttribute("style"); el.setAttribute("aria-label", moveLabel(c) + " Press " + keys[key] + " to draft it.");
      el.innerHTML = moveHTML(c, keys[key], false);
    });
    whyEl.textContent = ""; whyEl.className = "";
    $("#pick").hidden = false; snd("boon_reveal"); els.sure.focus();
    var choice = await new Promise(function (res) { onPick = res; });
    onPick = null;
    var out = R.choose(G, choice), e = G.events.splice(0).pop(), mine = els[choice], other = els[choice === "sure" ? "chance" : "sure"];
    other.classList.add("dim"); mine.classList.add("pickd", "gild"); mine.style.pointerEvents = other.style.pointerEvents = "none";
    burst(center(mine), 44, "#ffe08a"); doFlash(C.accentPale, 0.25); snd(out.ok ? "good_call" : "bad_call");
    var line = "A sure " + D.sure.pow + " is worth " + fmt(D.sure.worth) + ". " + D.chance.n + " in 10 of " + D.chance.pow + " is worth " + fmt(D.chance.worth) + ".";
    whyEl.className = e.ok ? "ok" : "no"; whyEl.textContent = (e.ok ? praise() + " " : "The other one was the stronger card. ") + line;
    await wait(1100);
    var a = center(mine), b = { x: innerWidth / 2, y: innerHeight * 0.86 };
    snd("token_place"); mine.style.transition = "transform .6s cubic-bezier(.3,.7,.3,1),opacity .5s"; mine.style.transform = "translate(" + (b.x - a.x) + "px," + (b.y - a.y) + "px) scale(.4)";
    await wait(650); mine.style.opacity = 0;
    setScore(); phase = "post";
    var tm = { t: e.ok ? 2600 : 5000, res: null };
    await new Promise(function (r) { onGo = r; tm.res = function () { if (onGo === r) { onGo = null; r(); } }; timers.push(tm); });
    tm.t = 0; tm.res = function () {};
    $("#pick").hidden = true;
  }

  // ---------- finale intro, ending, results ----------
  async function finaleIntro(e) {
    phase = "cut"; row.innerHTML = ""; tray.innerHTML = ""; riskEls = []; handEls = []; chips = []; hint.innerHTML = ""; stage.classList.remove("k4");
    stage.classList.add("finale"); snd("finale_start", { duck: 0.3, duckFor: 1.5 }); doFlash("#cfeaff", 0.6); shake(2);
    slam("Last stand"); await wait(900);
    snd("murphy_laugh"); setReserve(0, false); setStandStyle(false); shownLife = G.mlife; setLife("#mlife", G.mlife); again($("#mlife"), "bump"); labelMl(); burst(center($("#rival-port")), 40, "#9fd8ff"); banner.classList.add("low"); say("Last stand: he has " + G.mlife + " left");
    await wait(1100); setReserve(null); banner.classList.remove("low");
  }
  function label(d) { return d.kind === "unlucky" ? "Good call, bad break" : d.kind === "lucky" ? "Bad call, got lucky" : "Bad call"; }
  function debriefLine(d) {
    var c = d.c, w = fmt(c.worth);
    if (c.kind === "risk") {
      var line = c.title + ": " + (c.by !== null ? "you blocked it" : "you left it open") + ", and it " + (c.hit ? "hit" : "fizzled") + ". About " + fmt(R.ev(c)) + " a turn, ";
      return line + (c.want ? "worth a block." : "not worth a card.");
    }
    return c.title + ": " + (c.on !== null ? "you blocked with it" : c.n ? "you attacked with it and it " + (c.landed ? "landed" : "whiffed") : "you attacked with it") + ". Worth " + w + (c.n ? " on average" : "") + ", so " + (d.kind === "unlucky" ? "attacking was right." : c.want === "block" ? "it should have blocked." : "it should have attacked.");
  }
  async function ending() {
    phase = "cut"; row.innerHTML = ""; tray.innerHTML = ""; riskEls = []; handEls = []; chips = []; hint.innerHTML = ""; fuse.hidden = true; btn.disabled = true; if (G.ko !== "early") setReserve(null);
    try { FRAudio.musicStop(); } catch (e) {}
    if (G.win) { stage.classList.remove("finale"); stage.classList.add("won"); if (G.ko !== "early") { snd("victory"); slam(G.ko === "finale" ? "Victory!" : "You outlast him!", G.ko !== "finale"); doFlash(C.accentPale, 0.6); shake(2); } for (var i = 0; i < 5; i++) { burst({ x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight * (0.2 + Math.random() * 0.4) }, 40, i % 2 ? C.accentPale : C.accent); await wait(180); } }
    else { snd("defeat"); slam(G.life <= 0 ? "Out of luck" : T.rivalName + " holds on", true); doFlash("#ff2a1a", 0.5); shake(2); await wait(600); snd("murphy_laugh"); }
    await wait(1500);
    var rank = R.rank(G.score, G.right, G.graded, G.win); best = Math.max(best, G.score);
    $("#r-kicker").textContent = G.ko === "early" ? "Early knockout" : G.win ? (G.ko === "finale" ? "Victory" : "Win on life") : "Defeat";
    $("#r-rank").textContent = rank.name; $("#r-clean").textContent = G.right + " of " + G.graded; $("#r-best").textContent = best.toLocaleString("en-US");
    $("#r-bonus").hidden = !(G.unplayedScore > 0); $("#r-bonus").textContent = "Turns you did not need: +" + G.unplayedScore.toLocaleString("en-US");
    $("#r-cap").textContent = rank.lost ? "Your score earned " + rank.earned + ". A run that ends in a loss caps at " + rank.name + "." : rank.short ? "Too few graded calls for " + rank.earned + "." : rank.capped ? "Your score earned " + rank.earned + ". Rank is capped by how many decisions you called right, so luck alone cannot carry it." : "Rank comes from your score, capped by how many decisions you called right.";
    var list = $("#r-debrief"); list.innerHTML = "";
    R.debrief(G).forEach(function (d) { var li = document.createElement("li"); li.className = d.kind; li.innerHTML = "<b>" + label(d) + "</b>" + debriefLine(d); list.appendChild(li); });
    $("#results").hidden = false; phase = "results"; $("#b-again").focus();
    var shown = 0, target = G.score, el = $("#r-score");
    while (shown < target) { shown = Math.min(target, shown + Math.ceil(target / 40)); el.textContent = shown.toLocaleString("en-US"); await wait(25); }
    el.textContent = target.toLocaleString("en-US");
  }

  async function run() {
    G = R.newGame({ risks: LO_CARDS, moves: LO_MOVES }, Math.random, R.MODES[T.mode] || R.MODES[R.DEFAULT_MODE]);
    window.__lo.G = G;
    stage.classList.remove("finale", "won", "k4"); stage.classList.toggle("calm", !opts.flash);
    $("#landing").hidden = true; $("#results").hidden = true; $("#pick").hidden = true; fuse.hidden = true; hint.innerHTML = ""; paused = false; $("#paused").hidden = true;
    row.innerHTML = ""; tray.innerHTML = ""; riskEls = []; handEls = []; chips = []; sel = -1; step = "move";
    $("#plife").textContent = G.life; $("#mlife").textContent = G.mlife; setScore(); drawTier(); paintRival(false); btn.disabled = true; btn.textContent = "...";
    phase = "cut"; snd("turn_banner"); slam("Duel!"); await wait(1000);
    R.advance(G);
    while (G.state !== "over") {
      var pre = G.events.splice(0), fin = null;
      pre.forEach(function (e) { if (e.type === "finale") fin = e; });
      if (fin) await finaleIntro(fin);
      if (G.state === "turn") await playTurn(); else if (G.state === "draft") await playDraft();
      R.advance(G);
    }
    G.events.length = 0;
    await ending();
  }

  // ---------- input ----------
  function start() {
    if (phase !== "landing" && phase !== "results") return;
    opts.flash = $("#o-flash").checked; opts.timer = $("#o-timer").checked; phase = "cut";
    try { FRAudio.setVolume(typeof T.volume === "number" && isFinite(T.volume) ? T.volume : 1); } catch (e) {}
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
  ["sure", "chance"].forEach(function (key) {
    var el = $("#boon-" + key);
    el.addEventListener("click", function () { if (onPick && !paused) onPick(key); });
    el.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && onPick && !paused) { e.preventDefault(); e.stopPropagation(); onPick(key); } });
  });
  $("#pick").addEventListener("click", function (e) { if (phase === "post" && !e.target.closest(".boon")) go(); });
  $("#b-pause").addEventListener("click", function () { setPaused(!paused); }); $("#b-resume").addEventListener("click", function () { setPaused(false); });
  $("#b-mute").addEventListener("click", function () { var m = true; try { m = !FRAudio.isMuted(); FRAudio.setMuted(m); } catch (e) {} this.setAttribute("aria-pressed", m ? "true" : "false"); this.setAttribute("aria-label", m ? "Sound off" : "Sound on"); });
  addEventListener("keydown", function (e) {
    if (e.repeat) return;
    var k = e.key, kl = k.toLowerCase();
    if (kl === "p" || k === "Escape") { setPaused(!paused); return; }
    if (kl === "m") { $("#b-mute").click(); return; }
    if (paused) return;
    if (phase === "pick" && onPick) { if (k === "1" || k === "ArrowLeft") onPick("sure"); else if (k === "2" || k === "ArrowRight") onPick("chance"); return; }
    if (phase === "input") {
      var hi = kl === "a" ? 0 : kl === "s" ? 1 : kl === "d" ? 2 : -1;
      if (hi >= 0) { onHand(hi); return; }
      if (k >= "1" && k <= "4") { onRisk(+k - 1); return; }
    }
    if (k === "Enter" || k === " ") {
      var at = handEls.indexOf(document.activeElement), rk = riskEls.indexOf(document.activeElement);
      if (phase === "input" && k === " " && (at >= 0 || rk >= 0)) { e.preventDefault(); if (at >= 0) onHand(at); else onRisk(rk); return; }   // Space on a focused card taps it
      if (phase === "landing" || phase === "results") return;   // the focused button handles it
      e.preventDefault(); go();
    }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden && !paused) setPaused(true); });

  window.__lo = {
    G: null, R: R, opts: opts, phase: function () { return phase; }, go: go,
    select: function (c) { if (phase === "input" && step === "move" && G.turn.hand[c] && G.turn.hand[c].on === null) { sel = c; refresh(); } },
    assign: assign, answer: function (c) { if (phase === "input" && step === "ask") answer(c); },
    pick: function (c) { if (onPick) onPick(c); }, skipFuse: function () { fuseLeft = 9999; }
  };
  requestAnimationFrame(frame);
  $("#b-start").focus();
})();
