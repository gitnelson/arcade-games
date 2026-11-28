// Long Odds sound kit. A lamplit war room: wood, paper, brass, bell and thunder, never a chip.
// Every heavy sound is three layers: a noise transient (the crack), a tonal body above 200 Hz
// (the note you remember) and a low thump. Each sound ends in its own limiter. Hit-type sounds
// peak at -3 dBFS, gameplay cues at about -6, UI and the fuse tick lower still.

const LIM = (c = 0.7) => limiter({ ceiling: c })

// ------------------------------------------------------------------ building blocks

// The crack: a few milliseconds of high-passed noise.
const crack = (cut = 2500, vol = 0.9, seed = 1, dur = 0.014) =>
  noise({ dur, env: [0.0004, 0.02, 0, 0.02], filter: { type: "hp", cutoff: cut }, vol, seed })
// The low thump: a sine falling through the chest.
const thump = (f0 = 120, f1 = 40, dur = 0.3, vol = 1) =>
  tone({ wave: "sine", freq: f0, to: f1, slide: dur * 0.8, dur, env: [0.0006, dur * 0.6, 0.3, dur * 0.4], vol })
// Wood knock: a short triangle that drops, the tonal body of a card on the table.
const knock = (f = 300, vol = 0.8, dur = 0.09) =>
  tone({ wave: "triangle", freq: f, to: f * 0.6, slide: dur * 0.8, dur, env: [0.0004, dur * 0.7, 0, 0.03], vol })
// Paper: a band of pink noise that sweeps, like a card sliding or snapped.
const paper = (from = 1500, to = 5000, dur = 0.1, vol = 0.6, seed = 7, q = 1) =>
  noise({ color: "pink", dur, env: [0.004, dur * 0.6, 0.2, dur * 0.4], filter: { type: "bp", from, to, q }, vol, seed })
// Bell: inharmonic FM (ratio 3.5) plus a soft sine at the fundamental.
const bell = (n, dur = 0.5, vol = 0.7, idx = 4, ratio = 3.5) => [
  tone({ wave: "fm", freq: n, fm: { ratio, index: idx, decay: dur * 0.6 }, dur, env: [0.001, dur * 0.7, 0.15, dur * 0.8], vol }),
  tone({ wave: "sine", freq: n, dur, env: [0.001, dur * 0.6, 0.1, dur * 0.6], vol: vol * 0.45 })]
// Brass: FM at ratio 1 for the buzz, a detuned saw with an opening filter for the bite.
const brass = (n, dur = 0.5, vol = 0.7, att = 0.04, rel = 0.2) => [
  tone({ wave: "fm", freq: n, fm: { ratio: 1, index: 3, decay: 0 }, dur, env: [att, 0.1, 0.8, rel], filter: { type: "lp", cutoff: 3200, q: 1 }, vol }),
  tone({ wave: "saw", freq: n, dur, env: [att, 0.1, 0.8, rel], filter: { type: "lp", from: 900, to: 2800, q: 1.5 }, vol: vol * 0.5 })]
// A drum hit: low tone, skin noise and a wood overtone. Used for rolls.
const drum = (f = 150, vol = 0.8, seed = 3) => [
  thump(f, f * 0.62, 0.2, vol),
  noise({ dur: 0.05, env: [0.0005, 0.05, 0, 0.04], filter: { type: "bp", cutoff: 900, q: 1.2 }, vol: vol * 0.6, seed }),
  knock(f * 2.1, vol * 0.4, 0.07)]

// ------------------------------------------------------------------ the table

// The rival slams a risk card. Three takes so a row of slams never repeats exactly.
;[0, 1, 2].forEach((i) =>
  sfx("card_slam_" + (i + 1), { vol: 1, dur: 0.7, fx: [reverb({ size: 0.15, mix: 0.1 }), drive({ amount: 3.4 }), LIM(0.7)] },
    crack(2200 + i * 500, 1, 200 + i),
    paper(1200, 4500 - i * 400, 0.07, 0.9, 210 + i),
    knock(300 + i * 28, 0.9, 0.12),
    tone({ wave: "fm", freq: 235 + i * 20, to: 170, slide: 0.12, fm: { ratio: 2.01, index: 2, decay: 0.1 }, dur: 0.18, env: [0.0006, 0.12, 0.2, 0.06], vol: 0.7 }),
    thump(125 - i * 6, 42, 0.4, 1),
    noise({ color: "brown", dur: 0.3, env: [0.001, 0.15, 0.3, 0.12], filter: { type: "lp", from: 900, to: 120 }, vol: 0.8, seed: 220 + i })))

// A boon card is dealt: a paper flick, a soft tick and a small bell. Light on purpose.
sfx("card_deal_light", { vol: 1, dur: 0.62, fx: [reverb({ size: 0.15, mix: 0.12 }), LIM(0.5)] },
  paper(2000, 7000, 0.11, 0.8, 230, 1.5),
  knock(520, 0.4, 0.05),
  at(0.06, bell("E6", 0.35, 0.3, 3)))

// A token on a card: a chime and a thunk.
sfx("token_place", { vol: 1, dur: 0.78, fx: [reverb({ size: 0.15, mix: 0.1 }), drive({ amount: 1.6 }), LIM(0.5)] },
  crack(3000, 0.5, 240),
  knock(380, 0.8, 0.08),
  thump(170, 80, 0.12, 0.9),
  at(0.015, bell("A5", 0.35, 0.75, 4)))

// A token picked back up: a short upward pluck, no weight.
sfx("token_remove", { vol: 1, fx: [LIM(0.4)] },
  paper(900, 3500, 0.07, 0.7, 250, 1.2),
  tone({ wave: "triangle", freq: 330, to: 560, slide: 0.07, dur: 0.08, env: [0.001, 0.05, 0.1, 0.04], vol: 0.8 }))

// ------------------------------------------------------------------ the strike

// Launch: a rising whoosh that lifts into the throw.
sfx("strike_launch", { vol: 1, dur: 0.62, fx: [reverb({ size: 0.18, mix: 0.1 }), LIM(0.55)] },
  noise({ color: "white", dur: 0.34, env: [0.2, 0.1, 0.55, 0.1], filter: { type: "bp", from: 300, to: 5500, q: 1.6 }, vol: 0.9, seed: 260 }),
  noise({ color: "pink", dur: 0.3, env: [0.18, 0.1, 0.5, 0.12], filter: { type: "hp", from: 800, to: 3500 }, vol: 0.4, seed: 261 }),
  tone({ wave: "saw", freq: 160, to: 520, slide: 0.3, dur: 0.32, env: [0.2, 0.08, 0.6, 0.1], filter: { type: "lp", from: 500, to: 3500, q: 1.5 }, vol: 0.5 }))

// Strike lands on the rival: a heavy hit with a metal ring over it.
sfx("strike_impact", { vol: 1, dur: 1.1, fx: [reverb({ size: 0.28, mix: 0.2 }), drive({ amount: 2.6 }), LIM(0.7)] },
  crack(1800, 1, 270, 0.02),
  noise({ color: "white", dur: 0.2, env: [0.0005, 0.12, 0.3, 0.1], filter: { type: "lp", from: 9000, to: 500 }, vol: 0.8, seed: 271 }),
  brass("A3", 0.35, 0.8, 0.004, 0.2),
  tone({ wave: "fm", freq: 330, to: 220, slide: 0.2, fm: { ratio: 1.5, index: 3, decay: 0.2 }, dur: 0.3, env: [0.0005, 0.15, 0.3, 0.12], vol: 0.6 }),
  thump(130, 36, 0.5, 1),
  noise({ color: "brown", dur: 0.5, env: [0.001, 0.25, 0.3, 0.2], filter: { type: "lp", from: 1400, to: 110 }, vol: 0.9, seed: 272 }),
  at(0.02, bell("E5", 0.6, 0.35, 5)))

// The 0.6 s drumroll before a card resolves: accelerating toms, a rising tone, a rising hiss.
const ROLL_N = 15
sfx("flip_roll", { vol: 1, fx: [drive({ amount: 1.8 }), LIM(0.6)] },
  Array.from({ length: ROLL_N }, (_, i) => {
    const u = i / (ROLL_N - 1)
    return at(0.4 * (1 - Math.pow(1 - u, 1.8)), drum(120 + u * 70, 0.4 + u * 0.6, 280 + i))
  }),
  noise({ color: "white", dur: 0.56, env: [0.45, 0.05, 0.9, 0.05], filter: { type: "bp", from: 500, to: 6500, q: 2 }, vol: 0.4, seed: 281 }),
  tone({ wave: "fm", freq: 210, to: 640, slide: 0.56, fm: { ratio: 1, index: 2, decay: 0 }, dur: 0.56, env: [0.4, 0.05, 0.9, 0.05], tremolo: { rate: 14, depth: 0.4 }, vol: 0.45 }))

// ------------------------------------------------------------------ resolution

// A risk lands on the player: heavy, dark, wrong. A dissonant fall over a crushing thump.
sfx("hit", { vol: 1, dur: 1.45, fx: [reverb({ size: 0.3, mix: 0.2 }), drive({ amount: 3 }), LIM(0.68)] },
  crack(1500, 1, 300, 0.022),
  noise({ color: "white", dur: 0.25, env: [0.0005, 0.15, 0.3, 0.12], filter: { type: "lp", from: 8000, to: 400 }, vol: 0.85, seed: 301 }),
  tone({ wave: "saw", freq: "A3", to: "E3", slide: 0.4, dur: 0.45, env: [0.001, 0.15, 0.6, 0.15], filter: { type: "lp", from: 2500, to: 500, q: 2 }, vol: 0.8 }),
  tone({ wave: "saw", freq: 233, to: 170, slide: 0.4, dur: 0.45, env: [0.001, 0.15, 0.6, 0.15], filter: { type: "lp", from: 2500, to: 500, q: 2 }, vol: 0.7 }),
  knock(260, 0.9, 0.14),
  thump(120, 30, 0.7, 1),
  noise({ color: "brown", dur: 0.8, env: [0.002, 0.3, 0.4, 0.4], filter: { type: "lp", from: 1800, to: 90 }, vol: 1, seed: 302 }))

// The shield absorbs a hit: bright metal ring, then the shield breaks into shards.
sfx("blocked", { vol: 1, dur: 0.88, fx: [reverb({ size: 0.2, mix: 0.12 }), drive({ amount: 6 }), LIM(0.6)] },
  crack(2500, 0.9, 310, 0.012),
  tone({ wave: "fm", freq: "E6", fm: { ratio: 5.1, index: 5, decay: 0.4 }, dur: 0.5, env: [0.0005, 0.3, 0.2, 0.3], vol: 0.7 }),
  tone({ wave: "fm", freq: "B5", fm: { ratio: 3.5, index: 4, decay: 0.4 }, dur: 0.45, env: [0.0005, 0.3, 0.2, 0.3], vol: 0.6 }),
  knock(330, 0.9, 0.1),
  thump(150, 55, 0.2, 0.9),
  [0.05, 0.085, 0.13, 0.17, 0.225, 0.29].map((t, i) =>
    at(t, noise({ dur: 0.03, env: [0.0004, 0.03, 0, 0.04], filter: { type: "bp", cutoff: 5200 - i * 450, q: 3 }, vol: 0.75 - i * 0.07, seed: 311 + i }))))

// The risk evaporates: an airy puff and a small, relieved bell.
sfx("fizzle", { vol: 1, dur: 1.1, fx: [reverb({ size: 0.25, mix: 0.2 }), LIM(0.45)] },
  noise({ color: "white", dur: 0.4, env: [0.01, 0.2, 0.2, 0.2], filter: { type: "lp", from: 7000, to: 900, q: 1 }, vol: 0.7, seed: 320 }),
  noise({ color: "pink", dur: 0.3, env: [0.02, 0.15, 0.1, 0.15], filter: { type: "bp", from: 3500, to: 1500, q: 1.5 }, vol: 0.4, seed: 321 }),
  at(0.12, bell("G5", 0.55, 0.35, 2.5)),
  at(0.2, bell("D6", 0.6, 0.3, 2.5)))

// ------------------------------------------------------------------ calls and the ladder

sfx("good_call", { vol: 1, dur: 0.62, fx: [reverb({ size: 0.15, mix: 0.1 }), LIM(0.5)] },
  bell("B5", 0.18, 0.8, 3),
  at(0.09, bell("E6", 0.3, 0.85, 3)),
  crack(3500, 0.3, 330))

sfx("bad_call", { vol: 1, dur: 0.78, fx: [reverb({ size: 0.15, mix: 0.1 }), drive({ amount: 1.8 }), LIM(0.5)] },
  tone({ wave: "triangle", freq: "D4", dur: 0.16, env: [0.002, 0.08, 0.5, 0.1], vol: 0.9 }),
  tone({ wave: "fm", freq: "D4", fm: { ratio: 1, index: 2, decay: 0.1 }, dur: 0.16, env: [0.002, 0.08, 0.5, 0.1], vol: 0.5 }),
  at(0.12, tone({ wave: "triangle", freq: "A3", dur: 0.3, env: [0.002, 0.15, 0.4, 0.2], vol: 0.9 }),
    tone({ wave: "fm", freq: "A3", fm: { ratio: 1, index: 2, decay: 0.15 }, dur: 0.3, env: [0.002, 0.15, 0.4, 0.2], vol: 0.5 }),
    thump(140, 60, 0.15, 0.7)),
  crack(1600, 0.3, 340))

// Ladder: three bells and a brass tick climbing, or the same shape falling and darker.
sfx("ladder_up", { vol: 1, dur: 1.0, fx: [reverb({ size: 0.2, mix: 0.14 }), LIM(0.5)] },
  ["D5", "F#5", "A5", "D6"].map((n, i) => at(i * 0.075, bell(n, i === 3 ? 0.4 : 0.2, 0.7, 3.5))),
  at(0.225, brass("D4", 0.3, 0.3, 0.02, 0.2)),
  crack(3500, 0.3, 350))

sfx("ladder_down", { vol: 1, dur: 1.1, fx: [reverb({ size: 0.2, mix: 0.14 }), drive({ amount: 1.6 }), LIM(0.5)] },
  ["D5", "Bb4", "G4", "D4"].map((n, i) => at(i * 0.085, tone({ wave: "fm", freq: n, fm: { ratio: 2, index: 2.5, decay: 0.25 }, dur: i === 3 ? 0.35 : 0.2, env: [0.002, 0.1, 0.4, i === 3 ? 0.3 : 0.1], vol: 0.8 }),
    tone({ wave: "triangle", freq: n, dur: i === 3 ? 0.35 : 0.2, env: [0.002, 0.1, 0.4, i === 3 ? 0.3 : 0.1], vol: 0.6 }))),
  at(0.255, thump(110, 50, 0.25, 0.7)))

// ------------------------------------------------------------------ flow

// One tick per second in the last three: a dry wooden tock that can repeat without tiring.
sfx("fuse_tick", { vol: 1, fx: [LIM(0.25)] },
  noise({ dur: 0.012, env: [0.0004, 0.012, 0, 0.012], filter: { type: "bp", cutoff: 2600, q: 3 }, vol: 0.9, seed: 360 }),
  tone({ wave: "triangle", freq: 780, to: 520, slide: 0.03, dur: 0.035, env: [0.0005, 0.03, 0, 0.015], vol: 0.8 }))

// The rival's turn: a low brass swell, thunder far off, a drum on the downbeat.
sfx("turn_banner", { vol: 1, dur: 2.0, fx: [reverb({ size: 0.3, mix: 0.22 }), chorus({ rate: 0.6, depth: 0.004, mix: 0.3 }), drive({ amount: 1.8 }), LIM(0.65)] },
  brass("A2", 1.15, 0.8, 0.7, 0.4),
  brass("A3", 1.15, 0.7, 0.7, 0.4),
  brass("E4", 1.15, 0.5, 0.75, 0.4),
  noise({ color: "brown", dur: 1.3, env: [0.7, 0.2, 0.6, 0.3], filter: { type: "lp", from: 200, to: 1200 }, vol: 0.7, seed: 370 }),
  at(0.95, crack(1800, 0.8, 371, 0.02), knock(240, 0.9, 0.14), thump(110, 38, 0.5, 1),
    noise({ color: "brown", dur: 0.5, env: [0.001, 0.25, 0.3, 0.2], filter: { type: "lp", from: 1200, to: 110 }, vol: 0.8, seed: 372 })))

// Murphy laughs: a tonal motif that falls and stutters, never a voice. Each "ha" is a breath of
// noise over a vibrato FM tone with its own vowel filter; the last one slides to the floor.
const LAUGH = [["E5", 0.0, 0.1], ["D5", 0.14, 0.1], ["C5", 0.28, 0.1], ["A4", 0.42, 0.11], ["G4", 0.57, 0.1], ["E4", 0.71, 0.45]]
sfx("murphy_laugh", { vol: 1, dur: 1.65, fx: [chorus({ rate: 5, depth: 0.003, mix: 0.3 }), reverb({ size: 0.25, mix: 0.2 }), drive({ amount: 1.8 }), LIM(0.55)] },
  LAUGH.map(([n, t, d], i) => {
    const last = i === LAUGH.length - 1
    return at(t,
      noise({ color: "pink", dur: 0.04, env: [0.001, 0.04, 0, 0.03], filter: { type: "bp", cutoff: 1800, q: 1 }, vol: 0.6, seed: 380 + i }),
      tone({ wave: "fm", freq: n, to: last ? "C3" : undefined, slide: last ? 0.4 : undefined, fm: { ratio: 1, index: 2.6, decay: d }, dur: d, env: [0.006, d * 0.5, 0.5, last ? 0.35 : 0.04],
        vibrato: { rate: 9, depth: last ? 0.5 : 0.25, delay: 0 }, filter: { type: "bp", cutoff: 1100 + i * 40, q: 0.9 }, vol: 1 }),
      tone({ wave: "saw", freq: n, to: last ? "C3" : undefined, slide: last ? 0.4 : undefined, dur: d, env: [0.006, d * 0.5, 0.4, last ? 0.35 : 0.04], filter: { type: "lp", cutoff: 1600, q: 1 }, vol: 0.4 }))
  }))

// A pack opens: ascending sparkle of small bells over an airy shimmer.
sfx("boon_reveal", { vol: 1, dur: 1.7, fx: [delay({ time: 0.13, feedback: 0.35, mix: 0.25, pingpong: true }), reverb({ size: 0.28, mix: 0.2 }), LIM(0.5)] },
  paper(2500, 9000, 0.5, 0.35, 390, 1.2),
  ["D5", "F#5", "A5", "D6", "F#6", "A6", "D7"].map((n, i) => at(0.06 + i * 0.065, bell(n, 0.5, 0.45 - i * 0.02, 3, 3.5))),
  at(0.5, bell("D6", 0.7, 0.55, 3), bell("F#6", 0.7, 0.4, 3), brass("D4", 0.5, 0.25, 0.1, 0.35)))

// The final stretch: a thunder crack, then a low brass swell rising through it.
sfx("finale_start", { vol: 1, dur: 2.65, fx: [reverb({ size: 0.35, mix: 0.24 }), drive({ amount: 2.4 }), LIM(0.7)] },
  crack(1200, 1, 400, 0.04),
  noise({ color: "white", dur: 0.5, env: [0.0005, 0.2, 0.3, 0.3], filter: { type: "lp", from: 10000, to: 400 }, vol: 0.9, seed: 401 }),
  noise({ color: "brown", dur: 1.6, env: [0.002, 0.4, 0.5, 0.8], filter: { type: "lp", from: 3000, to: 100, q: 1 }, vol: 1, seed: 402 }),
  thump(110, 28, 1, 1),
  at(0.25, brass("D3", 1.4, 0.8, 0.9, 0.5), brass("A3", 1.4, 0.7, 0.9, 0.5), brass("D4", 1.4, 0.6, 0.95, 0.5), brass("F4", 1.4, 0.4, 1, 0.5)))

// ------------------------------------------------------------------ endings

// Victory, about 2 s: timpani, a brass fanfare in D major, a bell on the top note.
sfx("victory", { vol: 1, dur: 2.2, fx: [reverb({ size: 0.3, mix: 0.2 }), drive({ amount: 2 }), LIM(0.7)] },
  crack(2000, 0.7, 410, 0.02),
  drum(110, 1, 411), at(0.28, drum(130, 0.7, 412)), at(0.56, drum(110, 0.9, 413)),
  [["D4", 0], ["D4", 0.14], ["F#4", 0.28], ["A4", 0.56], ["D5", 0.9]].map(([n, t], i) => {
    const long = i === 4, d = i === 0 || i === 1 ? 0.1 : i === 2 ? 0.2 : i === 3 ? 0.3 : 0.55
    return at(t, brass(n, d, 0.8, 0.012, long ? 0.45 : 0.08))
  }),
  at(0.9, brass("A4", 0.55, 0.65, 0.012, 0.3), brass("F#4", 0.55, 0.5, 0.012, 0.3), brass("D3", 0.55, 0.8, 0.012, 0.3), bell("D6", 0.7, 0.5, 4),
    drum(100, 1, 414), thump(100, 40, 0.5, 1),
    noise({ color: "white", dur: 0.5, env: [0.002, 0.4, 0.2, 0.4], filter: { type: "hp", cutoff: 5000 }, vol: 0.3, seed: 415 })))

// Defeat, about 1.5 s: a slow brass fall in D minor and a hollow drum.
sfx("defeat", { vol: 1, dur: 1.95, fx: [reverb({ size: 0.33, mix: 0.24 }), drive({ amount: 2.2 }), LIM(0.7)] },
  crack(1500, 0.6, 420, 0.02),
  drum(90, 1, 421), at(0.5, drum(75, 0.9, 422)),
  [["A4", 0, 0.3], ["F4", 0.34, 0.3], ["D4", 0.68, 0.5]].map(([n, t, d], i) =>
    at(t, brass(n, d, 0.8, 0.02, i === 2 ? 0.2 : 0.1),
      tone({ wave: "fm", freq: n, to: i === 2 ? "A3" : undefined, slide: i === 2 ? 0.6 : undefined, fm: { ratio: 1, index: 2, decay: 0.3 }, dur: d, env: [0.02, 0.1, 0.6, 0.2], vol: 0.5 }))),
  at(0.68, brass("D3", 0.5, 0.7, 0.02, 0.3), thump(80, 30, 0.6, 1),
    noise({ color: "brown", dur: 0.5, env: [0.002, 0.3, 0.3, 0.3], filter: { type: "lp", from: 1200, to: 100 }, vol: 0.8, seed: 423 })))

// UI click: a tiny wooden tick, the quietest sound in the kit.
sfx("ui_click", { vol: 1, fx: [LIM(0.35)] },
  noise({ dur: 0.01, env: [0.0004, 0.01, 0, 0.01], filter: { type: "bp", cutoff: 3200, q: 2 }, vol: 0.9, seed: 430 }),
  tone({ wave: "triangle", freq: 720, to: 500, slide: 0.025, dur: 0.03, env: [0.0005, 0.025, 0, 0.012], vol: 0.8 }))
