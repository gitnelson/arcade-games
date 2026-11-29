# Long Odds: handoff to the work machine

## Skill this game reinforces

Judgment under uncertainty, one part per mechanic. Risk cards show times in 10 and cost, so the player weighs how often against how much. Move cards apply the same weighing to the player's own options: a long shot's worth is its power times its odds, so a big printed number with long odds is not a strong card. Every card either blocks one risk or attacks, so protection has a cost. The "blocks everything" and "attacks with everything" bots win 0.0% and 0.9% of runs. Each call is graded against the best expected trade, apart from the flips, and rank is capped by the share of clean decisions. Turns where one hit or one long shot decides the duel are not graded, and the screen says why.

## What is here

Paths are inside `games/long-odds/` unless they start with `shared/` or `scripts/`, which sit at the repo root and serve every game.

| Path | What it is |
|---|---|
| `dist/long-odds.html` | The game. One self-contained file, 2.24 MB. |
| `dist/long-odds-classic.html` | The earlier token version, kept as a fallback (its source is the git tag `long-odds-v1`). A frozen copy: later fixes do not reach it. |
| `dist/soundboard.html` | Every sound and the music stems on buttons, plus a "play a full turn" sequence. |
| `src/theme.js` | Brand and text config: title, logo slot, colors, names, praise words, mode, timer default. |
| `src/cards.js` | The two card banks: `LO_CARDS`, 36 risk titles across 12 paintings, and `LO_MOVES`, 24 move titles across 8 paintings (5 sure, 3 bold). |
| `src/rules.js` | All game rules. No DOM. Hands and risks, the dealer, grading, deck tier, drafts, the reserve and early knockout, finale, ranks, modes. |
| `src/ui.js`, `src/game.css`, `src/game.tpl.html` | Screen, effects and input. |
| `art/webp/` | The 25 paintings at the size the game uses: board, lead, three of the rival, 12 risks and 8 moves. |
| `art/boards/` | Alternate board paintings, not packed into the page: `board-war-room` (the one the game ships with), `board-conference`, `board-conference-no-logo` and `board-cubicle`. See "Swap the board". |
| `scripts/swap-board.mjs` | Puts one of the alternate boards into the built page without a rebuild. |
| `audio/kit.cx.js`, `audio/music.cx.js` | Sound effects and music as code (chirp). |
| `scripts/validate.mjs`, `scripts/simulate.mjs` | Validator (banks, dealer, the grade against an independent brute force on real game states) and bot simulation (bots, rank bars, early knockouts, rollout check of the graded call). |
| `scripts/build-art.mjs` | Packs `art/webp/` into the page. Runs as part of the build. |
| `scripts/art-webp.mjs` | One-off: shrinks full-size paintings to WebP. Only needed if a painting changes. |
| `game.json` | What the root build needs to know: audio files, the art step, pages, checks. |

The full-size paintings (`art/raw/`) and the early mocks (`mock/`) are not in the repo.

## Re-skin without building

Open `games/long-odds/dist/long-odds.html` in a text editor. The first `<script>` starts with a block marked `BRAND AND TEXT CONFIG`. Edit it in place:

- `logo`: paste a `data:image/svg+xml;base64,...` URI to show the logo top left.
- `colors`: the accent, the glow colors and the text color.
- `rivalName`, `rivalTag`, `playerName`, `playerTag`, `title`.
- `praise` and `praiseOn`: the words shown on a right call, or `false` for a plain "Right call".
- `mode`: `"turns"` is 10 turns (4 guided), 2 drafts and a finale. `"death"` plays until one side is out.
- `timerOn`: `false` starts with the turn timer off.
- `volume`: overall loudness, 0 to 1. It ships at 0.7.

The paintings are baked in. To change one, replace its file in `art/webp/` (same name, WebP) and rebuild.

## Swap the board

The board is the painting behind the cards. Four are in `art/boards/`. Two of them carry the firm's logo: `board-conference` (painted on the table) and `board-cubicle` (on the phone screen and a framed certificate).

Without a rebuild (needs only Node), from the repo root:

```
node games/long-odds/scripts/swap-board.mjs board-conference
```

That changes `dist/long-odds.html` in place. Add an output path as a second argument to write a copy and leave the built page alone. `board-war-room` puts the original back.

To make it stick through rebuilds, also copy the board over the packed one, then build:

```
cp games/long-odds/art/boards/board-conference.webp games/long-odds/art/webp/board.webp
npm run build -- long-odds
```

Known about the new boards:

- The cards float over them. They need work to look set into the scene; that is not done.
- On the conference table the logo sits under the hint bar and the bottom of the risk cards at 1366x768, so it is partly hidden in play. On a tall phone screen the board is cropped to fill, which enlarges the logo until it runs off the left edge.
- They were generated at 1376 pixels wide and enlarged to 1920, so they are a little softer than the original.
- The scenes are AI-generated. The logo was placed from the firm's own logo file, not drawn by the image tool. No brand or legal review.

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

- **Turn:** the rival plays 1 to 4 risk cards. Each shows how many times in the last 10 it happened and what it costs if it hits. The player holds a hand of 1 to 3 move cards. Every card is played: it either blocks one risk (a block always works, one blocker per risk) or attacks the rival. Cards left in hand attack, also when the fuse runs out.
- **Sure cards and long shots:** a sure card always lands for its power. A long shot lands n times in 10 for its printed power. A card's worth is its power times its odds (a sure card's worth is its power). A risk's expected hit is times in 10 times cost, divided by 10.
- **Hand:** sure cards carry the deck tier's power: 2, 3, 4, 5 or 6. A hand of two or more cards holds a long shot 95% of the time, at most one per hand. Long shots come from a shuffled bag: half are worth at most 0.6 times the sure power, half 1.5 to 2.2 times. A long shot always prints a bigger number than the sure cards. A hand with a long shot faces at most 3 risks and gets 3 more seconds.
- **Right call:** the best expected trade. Block the risks with the biggest expected hits using the cheapest cards, as long as each risk's expected hit beats the card's worth, and attack with the rest. Which blocker sits on which risk does not matter. Equal cards are interchangeable.
- **Margins:** the dealer only deals turns where the right call clearly wins. A blocked risk's expected hit is at least 1.5 times the blocker's worth. An open risk is at most 0.6 times the next free card, at most 2.4 expected, and costs 6 or less. Every blocked risk beats every open risk by 1.5 times or by 2. The best call beats every other set of blockers and blocked risks by 0.4 times the cheapest card's worth. 88% of risks come from the two look-alike groups (many pips with a small cost, few pips with a big cost).
- **Knockout override:** when the sure cards alone would knock the rival out, attacking is right. Any assignment whose sure attackers still reach the knockout is clean, so a spare card blocking is not wrong.
- **Deck tier:** 1 to 5, starting at 2. A clean graded turn is +1, a turn with a wrong call is -1. It never moves in the finale or on a timeout.
- **Turns:** 4 guided turns, no timer, not graded: block a likely risk, attack past an unlikely one, then the same long shot (printed 9) at 2 in 10, where it is the right blocker, and at 8 in 10, where it is the right attacker. Before the move on turns 3 and 4 the screen asks which card hits harder on average. Then 6 graded turns of 2, 2, 3, 3, 3 and 4 risks against 1, 2, 2, 2, 3 and 3 cards. Fuse: 12, 15 or 18 seconds for 2, 3 or 4 risks. Running out of time is never a clean turn.
- **Drafts:** after turns 6 and 8, a sure move against a long shot. The one worth more is the right pick, 4 of the 8 pairs each way. The pick joins every later hand with fixed stats and takes one of its slots. If both picks are long shots, hands alternate between them.
- **Reserve and early knockout:** both sides start at 30 life. Before the finale the rival cannot drop below 1; damage past that comes off his last-stand reserve of 36. If the reserve is emptied before the finale, he is knocked out on the spot and the player wins (an early knockout).
- **Finale:** three turns of 3 risks against 3 cards on a 12-second fuse. He enters it on his life plus whatever reserve is left. In `death` mode the finale has 2 risks against 3 cards and repeats until one side is out.
- **End:** win at an early knockout or when he reaches 0 in the finale. Otherwise win with more life than him after the last finale turn. Lose at 0 life.
- **Not graded (any answer is accepted):**
  - a finale hand that holds a long shot
  - a turn whose long shot could land the knockout (all cards' printed power reaches it)
  - a turn where any single risk costs at least the player's life
  - a turn where the risks the right call leaves open could together end the duel
  - the guided turns

  The screen shows the reason and the cost of the risks the right call would leave open.
- **Flips:** attacks resolve first, then the risks flip. Nothing flips after a knockout. Independent rolls, with two separate luck bands, one for risks and one for long shots: a roll that would push either band's total luck more than 1.5 hits either way is turned.
- **Score:** 50 times the tier for each right card and 300 times the tier for a clean turn, 20 per point of damage up to the knockout, 400 for a right draft, and 2500 plus 50 per life point left for a win. Both kinds of knockout score the same damage total. After a knockout, every unplayed decision is paid as if made right: unplayed turns are paid at the current tier, unplayed drafts as right picks. These add score, not graded decisions.
- **Rank:** set by score (Odds Master 10500, Sharp Read 7000, Steady Hand 5000, Hedger 3500), then capped by the share of clean decisions: 100% for the top rank, 85% for the second. A run needs at least 6 graded decisions for either of the top two ranks; fewer caps it one rank lower. A loss caps a run at the second rank, however flawless.

## Check results (4,000 simulated runs per bot)

| Bot | Wins | Early knockouts | Clean decisions | Top rank | Top-two rank |
|---|---|---|---|---|---|
| Weighs it right every time | 97.0% | 31.6% | 100% | 94.2% | 96.9% |
| Weighs it right 90% of the time | 72.0% | 19.6% | 84% | 23.1% | 50.2% |
| Weighs it right 75% of the time | 39.1% | 8.4% | 64% | 2.6% | 9.5% |
| Values life at 2x damage | 96.5% | 22.3% | 92% | 51.3% | 80.4% |
| Blocks everything once the rival is near the floor | 93.3% | 0.0% | 87% | 34.2% | 61.9% |
| Always blocks with the long shot | 70.0% | 0.0% | 68% | 0.9% | 16.6% |
| Always attacks with the long shot (the biggest number) | 44.9% | 14.8% | 61% | 1.6% | 5.9% |
| Random | 4.7% | 0.5% | 30% | 0.03% (1 run) | 0.03% |
| Attacks with everything | 0.9% | 0.9% | 36% | 0% | 0% |
| Attacks unless a hit would end the duel | 0.8% | 0.4% | 45% | 0% | 0% |
| Blocks everything | 0.0% | 0.0% | 22% | 0% | 0% |

- No losing run reached the top rank.
- A perfect caller whose risks hit far more often than their odds still reached a top-two rank in 97% of runs.
- A caller 30% too cautious or 40% too bold on the threshold still calls every turn clean, because of the margin.
- The grade matched an independent brute force on every one of 16,313 graded turns from real game states (750 of 3,000 games in `death` mode).
- No attacking damage that could not change the result went uncovered by the knockout override or an ungraded class.
- **Rollout check of the graded call:** from sampled graded turns the rest of the game was rolled out 400 times for the graded call and for every other set of blockers and blocked risks. A turn fails when another play wins at least 3 points more often, by more than 3 standard errors. At 400 turns x 400 rollouts:
  - perfect play: 1.75% failing (bar 3%)
  - 75% play, guided turns played as taught: 4.5% failing (bar 5%)

  The repo's own check measured 1.3% and 3.0% on its samples.
- **Early knockouts:** 31.6% of a perfect caller's runs on the gated seeds (bar 33%), 19.6% for a 90% caller, 8.4% for a 75% caller.
- **Browser runs at 1366x768 and 390x844,** driven by script with no edits to game state, screenshots inspected, no console errors: the four guided turns (clicks at one size, keys at the other, with a wrong guess and a wrong setup), a win by finale knockout at both sizes, a win by early knockout at 390x844, a loss at both sizes, a fuse left to run out, and `death` mode to a win.
- A run with sound on called 17 sound names. None was missing from the kit and none threw.

### Bars set or moved after seeing results

- **Top-two rank caps:** 90% and 80%, then 95% and 90%, now 100% and 85%. One slip on a short run decided the rank; the second rank should forgive exactly one slip.
- **Score floors:** Sharp Read 10000, then 9000, 8000, now 7000; Steady Hand 6500, now 5000; Odds Master 14000, now 10500. Set from the perfect caller's scores, so a flawless win reaches the top rank in at least 90% of runs (97%).
- **Minimum graded decisions:** 6 for each of the top two ranks. The largest value that costs a perfect caller under 3% of its top ranks (2.9%); it stops short early-knockout runs from farming the top rank.
- **Random at the top rank:** at most 2 of 4,000 runs, instead of 0. One genuinely flawless six-decision run; excluding it would cost a perfect caller 7% or more of its top ranks.
- **Always attacks with the long shot:** clean under 80%, top two at most 7% on 4,000 runs (it was 5%). It plays the right call but for one habit, and the second rank forgives one slip by design.
- **Always blocks with the long shot:** clean under 80%, top two at most 25%, top rank at most 5%. Many runs deal it only one trap, which the second rank forgives.
- **Attacks with everything:** top two at most 1%, restored after a short-lived move to 2%. The move had masked short-run farming, which the decision minimum now stops.
- **Near-right bots (values life at 2x, blocks near the floor):** top rank at most 0.65 times the perfect caller's. On their flawless runs they play the same as a perfect caller, so only the second rank and below can separate them.
- **Rollout check:** at most 3% failing on perfect play and 5% on 75% play, with the rollout count fixed at 400. Set from an independent reviewer's measurements, after earlier bars were found to depend on how many rollouts were run.
- **Naive bots** (biggest cost or most pips blocked first): under 50% clean decisions, at most 2% top two, usually in the bottom two. The old bar "right on 35 to 70% of cards" was dropped.
- **Values tuned from the simulation:**
  - reserve 36, chosen on 4,000 runs as the smallest that keeps early knockouts under 33%
  - long shots in 95% of hands
  - open risks cost 6 or less
  - luck bands of 1.5

### Known thin margins

- **Early knockouts:** 31.6% on the gated seeds, but 33.2% on fresh seeds (about 32.4% pooled over 8,000 runs). A re-run with other seeds can cross the 33% bar. A reserve of 37 would give margin; it has not been checked against the rollout check.
- **75%-play rollout check:** 4.5% against 5%. Its two 200-turn halves measured 2.5% and 6.5%, so a fresh sample can cross the bar. Every failure is a pre-finale turn where blocking one more risk beats the expected-value call.
- **Ungraded long-shot knockout turns are a trap** for a player who attacks with everything (the default, and what a timeout does). Attacking with everything wins 82.7% of such turns against 96.7% for the expected-value call, and as little as 30.5% in the worst case. The screen warns before these turns with the reason and the open risks' cost against the player's life. That warning is unproven on a real player.

## Not tested

- Sound heard by anyone but the developer, who played once with sound and found it a bit loud. The overall level was then cut to 0.7 (`volume` in the config block); nobody has listened since the cut.
- A new player. The developer has played the built game once; every other browser run was driven by script, mostly through the game's own test hook.
- Touch input, mute, and the no-timer and no-flash options.
- Seen only with game state forced through the test hook: the 4-risk, 3-card turn, and an early knockout at 1366x768.
- Not seen in the final build: a win on life, a loss in `death` mode, and the results lines for too few graded calls and for a capped loss.
- A firm laptop, and opening the file through SharePoint or OneDrive preview. At 2.24 MB it is larger than the token version (1.9 MB).
- iOS Safari and a real phone. Phone size was tested in a desktop browser.
- The 36 risk titles and 24 move titles have had no subject-matter review.

## First tasks on the work machine

1. Open `dist/soundboard.html` and listen. Then play `dist/long-odds.html` with sound.
2. Open it the way the stakeholder will (the real SharePoint link, on a firm laptop). Confirm it loads at this size and that sound plays after the start button.
3. Paste the logo into the config block and adjust colors.
4. Have a subject-matter expert read the 36 risk titles and 24 move titles in `src/cards.js`: are these believable things that go wrong, and believable things a lead does about them, in plain words.
5. Watch one new player through the four guided turns. Note whether they understand block against attack by turn 5 without help, and whether they can say why the same long shot blocked on turn 3 and attacked on turn 4.
