# Long Odds: handoff to the work machine

## What is here

Paths are inside `games/long-odds/` unless they start with `shared/` or `scripts/`, which sit at the repo root and serve every game.

| Path | What it is |
|---|---|
| `dist/long-odds.html` | The game. One self-contained file, about 1.9 MB. |
| `dist/soundboard.html` | Every sound and the music stems on buttons, plus a "play a full turn" sequence. |
| `src/theme.js` | Brand and text config: title, logo slot, colors, names, praise words, mode, timer default. |
| `src/cards.js` | The card bank: 36 risk titles across 12 paintings. |
| `src/rules.js` | All game rules. No DOM. Turns, tokens, grading, strike ladder, picks, finale, ranks, modes. |
| `src/ui.js`, `src/game.css`, `src/game.tpl.html` | Screen, effects and input. |
| `art/webp/` | The 17 paintings at the size the game uses. |
| `audio/kit.cx.js`, `audio/music.cx.js` | Sound effects and music as code (chirp). |
| `scripts/validate.mjs`, `scripts/simulate.mjs` | Bank and dealer validator, bot simulation. |
| `scripts/build-art.mjs` | Packs `art/webp/` into the page. Runs as part of the build. |
| `scripts/art-webp.mjs` | One-off: shrinks full-size paintings to WebP. Only needed if a painting changes. |
| `game.json` | What the root build needs to know: audio files, the art step, pages, checks. |

The full-size paintings (`art/raw/`) and the early one-turn mock (`mock/`) are not in the repo.

## Re-skin without building

Open `games/long-odds/dist/long-odds.html` in a text editor. The first `<script>` starts with a block marked `BRAND AND TEXT CONFIG`. Edit it in place:

- `logo`: paste a `data:image/svg+xml;base64,...` URI to show the logo top left.
- `colors`: the accent, the glow colors and the text color.
- `rivalName`, `rivalTag`, `playerName`, `playerTag`, `title`.
- `praise` and `praiseOn`: the words shown on a right call, or `false` for a plain "Right call".
- `mode`: `"turns"` is 8 turns and a finale. `"death"` plays until one side is out.
- `timerOn`: `false` starts with the turn timer off.

The paintings are baked in. To change one, replace its file in `art/webp/` (same name, WebP) and rebuild.

## Rebuild

Needs Node 22.6 or newer, git, npm, and ffmpeg on the PATH. Run from the repo root.

```
npm run setup                 # once: clones pxl and chirp into tools/ at the pinned commits
npm run build -- long-odds    # audio, art, game, soundboard -> games/long-odds/dist/
npm run check -- long-odds    # validator, then the bot simulation
```

Two builds in a row produced byte-identical pages.

## How the game is tuned

All numbers are at the top of `src/rules.js`.

- **Turn:** the rival plays 1 to 4 risk cards. Each shows how many times in the last 10 it happened and what it costs if it hits. A token on a card shields it. Every token held back strikes the rival for the strike value.
- **Right call:** shield a card only when its expected hit (times in 10, times cost, divided by 10) is more than a strike is worth. The dealer only deals cards at 0.6 times the strike value or less, or 1.5 times or more, so no call is close.
- **Look-alikes:** 88% of cards are dealt from the two look-alike groups (many pips with a small cost, few pips with a big cost) on both sides of the line.
- **Exceptions:** when a hit would end the duel, either answer is accepted. In the finale, when a strike would finish the rival, striking is right.
- **Flips:** independent rolls. A roll that would push the run's total luck more than 2.5 hits either way is turned.
- **Strike ladder:** levels 1 to 5, starting at 2. The strike value is the level. A clean turn is +1, a turn with a wrong call is -1.
- **Turns:** the first two are guided, one card each, no timer, not graded. Then 2, 2, 3, 3, 3 and 4 cards with 1, 2, 2, 2, 3 and 3 tokens. Fuse: 12, 15 or 18 seconds for 2, 3 or 4 cards. Running out of time is never a clean turn.
- **Picks:** after turns 4 and 6, a sure gain against a chancy bigger one. The better expected value is right; a heal pick at 10 life or less accepts either.
- **Finale:** three one-card turns with a 7-second fuse. The rival cannot drop below 1 before it and enters it with at least 8.
- **End:** win when the rival reaches 0, or with more life than the rival after the finale. Lose at 0.
- **Rank:** set by score, then capped by the share of clean decisions (90% and 80% for the top two).

## Check results (500 simulated runs per bot)

| Bot | Wins | Clean decisions | Top-two rank | Bottom-two rank |
|---|---|---|---|---|
| Shields the biggest costs | 25% | 36% | 0% | 95% |
| Shields the most pips | 40% | 38% | 1% | 95% |
| Shields any cost of 7 or more | 44% | 47% | 2% | 88% |
| Shields any 5 pips or more | 46% | 47% | 1% | 89% |
| Shields everything it can | 31% | 30% | 0% | 99% |
| Strikes with everything | 5% | 38% | 0% | 98% |
| Random | 21% | 32% | 0% | 99% |
| Weighs it right 75% of the time | 52% | 59% | 8% | 59% |
| Weighs it right 90% of the time | 74% | 82% | 58% | 12% |
| Weighs it right every time | 92% | 100% | 97% | 0% |

- A perfect caller whose risks hit far more often than their odds still reached a top-two rank in 99% of runs.
- A caller 30% too cautious or 40% too bold on the threshold still calls every turn clean, because of the margin.
- The bars the naive bots are checked against (under 50% clean decisions, at most 2% top-two) were set after the first simulation runs, not before.
- Browser runs at 1366x768 and 390x844: full runs driven by script to a win and to a loss, screenshots of every state inspected, no console errors.
- One run by keyboard events through the two guided turns: number key shields, Enter resolves, P pauses and the fuse stops while paused, and a fuse left to run out resolves the turn as "Out of time" with no clean credit.

## Not tested

- Sound heard by a person, on the soundboard or in the game. Levels were measured only.
- A real person playing. Browser runs were driven by script, mostly through the game's own test hook.
- Touch input, mute, the no-timer and no-flash options, and `death` mode in the browser. `death` mode was run in the simulation only.
- A firm laptop, and opening the file through SharePoint or OneDrive preview. At 1.9 MB it is twice the size of Flag Rush.
- iOS Safari and a real phone. Phone size was tested in a desktop browser.
- The 36 risk titles have had no subject-matter review.

## First tasks on the work machine

1. Open `dist/soundboard.html` and listen. Then play `dist/long-odds.html` with sound.
2. Open it the way the stakeholder will (the real SharePoint link, on a firm laptop). Confirm it loads at this size and that sound plays after the start button.
3. Paste the logo into the config block and adjust colors.
4. Have a subject-matter expert read the 36 titles in `src/cards.js`: are these believable things that go wrong, in plain words.
5. Watch one new player through the two guided turns. Note whether they understand shield against strike by turn 3 without help.
