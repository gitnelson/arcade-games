// Flag Rush sprites. Palette is orange, plum and cool grays; recolor here and rebuild to re-skin.
pal({
  k: "#14060f",                                  // outline (darkest plum)
  o: "#FD5108", O: "#B03A06", p: "#FFAA72",      // orange: base, shadow, light
  y: "#FFB600", Y: "#C27A00", c: "#FFE9C9",      // overdrive gold: base, shadow, light
  w: "#ffffff", l: "#CBD1D6", g: "#7D848F", G: "#3D434A",   // white and cool grays
  m: "#7a3a66", M: "#3a1230"                     // plum: light, dark
})
ramps("kOop", "kYyc", "kGglw", "kMm")

// The scanner: an orange core with a barrel on each side. Light comes from the top-left.
sprite("scanner", { w: 17, h: 17, outline: "k" },
  rect(7, 0, 3, 4, "g"), rect(7, 13, 3, 4, "G"), rect(0, 7, 4, 3, "g"), rect(13, 7, 4, 3, "G"),
  vline(7, 0, 4, "l"), hline(0, 7, 4, "l"),
  circ(8, 8, 5, "O"), circ(8, 8, 4, "o"), circ(7, 7, 2, "p"),
  circ(8, 8, 2, "w"), px(9, 9, "l"), px(8, 9, "l"), px(9, 8, "l"), px(5, 5, "c"))
sprite("scanner_gold", { base: "scanner", swap: { o: "y", O: "Y", p: "c" } })

// Noise 1: a block of static with two dead pixels for eyes.
sprite("noise_static", { w: 11, h: 11, outline: "k" },
  rect(0, 0, 11, 11, "g"), hline(0, 0, 11, "l"), vline(0, 0, 11, "l"), hline(0, 10, 11, "G"), vline(10, 0, 11, "G"),
  rect(2, 3, 2, 3, "k"), rect(7, 3, 2, 3, "k"), px(2, 3, "w"), px(7, 3, "w"),
  hline(2, 8, 2, "G"), hline(5, 8, 1, "G"), hline(7, 8, 2, "G"), px(4, 7, "G"), px(6, 7, "G"),
  px(9, 0, "_"), px(10, 0, "_"), px(10, 1, "_"), px(0, 9, "_"), px(1, 10, "_"), px(0, 10, "_"))

// Noise 2: a junk entry, a torn page with scribbled lines.
sprite("noise_junk", { w: 10, h: 12, outline: "k" },
  rect(0, 0, 10, 12, "l"), vline(0, 0, 12, "w"), hline(0, 0, 7, "w"), vline(9, 3, 9, "g"), hline(1, 11, 9, "g"),
  rect(7, 0, 3, 3, "_"),
  hline(2, 4, 5, "G"), hline(2, 6, 6, "G"), hline(2, 8, 3, "G"), hline(6, 8, 2, "m"),
  px(2, 10, "_"), px(3, 11, "_"), px(6, 11, "_"), px(7, 11, "_"))

// Noise 3: a plum glitch bug, a diamond with a bright stare.
sprite("noise_bug", { w: 11, h: 11, outline: "k" },
  poly([5, 0, 6, 0, 11, 5, 11, 6, 6, 11, 5, 11, 0, 6, 0, 5], "M"),
  poly([5, 1, 6, 1, 8, 3, 3, 3], "m"), hline(2, 4, 3, "m"), px(1, 5, "m"),
  rect(3, 5, 2, 2, "w"), rect(6, 5, 2, 2, "w"), px(4, 6, "k"), px(7, 6, "k"))

// Noise 4: a spiked cross with a hollow core.
sprite("noise_spike", { w: 11, h: 11, outline: "k" },
  rect(4, 0, 3, 11, "g"), rect(0, 4, 11, 3, "g"), vline(4, 0, 4, "l"), hline(0, 4, 4, "l"), vline(6, 7, 4, "G"), hline(7, 6, 4, "G"),
  rect(3, 3, 5, 5, "G"), hline(3, 3, 5, "g"), vline(3, 3, 5, "g"), rect(4, 4, 3, 3, "k"), px(5, 5, "w"))

sheet("flagrush", ["scanner", "scanner_gold", "noise_*"], { pad: 1 })
