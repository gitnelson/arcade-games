// Floor Plan screen: joins the rules (FPRules), the paper scene (FPScene) and sound (FPSound).
// One page at a time: open the office, let the player seat people, stamp, then turn the page.
(function () {
  "use strict";
  var T = FP_THEME, R = FPRules, $ = function (id) { return document.getElementById(id); };
  var MOODS = ["morning", "midday", "golden", "night"];
  var MOOD_NAMES = { morning: "Morning", midday: "Midday", golden: "Late afternoon", night: "Evening" };
  var STAR = '<svg viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><path d="M0-1 .29-.4l.66.09-.48.46.12.66L0 .5l-.59.31.12-.66-.48-.46.66-.09z" fill="#FE7C39" stroke="#23262B" stroke-width=".09" stroke-linejoin="round"/></svg>';
  var reduced = false;
  try { reduced = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var scene = FPScene.create($("scene"), { reducedMotion: reduced, effects: true });
  var S = null, page = null;          // rules state and the current page
  var sel = null;                     // selected colleague id
  var busy = true;                    // true while the scene is opening, closing or celebrating
  var started = false, solved = false, muted = false;
  var missed = [];                    // first broken memo per page, for the debrief
  var seed = 0, portraits = {}, markTimer = 0;

  // ---------- small helpers ----------
  function sound(name) { try { FPSound.play(name); } catch (e) {} }
  function say(text) { $("say").textContent = text || ""; }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, reduced ? Math.min(ms, 120) : ms); }); }
  function roleName(id) { for (var i = 0; i < R.ROLES.length; i++) if (R.ROLES[i].id === id) return R.ROLES[i].name; return id; }
  function where() {                  // id -> desk index, or -1 for the lobby
    var at = {};
    page.roles.forEach(function (id) { at[id] = S.desks.indexOf(id); });
    return at;
  }
  function sync(before) {             // animate every colleague whose place changed
    var after = where();
    page.roles.forEach(function (id) { if (before[id] !== after[id]) scene.move(id, after[id]); });
  }
  function portrait(id) {
    if (!(id in portraits)) { try { portraits[id] = scene.portrait(id) || ""; } catch (e) { portraits[id] = ""; } }
    return portraits[id];
  }
  function mark(text, wrong) {
    var m = $("mark");
    clearTimeout(markTimer);
    m.className = ""; m.textContent = text; void m.offsetWidth;
    m.className = "show" + (wrong ? " wrong" : "");
    markTimer = setTimeout(function () { m.className = ""; }, 1500);
  }

  // ---------- drawing the side column ----------
  function drawStars(won) {
    var left = solved ? won : 3 - Math.min(S.stamps, 2), html = "";
    for (var i = 0; i < 3; i++) html += STAR.replace("<svg", '<svg class="' + (i < left ? (solved ? "won" : "") : "gone") + '" style="animation-delay:' + (i * 0.25) + 's"');
    $("p-stars").innerHTML = html;
    $("p-stars").setAttribute("aria-label", left + " of 3 stars");
  }
  function drawMemos() {
    $("memos").innerHTML = page.clues.map(function (c, i) {
      var text = c.text;
      R.ROLES.forEach(function (r) {
        text = text.replace(new RegExp("\\b" + r.name + "\\b", "g"), '<span class="who" data-id="' + r.id + '">' + r.name + "</span>");
      });
      return '<li class="memo enter" style="--i:' + i + '">' + text + "</li>";
    }).join("");
  }
  function fillPortraits() {          // small printed heads beside each role name, once the scene has printed them
    var spans = $("memos").querySelectorAll(".who");
    for (var i = 0; i < spans.length; i++) {
      var src = portrait(spans[i].getAttribute("data-id"));
      if (!src || spans[i].firstChild.nodeName === "IMG") continue;
      var img = new Image(); img.alt = ""; img.src = src;
      spans[i].insertBefore(img, spans[i].firstChild);
    }
  }
  function drawHead() {
    var mood = MOODS[S.pageIndex % MOODS.length], n = S.book.pages.length;
    $("p-label").textContent = "Page " + (S.pageIndex + 1) + " of " + n;
    $("h-page").textContent = MOOD_NAMES[mood];
    $("h-page").hidden = !started;
    var L = lesson();
    $("habit").hidden = !L; $("habit").classList.remove("done");
    if (L) {
      $("hb-label").textContent = "Thinking habit";
      $("hb-name").textContent = L.habit;
      $("hb-ask").textContent = L.ask;
    }
  }
  function lesson() { var L = T.lessons || []; return L[Math.min(S.pageIndex, L.length - 1)] || null; }
  function showNamed(id) {            // lift the memos that name the selected colleague
    var memos = $("memos").children;
    for (var i = 0; i < memos.length; i++) memos[i].classList.toggle("named", !!id && !!memos[i].querySelector('.who[data-id="' + id + '"]'));
    $("memos").classList.toggle("picking", !!id);
  }
  function refresh() {
    $("b-stamp").disabled = busy || solved || !R.canStamp(S);
    $("b-stamp").hidden = solved;
    $("b-next").hidden = !solved;
    $("b-next").textContent = S.pageIndex + 1 < S.book.pages.length ? "Turn the page" : "Close the book";
  }

  // ---------- page flow ----------
  function openPage() {
    page = S.book.pages[S.pageIndex];
    sel = null; solved = false; busy = true; portraits = {};
    drawHead(); drawStars(0); drawMemos(); showNamed(null); say(""); refresh();
    sound("rise");
    var mine = page;
    return scene.openPage({ n: page.n, roles: page.roles.slice(), mood: MOODS[S.pageIndex % MOODS.length] }).then(function () {
      if (mine !== page) return;
      busy = false; fillPortraits(); refresh();
    });
  }
  function select(id) {
    sel = id; scene.select(id); showNamed(id);
    if (id) { sound("pick"); say(roleName(id) + ": pick a desk. The memos that name them are raised."); } else say("");
  }
  function place(id, desk) {
    var before = where(), from = before[id];
    if (from === desk) { select(null); return; }
    R.place(S, id, desk);
    S.events.length = 0;
    var after = where();
    if (after[id] === from) { say("That colleague is pinned in place."); select(null); return; }
    var taken = page.roles.some(function (k) { return k !== id && before[k] === desk; });
    sound(desk < 0 ? "lobby" : taken ? "swap" : "place");
    sync(before); select(null); clearBroken(); refresh();
    if (R.canStamp(S)) say("Everyone is seated. Stamp it when the memos hold.");
  }
  function clearBroken() {
    var b = document.querySelectorAll(".memo.broken");
    for (var i = 0; i < b.length; i++) b[i].classList.remove("broken");
  }
  function tap(hit) {                 // a tap on the scene, already resolved to a figure, a desk or the lobby
    if (busy || solved || !started || !hit) return;
    if (hit.kind === "figure") {
      var at = where()[hit.id];
      if (sel && sel !== hit.id && at >= 0) place(sel, at);          // onto an occupied desk: swap
      else if (sel === hit.id) select(null);
      else select(hit.id);
    } else if (hit.kind === "desk" && sel) place(sel, hit.desk);
    else if (hit.kind === "lobby" && sel) place(sel, -1);
  }
  function stamp() {
    if (busy || solved || !R.canStamp(S)) return;
    select(null);
    var before = where(), res = R.stamp(S);
    S.events.length = 0;
    sound("stamp");
    if (res.ok) return win(res);
    clearBroken(); mark(T.stampWrong, true);
    var clue = page.clues[res.broken[0]], ids = [clue.a, clue.b, clue.c].filter(Boolean);
    if (!missed[S.pageIndex]) missed[S.pageIndex] = clue.text;
    var memo = $("memos").children[res.broken[0]];
    if (memo) { memo.style.animationDelay = "0s"; memo.classList.add("broken"); }
    busy = true; refresh(); drawStars(0);
    wait(350).then(function () {
      sound("wrong"); scene.react("wrong", { ids: ids });
      say("One memo does not hold. " + (T.habitWrong || ""));
      return wait(700);
    }).then(function () {
      if (res.hint) {
        sound("hint"); scene.pin(res.hint.id); sync(before);
        say("A hint: the " + roleName(res.hint.id) + " is now pinned to the right desk.");
      }
      busy = false; refresh();
    });
  }
  function win(res) {
    var L = lesson();
    solved = true; busy = true; clearBroken(); refresh();
    if (L) { $("habit").classList.add("done"); $("hb-label").textContent = res.stars === 3 ? "Habit practiced" : "Habit to keep working on"; $("hb-ask").textContent = ""; }
    mark(res.stars === 3 ? T.stampClean : T.stampSolved, false);
    wait(450).then(function () {
      sound("solved"); scene.react("solved");
      drawStars(res.stars);
      for (var i = 0; i < res.stars; i++) setTimeout(sound, 250 * i + 200, "star");
      say(res.stars === 3 ? "Every memo holds, first stamp." : "Every memo holds. " + (T.habitWrong || ""));
      return wait(900);
    }).then(function () { busy = false; refresh(); $("b-next").focus(); });
  }
  function next() {
    if (busy || !solved) return;
    busy = true; refresh(); sound("fold");
    scene.closePage().then(function () {
      if (R.nextPage(S)) { sound("pageTurn"); return openPage(); }
      finish();
    });
  }
  function finish() {
    var sum = R.summary(S), list = "";
    $("play").hidden = true; $("results").hidden = false; $("h-page").hidden = true;
    $("r-kicker").textContent = T.mode === "daily" && seed === R.dailySeed(new Date()) ? "Today's book" : "Book closed";
    $("r-rank").textContent = sum.rank.title;
    $("r-clean").textContent = sum.clean + " of " + sum.pages;
    $("r-stars").textContent = sum.stars + " of " + sum.maxStars;
    missed.forEach(function (text, i) { if (text) list += "<li>Page " + (i + 1) + ", first stamp broke this memo: <i>" + text + "</i></li>"; });
    $("r-debrief").innerHTML = list || "<li>No memo was broken on a first stamp.</li>";
    var habits = "";                              // the first three lessons are the habits; a fourth is their recap
    (T.lessons || []).slice(0, Math.min(3, S.book.pages.length)).forEach(function (L, i) {
      habits += "<li><b>" + L.habit + ".</b> " + (S.stars[i] === 3 ? "Clean on page " + (i + 1) + "." : "Page " + (i + 1) + " took more than one stamp.") + "</li>";
    });
    $("r-habits").innerHTML = habits;
    sound("finale");
    scene.finale({ stars: sum.stars, clean: sum.clean }).then(function () { busy = false; });
    $("b-another").focus();
  }
  function newBook(s) {
    seed = s; missed = [];
    S = R.newRun(R.makeBook(seed, { pages: T.pages }));
    $("results").hidden = true; $("play").hidden = !started; $("landing").hidden = started;
    return openPage();
  }
  function again(s) {
    busy = true; sound("fold");
    scene.closePage().then(function () { sound("pageTurn"); newBook(s); });
  }
  function start() {
    if (started) return;
    started = true;
    try { FPSound.init(); FPSound.setVolume(T.volume); FPSound.music(!!T.musicOn); } catch (e) {}
    sound("tap");
    $("landing").hidden = true; $("play").hidden = false;
    drawHead(); refresh();
  }
  $("memos").addEventListener("animationend", function (e) { if (e.animationName === "memo-in") e.target.classList.remove("enter"); });

  // ---------- input ----------
  $("scene").addEventListener("pointerdown", function (e) {
    try { FPSound.init(); } catch (err) {}
    tap(scene.hit(e.clientX, e.clientY));
  });
  $("b-start").addEventListener("click", start);
  $("b-stamp").addEventListener("click", stamp);
  $("b-next").addEventListener("click", next);
  $("b-another").addEventListener("click", function () { again((Math.random() * 2147483647) | 0); });
  $("b-same").addEventListener("click", function () { again(seed); });
  $("b-mute").addEventListener("click", function () {
    muted = !muted;
    try { FPSound.init(); FPSound.setMuted(muted); } catch (e) {}
    this.textContent = muted ? "Sound off" : "Sound on";
    this.setAttribute("aria-pressed", String(muted));
  });
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    var k = e.key;
    if (!started) { if (k === "Enter" && document.activeElement !== $("b-mute")) { e.preventDefault(); start(); } return; }
    if (!$("results").hidden || !page) return;
    if (k === "Enter") {
      if (document.activeElement && document.activeElement.id === "b-mute") return;
      e.preventDefault();
      if (solved) next(); else stamp();
      return;
    }
    if (busy || solved) return;
    if (k >= "1" && k <= String(page.n)) { var id = page.roles[+k - 1]; if (sel === id) select(null); else select(id); scene.focus({ kind: "figure", id: id }); return; }
    if (k === "Escape") { select(null); scene.focus(null); return; }
    if (!sel) return;
    if (k === "0" || k === "Backspace") { e.preventDefault(); place(sel, -1); scene.focus(null); return; }
    var d = k.length === 1 ? k.toUpperCase().charCodeAt(0) - 65 : -1;
    if (d >= 0 && d < page.n) { place(sel, d); scene.focus(null); }
  });
  var resizeTimer = 0;
  window.addEventListener("resize", function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { scene.resize(); }, 120); });
  document.addEventListener("visibilitychange", function () { try { scene.setPaused(document.hidden); } catch (e) {} });

  // ---------- theme and boot ----------
  (function theme() {
    var c = T.colors || {}, st = document.documentElement.style;
    ["accent", "onAccent", "ink", "page", "core", "edge", "surround"].forEach(function (k) { if (c[k]) st.setProperty("--" + k, c[k]); });
    document.title = T.title; $("title").textContent = T.title; $("l-title").textContent = T.title;
    $("l-kicker").textContent = T.mode === "daily" ? "Today's book" : "A pop-up puzzle book";
    if (T.logo) { $("logo").src = T.logo; $("logo").hidden = false; }
  })();
  newBook(T.mode === "daily" ? R.dailySeed(new Date()) : (Math.random() * 2147483647) | 0);

  // Test hooks: solve() seats everyone correctly without stamping.
  window.__fp = {
    get state() { return S; }, get page() { return page; }, get busy() { return busy; }, get solved() { return solved; },
    solve: function () { page.solution.forEach(function (id, d) { if (S.desks[d] !== id) place(id, d); }); },
    tap: tap, stamp: stamp, next: next, start: start
  };
})();
