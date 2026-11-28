# Flag Rush: handoff to the work machine

## What is here

Paths are inside `games/flag-rush/` unless they start with `shared/` or `scripts/`, which sit at the repo root and serve every game.

| Path | What it is |
|---|---|
| `dist/flag-rush.html` | The game. One self-contained file, about 1 MB. |
| `dist/soundboard.html` | Every sound and the music stems on buttons, with the old AI Pattern Hunter sounds beside them. |
| `dist/graybox.html` | The early plain-shapes mock. Kept for reference only. |
| `src/theme.js` | Brand and text config: title, logo slot, colors, praise words, button labels. |
| `src/cards.js` | The card bank: 4 red-flag patterns, 24 records each. |
| `src/rules.js` | All game rules. No DOM. Waves, weapon ladder, scoring, ranks, boss, modes. |
| `src/ui.js`, `src/game.css`, `src/game.tpl.html` | Screen, effects and input. |
| `shared/audio.js` | Sound engine, shared by all games: master compressor and limiter, pitch variation, music stems. |
| `art/sprites.px.js` | Pixel sprites as code (pxl). |
| `audio/kit.cx.js`, `audio/music.cx.js` | Sound effects and music as code (chirp). |
| `scripts/` (in the game folder) | Card validator and bot simulation. |
| `game.json` | What the root build needs to know: audio files, sprite sheet, pages, checks. |
| `scripts/` (repo root) | Tool setup, audio build, art build, page inliner, and `run.mjs`, which drives them. |
| `tools.lock` (repo root) | The two build tools and the exact commits used. |

## Re-skin without building

Open `games/flag-rush/dist/flag-rush.html` in a text editor. The first `<script>` starts with a block marked `BRAND AND TEXT CONFIG`. Edit it in place:

- `logo`: paste a `data:image/svg+xml;base64,...` URI to show the logo top left.
- `colors`: every color the screen and effects use.
- `praise` and `praiseOn`: the words slammed on a right answer, or `false` to turn them off.
- `title`, `flagLabel`, `clearLabel`.

Sprite colors are baked into the image. To change them, edit the `pal({...})` block in `art/sprites.px.js` and rebuild.

## Rebuild

Needs Node 22.6 or newer, git, npm, and ffmpeg on the PATH. Run from the repo root.

```
npm run setup                 # once: clones pxl and chirp into tools/ at the pinned commits
npm run build -- flag-rush    # audio, art, game, soundboard -> games/flag-rush/dist/
npm run check -- flag-rush    # card validator, then the bot simulation
```

Leave off `-- flag-rush` to build or check every game. Single steps: `node scripts/build-audio.mjs flag-rush`, `node scripts/build-art.mjs flag-rush`, `node scripts/build.mjs flag-rush src/game.tpl.html dist/flag-rush.html`.

The build is repeatable: a copy of the source files alone, set up and built in an empty folder, produced a byte-identical `flag-rush.html`.

pxl and chirp ask for Node 22.18. `scripts/tool.mjs` runs them on 22.6 and up. On 22.18 or newer it still works.

## How the game is tuned

All numbers are at the top of `src/rules.js`.

- Run: 60 seconds of shooting in 8 waves, the clock stops for each record, then a 12-second boss.
- Weapon: starts at level 2. A right call is +1, a wrong call is -1, levels 1 to 5.
- Score: a kill is (10 + chain, capped at 20) x weapon level. A right call is 150 x level. A breach costs 50 x level.
- Rank: set by score, then capped by records called right. The top two ranks need 8 of 8 and 7 of 8.
- Boss: 240 health. A hit does weapon level in damage, double when aimed straight at the glowing lane.
- A lives-based endless mode is a new entry in `MODES`; the loop already reads its settings from there.

## Check results (500 simulated runs per bot)

| Bot | Average score | Boss beaten |
|---|---|---|
| Mashes, guesses | 8,535 | 17% |
| Aims, always flags | 16,342 | 26% |
| Aims, guesses | 18,262 | 40% |
| Aims, reads surface cues only | 17,206 | 36% |
| Aims, reads 75% | 30,006 | 89% |
| Aims, reads 90% | 34,901 | 99% |
| Aims, reads 100% | 37,445 | 100% |

- The surface-cue bot is right on 49% of the card bank.
- A guesser out-scores a 90% reader in 3.4% of runs and reaches the top two ranks in 3.2%.
- Browser runs at 1366x768 and 390x844: full runs by keyboard and by touch, no errors, at most 2 full-screen flashes in any second, pause and reduced effects working.

## Not tested

- Sound heard in the game. Runs were muted; the sounds were approved by ear on the soundboard only.
- A firm laptop, and opening the file through SharePoint or OneDrive preview.
- A first play by someone who has not seen the game.
- iOS Safari and a real phone. Phone size was tested in a desktop browser.
- The four red flags and all 96 records have had no subject-matter review.

## First tasks on the work machine

1. Open `games/flag-rush/dist/flag-rush.html` the way the stakeholder will (the real SharePoint link, on a firm laptop). Confirm it runs and that sound plays after pressing Start.
2. Record a 30-second screen capture with sound as a fallback demo.
3. Paste the logo into the config block and adjust colors.
4. Have a subject-matter expert review `src/cards.js`: are these the right four flags, and does every record have one defensible answer.
5. Watch one new player. Note whether the first record gets answered by reflex, and whether the boss is understood without help.
