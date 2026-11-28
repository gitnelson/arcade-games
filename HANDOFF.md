# Flag Rush: handoff to the work machine

## What is here

| Path | What it is |
|---|---|
| `dist/flag-rush.html` | The game. One self-contained file, about 1 MB. |
| `dist/soundboard.html` | Every sound and the music stems on buttons, with the old AI Pattern Hunter sounds beside them. |
| `dist/graybox.html` | The early plain-shapes mock. Kept for reference only. |
| `src/theme.js` | Brand and text config: title, logo slot, colors, praise words, button labels. |
| `src/cards.js` | The card bank: 4 red-flag patterns, 24 records each. |
| `src/rules.js` | All game rules. No DOM. Waves, weapon ladder, scoring, ranks, boss, modes. |
| `src/ui.js`, `src/game.css`, `src/game.tpl.html` | Screen, effects and input. |
| `src/audio.js` | Sound engine: master compressor and limiter, pitch variation, music stems. |
| `art/sprites.px.js` | Pixel sprites as code (pxl). |
| `audio/kit.cx.js`, `audio/music.cx.js` | Sound effects and music as code (chirp). |
| `scripts/` | Build, card validator, bot simulation, tool setup. |
| `tools.lock` | The two build tools and the exact commits used. |

## Re-skin without building

Open `dist/flag-rush.html` in a text editor. The first `<script>` starts with a block marked `BRAND AND TEXT CONFIG`. Edit it in place:

- `logo`: paste a `data:image/svg+xml;base64,...` URI to show the logo top left.
- `colors`: every color the screen and effects use.
- `praise` and `praiseOn`: the words slammed on a right answer, or `false` to turn them off.
- `title`, `flagLabel`, `clearLabel`.

Sprite colors are baked into the image. To change them, edit the `pal({...})` block in `art/sprites.px.js` and rebuild.

## Rebuild

Needs Node 22.6 or newer, git, npm, and ffmpeg on the PATH.

```
npm run setup     # clones pxl and chirp into tools/ at the pinned commits
npm run build     # audio, art, game, soundboard -> dist/
npm run check     # card validator, then the bot simulation
```

Single steps: `npm run build:audio`, `build:art`, `build:game`, `build:soundboard`.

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

1. Open `dist/flag-rush.html` the way the stakeholder will (the real SharePoint link, on a firm laptop). Confirm it runs and that sound plays after pressing Start.
2. Record a 30-second screen capture with sound as a fallback demo.
3. Paste the logo into the config block and adjust colors.
4. Have a subject-matter expert review `src/cards.js`: are these the right four flags, and does every record have one defensible answer.
5. Watch one new player. Note whether the first record gets answered by reflex, and whether the boss is understood without help.

## What to keep for the next games

- **Sound first.** Design sounds as code, measure them (hit peaks near -3 dBFS, three layers per hit), approve them by ear on a soundboard, then build. Play everything through a compressor and limiter.
- **Gray-box the riskiest moment** before any art, and get a reaction to it.
- **Rules in one DOM-free file** that both the screen and the bot simulation drive.
- **Bots before art.** The first run showed a surface-cue bot at 65% and mashing equal to aiming. Both were fixed in data and rules, not on screen.
- **Decoys both ways.** Near misses that carry the surface cue, and real flags that lack it.
- **Rank needs both halves.** Score rewards play; the share of right calls caps the rank.
- **Lock input when a card arrives**, and ignore keys held from the action.
- **A config block at the top of the built file**, so a re-brand needs no build.
- **Look at the screenshots.** Passing scripts missed an oversized slam word, a banner covering the card, and a results screen that never appeared.
