// Floor Plan scene: the palette (derived for a warm paper office) and the four moods (one world, re-lit).

export const PAL = {
  // brand wash, built the paper way: cool gray card families, one tangerine accent, warm near-white paper,
  // a dark ink instead of black, cream instead of white
  page: '#f2e5db',        // the book page beyond the office floor (the #FFF1EA family, a step darker, with fiber)
  pageInk: '#a1a8b3',     // faint plan lines printed on the page
  floorL: '#f1e5da',      // pale warm planks, light
  floorD: '#e3d4c7',      // pale warm planks, dark
  cream: '#fbf4ee',
  creamD: '#ebe0d6',
  kraft: '#cdb79f',       // desk wood: a warm neutral, pulled paler and less yellow to sit with the grays
  kraftL: '#e0d1c0',
  kraftD: '#a8937d',
  teal: '#7d848f',        // the old teal role: cool mid gray (bodies)
  tealL: '#b5bcc4',       // pale gray (panels)
  tealD: '#5b626b',
  navy: '#3d434a',        // the old navy role: charcoal (the darkest pieces)
  navyL: '#6a717b',
  navyD: '#23262b',
  orange: '#f2581a',      // tangerine #FD5108, a hair matte for paper
  orangeL: '#fe7c39',
  orangeD: '#c9440f',
  orangeP: '#ffaa72',
  mustard: '#ffaa72',     // the second warm note becomes the tangerine's pale tint
  sage: '#8a9a62',
  sageD: '#62744a',
  leaf: '#76905a',
  leafD: '#53693f',
  terracotta: '#cbd1d6',  // plant pots go pale gray
  wallL: '#eef0f2',       // pale cool gray paper walls
  wallD: '#dee2e6',
  ink: '#2b2f34',
  inkD: '#23262b',
  lamp: '#ffc761',        // warm lamp and lit pane color, constant across moods
  lampOff: '#d9b27a',
  gray1: '#cbd1d6', gray2: '#a1a8b3', gray3: '#7d848f',
};

export const SKIN = ['#f2d2b4', '#e4b892', '#c98f66', '#9a6442', '#7a4c30', '#ebc6a0'];
export const HAIR = { gray: '#a9a49c', brown: '#5a3522', black: '#2e211c', auburn: '#94502c', ginger: '#c0733e', dark: '#3a2a22' };

// Moods re-light the same prints: a canvas grade (when ctx.filter exists), a multiply tint (always), the key
// direction (shading and cast shadows), the shadow and shade colors, the window light, lamps and panes.
export const MOODS = {
  morning: {
    L: [-0.85, 0.95, 0.55], filter: 'saturate(1.04) contrast(1.03) brightness(1.03)', grade: { sat: 1.04, con: 1.03, bri: 1.03 },
    tint: '#eef1f4', tintA: 0.22, shadow: '#58534f', shadowA: 0.5, dark: '#25262a',
    vignette: ['#2a1d18', 0.06], beam: ['#fff4dc', 0.2], motes: true, lamps: false,
    sky: ['#d6e1e6', '#f2ece6'], far: ['#b5bcc4', '#cbd1d6'], ground: '#e6d6b8',
  },
  midday: {
    L: [-0.5, 1.35, 0.45], filter: 'saturate(1.1) contrast(1.06) brightness(1.02)', grade: { sat: 1.1, con: 1.06, bri: 1.02 },
    tint: '#ffffff', tintA: 0, shadow: '#605852', shadowA: 0.5, dark: '#262422',
    vignette: ['#2a1d18', 0.05], beam: ['#fff8e6', 0.24], motes: true, lamps: false,
    sky: ['#c5dbe4', '#eef1f2'], far: ['#a1a8b3', '#c3c9cf'], ground: '#e6d6b8',
  },
  golden: {
    L: [-1.0, 0.62, 0.42], filter: 'saturate(1.12) contrast(1.05)', grade: { sat: 1.12, con: 1.05, bri: 1 },
    tint: '#ffd0ae', tintA: 0.34, shadow: '#4f4648', shadowA: 0.52, dark: '#302729',
    vignette: ['#3a1d14', 0.09], beam: ['#ffc9a0', 0.26], motes: true, lamps: false,
    sky: ['#ffaa72', '#ffe1cc'], far: ['#a1928c', '#c2b2aa'], ground: '#e6d6b8',
  },
  night: {
    // re-lit by a darkness sheet with light pools (index.js drawNight), so the prints stay near their day color
    L: [-0.55, 1.0, 0.6], filter: 'saturate(1.06) contrast(1.04)', grade: { sat: 1.06, con: 1.04, bri: 1 },
    tint: '#ffffff', tintA: 0, shadow: '#16181b', shadowA: 0.5, dark: '#131417',
    vignette: ['#0b0c0e', 0.12], beam: null, motes: false, lamps: true,
    sky: ['#1d2740', '#2e3a58'], far: ['#17191c', '#23262b'], ground: '#e6d6b8',
    night: { dark: '#4a4e56', alpha: 1, warm: '#ffa85a', pool: 2.4,
      finale: { night: { dark: '#615a58', alpha: 1, warm: '#ffa64e', pool: 3.4, wash: 0.2 }, vignette: ['#140c0a', 0.06] } },
  },
};
