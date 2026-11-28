// Long Odds music: one 8-bar loop in D minor at 150 bpm (12.8 s), rendered as four stems of
// identical length that layer. The names are the ones shared/audio.js plays, in its order:
//   stem_drums  table tension base   drone, low strings and a slow heartbeat
//   stem_bass   pulse                taiko eighths and a plucked bass, added mid-game
//   stem_lead   high tension         tremolo strings and bell glints for late turns
//   stem_arp    finale               brass chords and a timpani roll
// stem_drums opens on a drum hit so the engine can find the true start of the loop.
const S = { bpm: 150, bars: 8, vol: 0.9 }

// Dm | Dm | Bb | A | Dm | Gm | Bb | A
const roots = ["D", "D", "Bb", "A", "Dm", "Gm", "Bb", "A"].map((c) => c.replace("m", ""))
const symbols = ["Dm", "Dm", "Bb", "A", "Dm", "Gm", "Bb", "A"]
const bar = (tokens) => tokens.join(" ")
const hold = (n, steps = 16) => [n, ...Array(steps - 1).fill("-")].join(" ")

inst("m_drone", { wave: "saw", env: [0.5, 0.2, 0.9, 0.6], filter: { type: "lp", cutoff: 420, q: 1 }, vol: 0.5 })
inst("m_drone_sub", { wave: "sine", env: [0.4, 0.2, 0.9, 0.6], vol: 0.6 })
inst("m_string", { wave: "saw", env: [0.35, 0.2, 0.85, 0.5], filter: { type: "lp", cutoff: 1800, q: 1 }, vibrato: { rate: 5.5, depth: 0.12, delay: 0.3 }, vol: 0.28 })
inst("m_heart", (f, d, a) => [
  tone({ wave: "sine", freq: 95, to: 48, slide: 0.18, dur: 0.22, env: [0.0008, 0.15, 0.2, 0.08], vol: a ? 1 : 0.65 }),
  tone({ wave: "triangle", freq: 210, to: 130, slide: 0.08, dur: 0.1, env: [0.0005, 0.07, 0, 0.03], vol: a ? 0.45 : 0.25 }),
  noise({ dur: 0.04, env: [0.0005, 0.04, 0, 0.03], filter: { type: "bp", cutoff: 700, q: 1.2 }, vol: a ? 0.5 : 0.25, seed: 501 })])

// Base: the drone holds each chord's root, strings sit a fifth above, the heart beats lub-dub.
const droneNotes = [["D2", 2], ["Bb1", 1], ["A1", 1], ["D2", 1], ["G1", 1], ["Bb1", 1], ["A1", 1]]
const drone = droneNotes.map(([n, bars]) => hold(n, 16 * bars)).join(" | ")
const strNotes = [["A3", 2], ["F3", 1], ["E3", 1], ["A3", 1], ["D3", 1], ["F3", 1], ["E3", 1]]
const strings = strNotes.map(([n, bars]) => hold(n, 16 * bars)).join(" | ")
const heart = Array.from({ length: 8 }, () => "X . . x . . . . . . . . . . . .").join(" | ")
song("stem_drums", { ...S, fx: [chorus({ rate: 0.4, depth: 0.004, mix: 0.3 }), reverb({ size: 0.6, mix: 0.18 }), limiter({ ceiling: 0.7 })] },
  track("m_heart", heart, { vol: 0.9 }),
  track("m_drone", drone, { vol: 0.9 }), track("m_drone_sub", drone, { vol: 0.9 }),
  track("m_string", strings, { vol: 0.8 }))

// Pulse: steady taiko eighths with an accent on each beat, and a plucked bass on the root.
inst("m_taiko", (f, d, a) => [
  tone({ wave: "sine", freq: 130, to: 62, slide: 0.12, dur: 0.15, env: [0.0006, 0.1, 0.1, 0.05], vol: a ? 1 : 0.6 }),
  tone({ wave: "triangle", freq: 260, to: 150, slide: 0.06, dur: 0.07, env: [0.0004, 0.05, 0, 0.02], vol: a ? 0.5 : 0.25 }),
  noise({ dur: 0.03, env: [0.0004, 0.03, 0, 0.02], filter: { type: "bp", cutoff: 1100, q: 1.2 }, vol: a ? 0.45 : 0.2, seed: 511 })])
inst("m_pluck", { wave: "triangle", env: [0.002, 0.12, 0.2, 0.08], filter: { type: "lp", cutoff: 900, q: 1 }, vol: 0.7 })
inst("m_pluck_body", { wave: "fm", fm: { ratio: 1, index: 1.5, decay: 0.15 }, env: [0.002, 0.1, 0.2, 0.06], vol: 0.35 })
const taiko = Array.from({ length: 8 }, () => "X . x . X . x . X . x . X . x .").join(" | ")
const pluckBar = (r) => `${r} . . . . . ${r} . . . ${r} . . . . .`
const pluck = roots.map((r) => pluckBar(r + "2")).join(" | ")
song("stem_bass", { ...S, vol: 0.62, fx: [drive({ amount: 1.5 }), reverb({ size: 0.4, mix: 0.1 }), limiter({ ceiling: 0.7 })] },
  track("m_taiko", taiko, { vol: 0.85 }), track("m_pluck", pluck), track("m_pluck_body", pluck))

// High tension: tremolo strings that lean on the half step, and cold bell glints.
inst("m_high", { wave: "saw", env: [0.4, 0.2, 0.85, 0.5], filter: { type: "lp", cutoff: 3200, q: 1.2 }, tremolo: { rate: 6.5, depth: 0.35 }, vibrato: { rate: 5.5, depth: 0.15, delay: 0.3 }, vol: 0.26 })
inst("m_glint", { wave: "fm", fm: { ratio: 3.5, index: 3.5, decay: 0.5 }, env: [0.001, 0.4, 0.1, 0.6], vol: 0.3 })
const high = [
  hold("A4", 16),
  hold("Bb4", 8) + " " + hold("A4", 8),
  hold("D5", 16),
  hold("E5", 8) + " " + hold("C#5", 8),
  hold("F5", 16),
  hold("Eb5", 8) + " " + hold("D5", 8),
  hold("D5", 16),
  hold("E5", 8) + " " + hold("C#5", 8),
].join(" | ")
const glint = ["A6", "D7", "F6", "E7", "A6", "G6", "F6", "C#7"].map((n, i) => (i % 2 ? ". . . . . . . . . . . . " + n + " . . ." : ". . . . . . . . " + n + " . . . . . . .")).join(" | ")
song("stem_lead", { ...S, vol: 2.0, fx: [chorus({ rate: 0.5, depth: 0.004, mix: 0.4 }), delay({ time: 0.3, feedback: 0.35, mix: 0.2, pingpong: true }), reverb({ size: 0.65, mix: 0.2 }), limiter({ ceiling: 0.7 })] },
  track("m_high", high), track("m_high", high, { transpose: 7, vol: 0.6 }), track("m_glint", glint, { vol: 0.8 }))

// Finale: brass chords on beats one and three, and a timpani roll that builds into bars 4 and 8.
inst("m_brass", { wave: "fm", fm: { ratio: 1, index: 3, decay: 0 }, env: [0.06, 0.15, 0.8, 0.25], filter: { type: "lp", cutoff: 2600, q: 1 }, vol: 0.3 })
inst("m_brass_saw", { wave: "saw", env: [0.06, 0.15, 0.8, 0.25], filter: { type: "lp", cutoff: 1800, q: 1.2 }, vol: 0.18 })
inst("m_timp", (f, d, a) => [
  tone({ wave: "sine", freq: 110, to: 70, slide: 0.1, dur: 0.12, env: [0.0006, 0.09, 0.1, 0.04], vol: a ? 1 : 0.55 }),
  noise({ dur: 0.04, env: [0.0004, 0.04, 0, 0.03], filter: { type: "bp", cutoff: 800, q: 1 }, vol: a ? 0.4 : 0.22, seed: 521 })])
const octs = { Dm: 3, Bb: 2, A: 2, Gm: 2 }
const chordBar = (s) => chord(s, octs[s]) + " - - - - - - - " + chord(s, octs[s]) + " - - - - - - -"
const brassChords = symbols.map(chordBar).join(" | ")
const rollBar = (b) => (b === 3 || b === 7 ? ". . . . . . . . x x x x X X X X" : "X . . . . . . . . . . . . . . .")
const roll = Array.from({ length: 8 }, (_, b) => rollBar(b)).join(" | ")
song("stem_arp", { ...S, vol: 0.45, fx: [reverb({ size: 0.6, mix: 0.2 }), drive({ amount: 1.6 }), limiter({ ceiling: 0.7 })] },
  track("m_brass", brassChords), track("m_brass_saw", brassChords), track("m_timp", roll, { vol: 0.9 }))
