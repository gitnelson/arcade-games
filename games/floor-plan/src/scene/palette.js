// Floor Plan scene: the palette (derived for a warm paper office) and the four moods (one world, re-lit).

export const PAL = {
  page: '#efe2c6',        // the book page beyond the office floor
  pageInk: '#9aa7b4',     // faint plan lines printed on the page
  floorL: '#e6d6b8',      // pale oak planks, light
  floorD: '#d6c19c',      // pale oak planks, dark
  cream: '#f6ecd8',
  creamD: '#e8d8b8',
  kraft: '#c59a68',
  kraftL: '#d8b585',
  kraftD: '#a27748',
  teal: '#5f8f88',
  tealL: '#8db3a8',
  tealD: '#43706b',
  navy: '#3a4b66',
  navyL: '#566b8a',
  navyD: '#28344a',
  orange: '#d9692f',      // the single strong accent: #FD5108 muted for paper
  orangeL: '#eb9a68',
  orangeD: '#b4481c',
  mustard: '#d1a24a',
  sage: '#8a9a62',
  sageD: '#62744a',
  leaf: '#76905a',
  leafD: '#53693f',
  terracotta: '#c0704a',
  wallL: '#ecdfc4',
  wallD: '#dfcca9',
  ink: '#4a3426',
  inkD: '#33231a',
  lamp: '#ffc761',        // warm lamp and lit pane color, constant across moods
  lampOff: '#d9b27a',
};

export const SKIN = ['#f2d2b4', '#e4b892', '#c98f66', '#9a6442', '#7a4c30', '#ebc6a0'];
export const HAIR = { gray: '#a9a49c', brown: '#5a3522', black: '#2e211c', auburn: '#94502c', ginger: '#c0733e', dark: '#3a2a22' };

// Moods re-light the same prints: a canvas grade (when ctx.filter exists), a multiply tint (always), the key
// direction (shading and cast shadows), the shadow and shade colors, the window light, lamps and panes.
export const MOODS = {
  morning: {
    L: [-0.85, 0.95, 0.55], filter: 'saturate(1.04) contrast(1.03) brightness(1.03)', grade: { sat: 1.04, con: 1.03, bri: 1.03 },
    tint: '#e9edf2', tintA: 0.4, shadow: '#5e4a5c', shadowA: 0.5, dark: '#2b2236',
    vignette: ['#2a1d18', 0.06], beam: ['#fff4dc', 0.2], motes: true, lamps: false,
    sky: ['#cfdde0', '#eee6d2'], far: ['#a9bcc0', '#c4cfc8'], ground: '#e6d6b8',
  },
  midday: {
    L: [-0.5, 1.35, 0.45], filter: 'saturate(1.1) contrast(1.06) brightness(1.02)', grade: { sat: 1.1, con: 1.06, bri: 1.02 },
    tint: '#ffffff', tintA: 0, shadow: '#74461f', shadowA: 0.5, dark: '#2a1608',
    vignette: ['#2a1d18', 0.05], beam: ['#fff8e6', 0.24], motes: true, lamps: false,
    sky: ['#bcd6dc', '#e4ecdf'], far: ['#9fb6b8', '#bccbc4'], ground: '#e6d6b8',
  },
  golden: {
    L: [-1.0, 0.62, 0.42], filter: 'saturate(1.12) contrast(1.05)', grade: { sat: 1.12, con: 1.05, bri: 1 },
    tint: '#ffd9a6', tintA: 0.34, shadow: '#4c3150', shadowA: 0.52, dark: '#352246',
    vignette: ['#3a1d14', 0.09], beam: ['#ffd49a', 0.26], motes: true, lamps: false,
    sky: ['#f3b67c', '#f8dcae'], far: ['#c98a6a', '#dba680'], ground: '#e6d6b8',
  },
  night: {
    // re-lit by a darkness sheet with light pools (index.js drawNight), so the prints stay near their day color
    L: [-0.55, 1.0, 0.6], filter: 'saturate(1.06) contrast(1.04)', grade: { sat: 1.06, con: 1.04, bri: 1 },
    tint: '#ffffff', tintA: 0, shadow: '#141c48', shadowA: 0.5, dark: '#10163a',
    vignette: ['#0a0c24', 0.12], beam: null, motes: false, lamps: true,
    sky: ['#1f2a52', '#33406e'], far: ['#141c3c', '#222c52'], ground: '#e6d6b8',
    night: { dark: '#4b5fc0', alpha: 1, warm: '#ffb054', pool: 2.4,
      finale: { night: { dark: '#5a64b4', alpha: 1, warm: '#ffad4e', pool: 3.3, wash: 0.16 }, vignette: ['#1a0c14', 0.06] } },
  },
};
