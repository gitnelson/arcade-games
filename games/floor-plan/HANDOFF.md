# Floor Plan: handoff to the work machine

## Skill this game reinforces

Analytical reasoning: combining several constraints to reach the one arrangement that satisfies all of them.

## What is here

| Path | What it is |
|---|---|
| `dist/floor-plan.html` | The game. One file, about 180 KB, no network, no storage. Double-click to play. |
| `dist/soundboard.html` | Every sound on a button, with volume and mute. |
| `src/theme.js` | The config block: title, logo slot, colors, pages, daily or random book, volume. |
| `src/rules.js` | Puzzle generator, solver, placement, stamping, stars, rank. No DOM. |
| `src/ui.js`, `src/game.css`, `src/game.tpl.html` | The screen: memo cards, stamp button, input, page flow. |
| `src/scene/` | The paper office drawn on a canvas (ES modules). |
| `src/vendor/papercraft/` | The paper rendering kit the scene is built on, with its MIT license. |
| `src/gen/scene.bundle.js` | The scene and kit bundled to one classic script. Built by `scripts/bundle.mjs`. |
| `src/sound.js` | All sound, synthesized at run time. Level table at the top of the file. |
| `scripts/validate.mjs`, `scripts/simulate.mjs` | The checks. |
| `scripts/measure-sound.mjs` | Renders every sound offline and reports levels. |
| `mock/` | Demo pages used while building. Not shipped. |

## How it plays

A book is four pages. Each page is a row of desks between a window and a door (3, 4, 4 and 5 desks). Memos say who sits where. The player taps a colleague and then a desk, and stamps when every memo holds.

- First stamp correct: 3 stars and a clean page. Second: 2 stars. Later: 1 star.
- A wrong stamp flags the first broken memo and wobbles the people it names. Nothing else is revealed.
- After the second wrong stamp, one colleague is pinned to the right desk.
- Rank counts clean pages: 4 of 4, 3 of 4, 2 of 4, fewer.
- Every page shows one thinking habit on an accent-colored card above the memos: tightest memo first, combine two memos, check every memo before stamping, then all three. The card changes to "Habit practiced" or "Habit to keep working on" when the page is solved, a wrong stamp repeats the third habit, and the results screen lists each habit with how its page went.
- Picking a colleague raises the memos that name them and dims the rest.
- Keys: 1 to 5 pick a colleague, A to E pick a desk, 0 sends them back, Enter stamps or turns the page.

## Re-skin without building

Open `dist/floor-plan.html` in a text editor. The config block is at the top of the main script.

- `logo`: paste a `data:image/svg+xml;base64,...` URI to show a logo top left.
- `colors`: the side cards use a tangerine accent, near-black ink, warm near-white paper and cool gray edges. `onAccent` is the text color on the accent.
- `lessons`: the habit and question shown on each page. `habitWrong`: the line shown after a wrong stamp.
- `mode`: `"daily"` gives everyone the same book on a given date. `"random"` deals a new one each load.
- `pages`: pages per book.
- `volume`, `musicOn`.

The paper office has its own palette in `src/scene/palette.js`, already washed to the same scheme (cool grays, one tangerine accent, charcoal night). Changing it needs a rebuild.

## Rebuild

```
npm install                    # once: esbuild, used to bundle the scene
npm run build -- floor-plan
npm run check -- floor-plan
```

## How the puzzles are made

`FPRules.makeBook(seed)` generates every page from a seed. Nothing is hand-written, so there is no content bank to review. For each page the generator guarantees, and `validate.mjs` re-proves with its own brute-force solver:

- exactly one seating satisfies the memos;
- every memo is needed (remove any one and a second seating appears);
- memo wording is fixed per clue type, at most 10 words;
- the listing order of colleagues says nothing about the answer;
- pages 3 and 4 cannot be solved by reading memos one at a time.

Clue types: at the window desk, at the door desk, at an end, not at an end, nearer the window than, next to, not next to, exactly one desk between, directly between. Left and right are never used, because the figures face the player.

## Check results (1,000 books per bot)

| Bot | Clean pages, page 1 | Page 2 | Page 3 | Page 4 | Top two ranks |
|---|---|---|---|---|---|
| Random seating | 19.4% | 4.3% | 3.1% | 1.1% | 0.0% |
| Obeys only the "at an end" style memos | 32.1% | 4.0% | 5.9% | 2.4% | 0.0% |
| Reads each memo alone, never combines | 100% | 10.2% | 12.4% | 4.2% | 1.9% |
| Uses the wrong-stamp feedback to brute-force | 15.9% | 4.6% | 2.9% | 0.8% | 0.1% |
| Solver | 100% | 100% | 100% | 100% | 100% |

All pass bars were fixed before the first run. One bar failed on the first run (the memo-at-a-time bot reached the top two ranks in 8.1% of books); the generator was tightened, not the bar.

Known thin margin: random seating on page 1 passes at 19.4% against a 20% bar. The true rate for three desks is 16.7%.

## Sound

Runtime synthesis, measured through an offline render of the real output chain at the default volume of 0.7. Foley peaks sit between -9.4 and -12.8 dBFS, the stamp and the two motifs between -7.0 and -9.0, music at -28.7 dBFS RMS. This is far quieter than the first two games, by design.

## Not tested

- Sound heard by a person. Levels are measured, nothing has been listened to.
- A real phone, touch input with a finger, Safari. Without canvas filter support the scene draws with no blur and no color grade (simulated only).
- A laptop without a GPU. Simulated frame rate only.
- A firm laptop, and opening through a SharePoint link.
- A first play by someone who has not seen it, including whether the habit cards teach enough.

## First tasks on the work machine

1. Open through the real SharePoint link on a firm laptop, with sound.
2. Paste the logo and set the accent color in the config block.
3. Watch one new player through page 1 and page 2 without helping.
