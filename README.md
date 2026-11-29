# Arcade games

Short browser games, each delivered as one self-contained HTML file. Every game lives in its own folder; build tooling and reusable code sit at the root.

## Games

| Game | Play | Notes |
|---|---|---|
| Flag Rush | `games/flag-rush/dist/flag-rush.html` | [Handoff](games/flag-rush/HANDOFF.md), [stakeholder page](games/flag-rush/STAKEHOLDER.md) |
| Long Odds | `games/long-odds/dist/long-odds.html` | [Handoff](games/long-odds/HANDOFF.md), [stakeholder page](games/long-odds/STAKEHOLDER.md) |
| Floor Plan | `games/floor-plan/dist/floor-plan.html` | [Handoff](games/floor-plan/HANDOFF.md), [stakeholder page](games/floor-plan/STAKEHOLDER.md) |
| Out of the Box (concept mock) | `games/out-of-the-box/dist/out-of-the-box-mock.html` | [Handoff](games/out-of-the-box/HANDOFF.md), [stakeholder page](games/out-of-the-box/STAKEHOLDER.md) |

Each built file opens with a double-click. No server, no install.

## Layout

```
games/<name>/
  game.json      what the build needs: audio files, sprite sheet, extra build steps, pages, checks
  src/           the game: cards, rules, screen code, templates, theme config
  art/           sprites as code (pxl)
  audio/         sound effects and music as code (chirp)
  scripts/       this game's checks (content validator, bot simulation)
  dist/          built pages, committed so a clone can be played at once
  HANDOFF.md     how this game is built, tuned and tested
shared/          code reused across games (the sound engine)
scripts/         build tooling for every game
tools.lock       the two build tools and their pinned commits
```

Nothing in one game folder is read by another. A game uses root code only through `shared/` and `scripts/`.

## Build

Needs Node 22.6 or newer, git, npm, and ffmpeg on the PATH.

```
npm run setup                 # once: fetches pxl and chirp into tools/
npm run build                 # every game
npm run check                 # every game
npm run build -- flag-rush    # one game
npm run check -- flag-rush
```

## Add a game

1. Create `games/<name>/` with `src/`, `art/`, `audio/` and `scripts/`.
2. Write `game.json`. Copy `games/flag-rush/game.json` and change the file names, the two variable names and the page list. Leave out `audio` or `art` if the game has none.
3. In the HTML template, pull files in with `/*inline:src/file.js*/`. Use `/*inline:@shared/audio.js*/` for the shared sound engine.
4. `npm run build -- <name>` writes the pages to `games/<name>/dist/`.

## Practices that carry between games

- **Sound first.** Design sounds as code, measure them (hit peaks near -3 dBFS, three layers per hit), approve them by ear on a soundboard, then build. Play everything through a compressor and limiter.
- **Gray-box the riskiest moment** before any art, and get a reaction to it.
- **Rules in one DOM-free file** that both the screen and the bot simulation drive.
- **Bots before art.** The first run showed a surface-cue bot at 65% and mashing equal to aiming. Both were fixed in data and rules, not on screen.
- **Decoys both ways.** Near misses that carry the surface cue, and real flags that lack it.
- **Rank needs both halves.** Score rewards play; the share of right calls caps the rank.
- **Lock input when a card arrives**, and ignore keys held from the action.
- **A config block at the top of the built file**, so a re-brand needs no build.
- **Look at the screenshots.** Passing scripts missed an oversized slam word, a banner covering the card, and a results screen that never appeared.
