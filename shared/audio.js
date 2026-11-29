// Flag Rush audio engine. Plays the baked samples in FR_AUDIO (base64 MP3) through a master bus:
//   sfx bus + music bus -> compressor -> makeup gain -> limiter -> speakers
// Everything is wrapped so a blocked or missing AudioContext leaves the game silent, never broken.
var FRAudio = (function () {
  "use strict";
  var ctx = null, ready = false, muted = false, vol = 1, buffers = {}, variants = {};
  var master, sfxBus, musicBus, duck, stems = [], stemGains = [], musicOn = false, level = 2, loopOffset = 0;
  var STEMS = ["stem_drums", "stem_bass", "stem_lead", "stem_arp"];
  var LOOP_SEC = 12.8;
  // Which stems sound at each weapon level (1-5), as gains.
  var MIX = { 1: [0.8, 0, 0, 0], 2: [0.9, 0.9, 0, 0], 3: [0.9, 0.9, 0.9, 0], 4: [1, 1, 0.9, 1], 5: [1.1, 1.1, 1, 1.3] };

  function b64ToBuf(b64) {
    var bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }
  // MP3 decoders leave a few ms of silence at the front. Find where sound really starts.
  function leadIn(buf) {
    var d = buf.getChannelData(0), n = Math.min(d.length, 4410);
    for (var i = 0; i < n; i++) if (Math.abs(d[i]) > 0.004) return i / buf.sampleRate;
    return 0;
  }
  function decode(name, b64) {
    return new Promise(function (res) {
      try {
        ctx.decodeAudioData(b64ToBuf(b64), function (buf) { buffers[name] = { buf: buf, lead: leadIn(buf) }; res(); }, function () { res(); });
      } catch (e) { res(); }
    });
  }

  function init() {
    if (ctx) { try { if (ctx.state === "suspended") ctx.resume(); } catch (e) {} return Promise.resolve(ready); }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.14;
      var makeup = ctx.createGain(); makeup.gain.value = 1.5;
      var lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06;
      master = ctx.createGain(); master.gain.value = muted ? 0 : vol;
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9;
      musicBus = ctx.createGain(); musicBus.gain.value = 0.42;
      duck = ctx.createGain(); duck.gain.value = 1;
      sfxBus.connect(comp); musicBus.connect(duck); duck.connect(comp);
      comp.connect(makeup); makeup.connect(lim); lim.connect(master); master.connect(ctx.destination);
    } catch (e) { ctx = null; return Promise.resolve(false); }
    var jobs = [];
    for (var k in FR_AUDIO) jobs.push(decode(k, FR_AUDIO[k]));
    return Promise.all(jobs).then(function () {
      for (var name in buffers) {
        var m = /^(.*)_(\d)$/.exec(name);
        if (m) (variants[m[1]] = variants[m[1]] || []).push(name);
      }
      if (buffers.stem_drums) loopOffset = buffers.stem_drums.lead;
      ready = true; return true;
    });
  }

  // play("kill")            picks kill_1..3 at random, with a little pitch scatter
  // play("kill", {rate})    rate multiplies pitch (use it for the rising kill chain)
  // play("flag_right", {duck: 0.4})  pulls the music down for a moment so the hit owns the mix
  function play(name, o) {
    if (!ready || muted) return;
    o = o || {};
    try {
      var list = variants[name], key = list ? list[Math.floor(Math.random() * list.length)] : name, b = buffers[key];
      if (!b) return;
      var src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b.buf;
      var scatter = o.vary === 0 ? 1 : 1 + (Math.random() - 0.5) * (o.vary || 0.08);
      src.playbackRate.value = (o.rate || 1) * scatter;
      g.gain.value = o.vol === undefined ? 1 : o.vol;
      src.connect(g); g.connect(sfxBus);
      src.start(ctx.currentTime + (o.when || 0), b.lead);
      if (o.duck) {
        var t = ctx.currentTime + (o.when || 0);
        duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(duck.gain.value, t);
        duck.gain.linearRampToValueAtTime(o.duck, t + 0.02);
        duck.gain.linearRampToValueAtTime(1, t + (o.duckFor || 0.5));
      }
    } catch (e) { /* sound is optional */ }
  }

  function applyMix(fade) {
    if (!musicOn) return;
    var m = MIX[level] || MIX[1], t = ctx.currentTime;
    for (var i = 0; i < stemGains.length; i++) {
      var g = stemGains[i].gain;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(m[i], t + (fade === undefined ? 0.35 : fade));
    }
  }
  function musicStart() {
    if (!ready || musicOn) return;
    try {
      var t0 = ctx.currentTime + 0.05;
      stems = []; stemGains = [];
      STEMS.forEach(function (name) {
        var b = buffers[name]; if (!b) return;
        var src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = b.buf; src.loop = true; src.loopStart = loopOffset; src.loopEnd = loopOffset + LOOP_SEC;
        g.gain.value = 0; src.connect(g); g.connect(musicBus); src.start(t0, loopOffset);
        stems.push(src); stemGains.push(g);
      });
      musicOn = true; applyMix(0.2);
    } catch (e) { musicOn = false; }
  }
  function musicStop() {
    if (!musicOn) return;
    stems.forEach(function (s) { try { s.stop(); } catch (e) {} });
    stems = []; stemGains = []; musicOn = false;
  }
  function setLevel(n) { level = Math.max(1, Math.min(5, n)); if (musicOn) applyMix(); }
  // Slow motion for the card boss: the music drops in pitch and volume, then snaps back.
  function slowmo(on) {
    if (!musicOn) return;
    try {
      var t = ctx.currentTime;
      stems.forEach(function (s) { s.playbackRate.cancelScheduledValues(t); s.playbackRate.setValueAtTime(s.playbackRate.value, t); s.playbackRate.linearRampToValueAtTime(on ? 0.5 : 1, t + (on ? 0.35 : 0.12)); });
      musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(musicBus.gain.value, t);
      musicBus.gain.linearRampToValueAtTime(on ? 0.2 : 0.42, t + 0.3);
    } catch (e) {}
  }
  function setMuted(m) { muted = !!m; if (master) master.gain.value = muted ? 0 : vol; }
  function setVolume(v) { vol = isFinite(v) ? Math.max(0, Math.min(1, +v)) : 1; if (master) master.gain.value = muted ? 0 : vol; }
  function pause(on) { try { if (ctx) { if (on) ctx.suspend(); else ctx.resume(); } } catch (e) {} }

  return { init: init, play: play, musicStart: musicStart, musicStop: musicStop, setLevel: setLevel, slowmo: slowmo,
    setMuted: setMuted, setVolume: setVolume, pause: pause, isMuted: function () { return muted; }, isReady: function () { return ready; }, names: function () { return Object.keys(buffers); } };
})();
