// Flag Rush music: one 8-bar loop in A minor at 150 bpm, rendered as four stems of identical
// length so the game can fade them in and out with the weapon level.
//   L1 drums | L2 + bass | L3 + lead | L4-5 + arp
const BPM = 150, BARS = 8
const S = { bpm: BPM, bars: BARS, vol: 0.9 }

inst("m_bass", { wave: "saw", env: [0.002, 0.08, 0.7, 0.04], filter: { type: "lp", cutoff: 1400, q: 2 }, vol: 0.55 })
inst("m_sub", { wave: "square", duty: 0.5, env: [0.002, 0.06, 0.6, 0.04], vol: 0.3 })
inst("m_lead", { wave: "square", duty: 0.25, env: [0.003, 0.08, 0.6, 0.08], vol: 0.36, vibrato: { rate: 6.5, depth: 0.18, delay: 0.12 } })
inst("m_harm", { wave: "triangle", env: [0.003, 0.08, 0.6, 0.08], vol: 0.3 })
inst("m_arp", { wave: "square", duty: 0.125, env: [0.001, 0.03, 0.3, 0.03], vol: 0.45 })

// Am | Am | F | G | Am | Am | F | E
const roots = ["A", "A", "F", "G", "A", "A", "F", "E"]
const oct = (n, o) => n + o

song("stem_drums", { ...S, fx: [drive({ amount: 1.6 }), limiter({ ceiling: 0.8 })] },
  track("kick", "X . . . x . . . X . x . x . . . | X . . . x . . . X . x . x . x x", { vol: 1 }),
  track("snare", ". . . . X . . . . . . . X . . . | . . . . X . . . . . . . X . x X", { vol: 0.8 }),
  track("hat", "x . x x x . x x x . x x x . x x", { vol: 0.45 }),
  track("openhat", ". . . . . . . . . . . . . . x .", { vol: 0.35 }))

const bassBar = (r) => {
  const lo = oct(r, r === "A" || r === "G" ? 1 : 2), hi = oct(r, r === "A" || r === "G" ? 2 : 3)
  return `${lo} . ${lo} ${hi} . ${lo} . ${lo} ${lo} . ${hi} . ${lo} ${lo} ${hi} .`
}
const bass = roots.map(bassBar).join(" | ")
song("stem_bass", { ...S, fx: [drive({ amount: 2 }), limiter({ ceiling: 0.75 })] },
  track("m_bass", bass, { transpose: 12 }), track("m_sub", bass, { transpose: 12 }))

const lead = [
  "A4 . . C5 . . E5 . A5 - . G5 . E5 . .",
  "A4 . . C5 . . E5 . G5 - E5 . D5 . C5 .",
  "F4 . . A4 . . C5 . F5 - . E5 . C5 . .",
  "G4 . . B4 . . D5 . G5 - D5 . B4 . D5 .",
  "A4 . . C5 . . E5 . A5 - . C6 . A5 . .",
  "E5 . G5 . A5 . C6 . B5 - A5 . G5 . E5 .",
  "F5 - . A5 . C6 . . A5 - F5 . C5 . F5 .",
  "E5 - . G#5 . B5 . . E6 - - - . . . .",
].join(" | ")
song("stem_lead", { ...S, fx: [delay({ time: 0.2, feedback: 0.25, mix: 0.18, pingpong: true }), limiter({ ceiling: 0.7 })] },
  track("m_lead", lead), track("m_harm", lead, { transpose: -12, vol: 0.8 }))

const tri = { A: ["A5", "C6", "E6"], F: ["F5", "A5", "C6"], G: ["G5", "B5", "D6"], E: ["E5", "G#5", "B5"] }
const arp = roots.map((r) => { const t = tri[r]; return [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1].map((i) => t[i]).join(" ") }).join(" | ")
song("stem_arp", { ...S, fx: [limiter({ ceiling: 0.6 })] }, track("m_arp", arp))
