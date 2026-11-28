// Flag Rush sound kit. Every impact is three layers: a noise transient (the crack), a tonal body
// (the note you remember) and a low thump. Bodies sit above 200 Hz and get tanh drive so laptop
// speakers, which drop everything under ~200 Hz, still carry the hit. Each sound ends in a limiter.

const LIM = limiter({ ceiling: 0.7 })          // -3 dBFS: loud, with room for the runtime bus
const click = (cut = 5000, vol = 0.9, seed = 1) =>
  noise({ dur: 0.012, env: [0.0005, 0.02, 0, 0.015], filter: { type: "hp", cutoff: cut }, vol, seed })

// ------------------------------------------------------------------ shots (weapon levels 1-5)

// L1-2: a tight zap. Three takes so rapid fire never repeats exactly.
;[0, 1, 2].forEach((i) =>
  sfx("shot_" + (i + 1), { vol: 0.9, fx: [drive({ amount: 2.2 }), LIM] },
    click(4500 + i * 600, 0.8, 20 + i),
    tone({ wave: "square", duty: 0.25, freq: 1500 + i * 90, to: 320, slide: 0.07, dur: 0.07, env: [0.0005, 0.04, 0.25, 0.03], vol: 0.8 }),
    tone({ wave: "triangle", freq: 420, to: 210, slide: 0.05, dur: 0.05, env: [0.0005, 0.04, 0, 0.02], vol: 0.7 })))

// L3-4: a beam. Saw with a falling filter, a sub push and a hiss tail.
sfx("beam", { vol: 0.95, fx: [drive({ amount: 2.6 }), LIM] },
  click(3500, 1, 31),
  tone({ wave: "saw", freq: 880, to: 220, slide: 0.22, dur: 0.22, env: [0.001, 0.08, 0.5, 0.08], filter: { type: "lp", from: 7000, to: 900, q: 2 }, vol: 0.8 }),
  tone({ wave: "square", duty: 0.5, freq: 440, to: 110, slide: 0.2, dur: 0.2, env: [0.001, 0.1, 0.4, 0.06], vol: 0.5 }),
  noise({ color: "white", dur: 0.2, env: [0.001, 0.12, 0.2, 0.08], filter: { type: "bp", from: 6000, to: 1500, q: 1.5 }, vol: 0.45, seed: 32 }))

// L5 overdrive: the beam plus a chord stab and a long crushed tail.
sfx("overdrive", { vol: 1, fx: [crush({ bits: 9, rate: 22050 }), drive({ amount: 3 }), LIM] },
  click(3000, 1, 41),
  tone({ wave: "saw", freq: 1320, to: 165, slide: 0.35, dur: 0.35, env: [0.001, 0.1, 0.6, 0.12], filter: { type: "lp", from: 9000, to: 700, q: 3 }, vol: 0.8 }),
  tone({ wave: "square", duty: 0.25, freq: "A4", dur: 0.3, arp: { notes: [0, 7, 12, 19], rate: 0.025 }, env: [0.001, 0.08, 0.6, 0.12], vol: 0.55 }),
  tone({ wave: "sine", freq: 220, to: 55, slide: 0.3, dur: 0.3, env: [0.001, 0.15, 0.5, 0.1], vol: 0.9 }),
  noise({ color: "white", dur: 0.35, env: [0.001, 0.2, 0.25, 0.15], filter: { type: "hp", cutoff: 2500 }, vol: 0.4, seed: 42 }))

// ------------------------------------------------------------------ kills and damage

// Small pop: three takes at different pitches.
;[0, 1, 2].forEach((i) =>
  sfx("kill_" + (i + 1), { vol: 0.95, fx: [drive({ amount: 2.4 }), LIM] },
    click(2500, 1, 50 + i),
    noise({ color: "white", dur: 0.07, env: [0.0005, 0.06, 0, 0.05], filter: { type: "bp", from: 3200 - i * 300, to: 700, q: 1 }, vol: 0.9, seed: 53 + i }),
    tone({ wave: "square", duty: 0.5, freq: 520 + i * 70, to: 180, slide: 0.09, dur: 0.09, env: [0.0005, 0.06, 0.2, 0.04], vol: 0.7 }),
    tone({ wave: "sine", freq: 190, to: 60, slide: 0.1, dur: 0.1, env: [0.0005, 0.08, 0, 0.04], vol: 0.9 })))

// Big kill (several at once, or a boss piece): longer body, crushed rumble.
sfx("kill_big", { vol: 1, fx: [crush({ bits: 8, rate: 16000 }), drive({ amount: 2.8 }), LIM] },
  click(2000, 1, 60),
  noise({ color: "white", dur: 0.16, env: [0.0005, 0.1, 0.3, 0.12], filter: { type: "lp", from: 9000, to: 600 }, vol: 0.9, seed: 61 }),
  noise({ color: "brown", dur: 0.4, env: [0.001, 0.2, 0.4, 0.3], filter: { type: "lp", from: 2500, to: 180 }, vol: 0.9, seed: 62 }),
  tone({ wave: "square", duty: 0.5, freq: 330, to: 82, slide: 0.25, dur: 0.25, env: [0.0005, 0.1, 0.4, 0.1], vol: 0.6 }),
  tone({ wave: "sine", freq: 160, to: 40, slide: 0.3, dur: 0.35, env: [0.0005, 0.15, 0.4, 0.15], vol: 1 }))

// Breach: something reached the scanner. Falling, ugly, unmistakably bad.
sfx("breach", { vol: 1, fx: [crush({ bits: 6, rate: 9000 }), drive({ amount: 3 }), LIM] },
  click(1500, 1, 70),
  tone({ wave: "saw", freq: 480, to: 95, slide: 0.3, dur: 0.3, env: [0.0005, 0.1, 0.6, 0.1], vol: 0.8 }),
  tone({ wave: "square", duty: 0.5, freq: 466, to: 92, slide: 0.3, dur: 0.3, env: [0.0005, 0.1, 0.6, 0.1], vol: 0.5 }),
  noise({ color: "brown", dur: 0.3, env: [0.0005, 0.15, 0.4, 0.15], filter: { type: "lp", from: 3000, to: 250 }, vol: 0.9, seed: 71 }))

// Jam: fired at an empty side. A dry dead click, quieter than everything else on purpose.
sfx("jam", { vol: 0.6, fx: [LIM] },
  noise({ dur: 0.02, env: [0.0005, 0.02, 0, 0.01], filter: { type: "bp", cutoff: 1800, q: 3 }, vol: 1, seed: 80 }),
  tone({ wave: "square", duty: 0.125, freq: 150, dur: 0.04, env: [0.0005, 0.03, 0, 0.02], vol: 0.8 }),
  at(0.06, tone({ wave: "square", duty: 0.125, freq: 120, dur: 0.04, env: [0.0005, 0.03, 0, 0.02], vol: 0.7 })))

// ------------------------------------------------------------------ the card boss

// Arrival: time slows. A riser cut off by a heavy hit.
sfx("boss_arrive", { vol: 1, fx: [reverb({ size: 0.6, mix: 0.2 }), drive({ amount: 2 }), LIM] },
  noise({ color: "white", dur: 0.4, env: [0.3, 0.05, 1, 0.02], filter: { type: "bp", from: 400, to: 6000, q: 2 }, vol: 0.5, seed: 90 }),
  tone({ wave: "saw", freq: 110, to: 440, slide: 0.4, dur: 0.4, env: [0.25, 0.05, 1, 0.02], vol: 0.5 }),
  at(0.42, click(1500, 1, 91),
    tone({ wave: "square", duty: 0.5, freq: 220, to: 110, slide: 0.3, dur: 0.4, env: [0.0005, 0.15, 0.5, 0.25], vol: 0.8 }),
    tone({ wave: "sine", freq: 150, to: 45, slide: 0.35, dur: 0.4, env: [0.0005, 0.2, 0.4, 0.2], vol: 1 }),
    noise({ color: "brown", dur: 0.3, env: [0.0005, 0.2, 0.2, 0.2], filter: { type: "lp", cutoff: 1200 }, vol: 0.7, seed: 92 })))

// Right answer: detonation, then a rising major arpeggio. The best sound in the game.
sfx("flag_right", { vol: 1, fx: [reverb({ size: 0.5, mix: 0.18 }), drive({ amount: 2.4 }), LIM] },
  click(2000, 1, 100),
  noise({ color: "white", dur: 0.25, env: [0.0005, 0.15, 0.3, 0.2], filter: { type: "lp", from: 10000, to: 500 }, vol: 0.9, seed: 101 }),
  tone({ wave: "sine", freq: 180, to: 45, slide: 0.35, dur: 0.4, env: [0.0005, 0.2, 0.4, 0.15], vol: 1 }),
  ["A4", "C#5", "E5", "A5", "C#6", "E6"].map((n, i) =>
    at(0.08 + i * 0.055, tone({ wave: "square", duty: 0.25, freq: n, dur: 0.07, env: [0.001, 0.03, 0.6, 0.06], vol: 0.6 }))),
  at(0.42, tone({ wave: "square", duty: 0.5, freq: "A5", dur: 0.3, env: [0.001, 0.1, 0.6, 0.3], vibrato: { rate: 8, depth: 0.2 }, vol: 0.55 }),
    tone({ wave: "triangle", freq: "E5", dur: 0.3, env: [0.001, 0.1, 0.6, 0.3], vol: 0.5 })))

// Wrong answer: a detuned buzz falling a tritone, with the card shattering.
sfx("flag_wrong", { vol: 1, fx: [crush({ bits: 6, rate: 8000 }), drive({ amount: 3 }), LIM] },
  click(1200, 1, 110),
  tone({ wave: "saw", freq: "A3", to: "D#3", slide: 0.35, dur: 0.4, env: [0.001, 0.1, 0.7, 0.12], vol: 0.8 }),
  tone({ wave: "saw", freq: 233, to: 160, slide: 0.35, dur: 0.4, env: [0.001, 0.1, 0.7, 0.12], vol: 0.7 }),
  tone({ wave: "square", duty: 0.5, freq: "A4", to: "D#4", slide: 0.35, dur: 0.4, env: [0.001, 0.1, 0.5, 0.1], vol: 0.4 }),
  noise({ color: "white", dur: 0.12, env: [0.0005, 0.1, 0, 0.08], filter: { type: "hp", cutoff: 2500 }, vol: 0.7, seed: 111 }),
  [0.1, 0.16, 0.21, 0.27].map((t, i) => at(t, noise({ dur: 0.02, env: [0.0005, 0.02, 0, 0.02], filter: { type: "bp", cutoff: 3500 - i * 500, q: 4 }, vol: 0.6, seed: 112 + i }))))

// ------------------------------------------------------------------ weapon ladder

// Level up: a power chord sweep. Pitched per level at runtime.
sfx("level_up", { vol: 0.95, fx: [reverb({ size: 0.4, mix: 0.15 }), drive({ amount: 2 }), LIM] },
  click(4000, 0.8, 120),
  tone({ wave: "square", duty: 0.25, freq: "E4", to: "E6", slide: 0.22, dur: 0.24, arp: { notes: [0, 7, 12], rate: 0.03 }, env: [0.001, 0.05, 0.8, 0.05], vol: 0.7 }),
  tone({ wave: "saw", freq: 165, to: 660, slide: 0.22, dur: 0.24, env: [0.001, 0.05, 0.7, 0.05], filter: { type: "lp", from: 800, to: 8000, q: 3 }, vol: 0.5 }),
  at(0.25, tone({ wave: "square", duty: 0.5, freq: "E6", dur: 0.22, env: [0.001, 0.08, 0.6, 0.25], vol: 0.6 }),
    tone({ wave: "square", duty: 0.5, freq: "B5", dur: 0.22, env: [0.001, 0.08, 0.6, 0.25], vol: 0.45 }),
    noise({ dur: 0.05, env: [0.0005, 0.05, 0, 0.1], filter: { type: "hp", cutoff: 6000 }, vol: 0.5, seed: 121 })))

// Level down: the same shape upside down, losing power.
sfx("level_down", { vol: 0.9, fx: [crush({ bits: 7, rate: 11025 }), drive({ amount: 2 }), LIM] },
  tone({ wave: "square", duty: 0.25, freq: "E5", to: "E3", slide: 0.4, dur: 0.42, arp: { notes: [0, -5, -12], rate: 0.05 }, env: [0.001, 0.1, 0.7, 0.1], vol: 0.7 }),
  tone({ wave: "saw", freq: 330, to: 82, slide: 0.4, dur: 0.42, env: [0.001, 0.1, 0.6, 0.1], filter: { type: "lp", from: 5000, to: 400, q: 2 }, vol: 0.6 }))

// ------------------------------------------------------------------ flow

sfx("wave_clear", { vol: 0.85, fx: [delay({ time: 0.09, feedback: 0.3, mix: 0.25, pingpong: true }), LIM] },
  ["E5", "A5", "E6"].map((n, i) => at(i * 0.07, tone({ wave: "square", duty: 0.25, freq: n, dur: 0.07, env: [0.001, 0.03, 0.6, 0.08], vol: 0.8 }))))

sfx("start", { vol: 0.95, fx: [reverb({ size: 0.4, mix: 0.15 }), drive({ amount: 2 }), LIM] },
  ["A3", "A3", "A4"].map((n, i) => at(i * 0.16, click(3000, 0.7, 130 + i),
    tone({ wave: "square", duty: 0.5, freq: n, dur: i === 2 ? 0.35 : 0.09, env: [0.001, 0.05, 0.7, i === 2 ? 0.3 : 0.05], vol: 0.8 }),
    tone({ wave: "sine", freq: 150, to: 60, slide: 0.1, dur: 0.1, env: [0.0005, 0.08, 0, 0.04], vol: 0.9 }))))

// Last-10-seconds tick: sharp and high so it cuts through the music.
sfx("warn", { vol: 0.75, fx: [LIM] },
  tone({ wave: "square", duty: 0.125, freq: "A6", dur: 0.04, env: [0.0005, 0.03, 0.3, 0.03], vol: 1 }),
  tone({ wave: "square", duty: 0.125, freq: "A5", dur: 0.04, env: [0.0005, 0.03, 0.3, 0.03], vol: 0.6 }))

sfx("tick", { vol: 0.6, fx: [LIM] },
  click(3000, 0.8, 140), tone({ wave: "square", duty: 0.25, freq: "E6", dur: 0.03, env: [0.0005, 0.02, 0.4, 0.03], vol: 0.9 }))

// Time up: a slam, then a victory phrase.
sfx("end", { vol: 1, fx: [reverb({ size: 0.6, mix: 0.2 }), drive({ amount: 2 }), LIM] },
  click(2000, 1, 150),
  noise({ color: "brown", dur: 0.4, env: [0.0005, 0.25, 0.3, 0.3], filter: { type: "lp", from: 4000, to: 200 }, vol: 0.9, seed: 151 }),
  tone({ wave: "sine", freq: 170, to: 42, slide: 0.4, dur: 0.45, env: [0.0005, 0.2, 0.4, 0.2], vol: 1 }),
  ["A4", "E5", "A5", "C#6", "E6", "C#6", "E6", "A6"].map((n, i) =>
    at(0.3 + i * 0.1, tone({ wave: "square", duty: 0.25, freq: n, dur: i === 7 ? 0.5 : 0.09, env: [0.001, 0.04, 0.6, i === 7 ? 0.5 : 0.06], vibrato: i === 7 ? { rate: 7, depth: 0.25, delay: 0.1 } : undefined, vol: 0.65 }),
      tone({ wave: "triangle", freq: n, dur: i === 7 ? 0.5 : 0.09, env: [0.001, 0.04, 0.6, i === 7 ? 0.5 : 0.06], vol: 0.4 }))))
