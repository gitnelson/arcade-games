# Out of the Box: handoff to the work machine

**Status: concept mock.** It plays start to finish and is meant to get the idea across. It is not a finished game: no rules module, no validator, no bot simulation, placeholder sound.

## The idea

A locked puzzle box sits on a desk next to a file. Every lock on the box is answered by something wrong in the file. The player picks how to check each page, and the right check exposes the clue.

Skill: analytical reasoning, leaning toward attention to detail. The stakeholder has not confirmed a skill for this one.

## What is here

| Path | What it is |
|---|---|
| `dist/out-of-the-box-mock.html` | The mock as one file, about 190 KB, no network, no storage. Double-click to play. |
| `mock/box.html` | The source of that file. It loads its three paintings from `art/webp/`. |
| `mock/box-v1-abstract.html` | The first version: a pure puzzle box with no file. Kept for comparison; judged too abstract. |
| `art/webp/` | The desk scene, the side panel and the lid. AI-generated paintings, no brand or legal review. |
| `scripts/build-mock.mjs` | Inlines the paintings into the one-file mock. |
| `STAKEHOLDER.md` | The one-page explanation of the idea and the skill, for the stakeholder. |

Rebuild with `npm run build -- out-of-the-box`.

## How it plays

Turn the box with a drag, the round arrow buttons, or the arrow keys. Open the file with the button on the desk. On any page, run one of three checks: Re-add the figures, Trace who approved, Sort by date. The right check highlights the problem. A wrong one reports "Nothing unusual" and counts as a wasted move.

| Lock | Page | What is wrong | What opens the lock |
|---|---|---|---|
| 1, front | Expense claim | The printed total has two digits swapped | The three number wheels set to the true total |
| 2, right | Approval log | One ID approved their own request | The seal that request was filed under |
| 3, left | Month-end close checklist | The steps were done in a different order than listed | The numbered buttons pressed in date order |

- Page 2 is in the drawer that lock 1 opens. Page 3 is behind the doors that lock 2 opens.
- A player who works a page out by eye can skip the check and go straight to the box.
- Figures, IDs, seals and date order are generated fresh on every run.
- The bottom line never names the next action. It describes the face in view, gives a hint after 20 seconds without progress, and a stronger hint with a glowing control after 50.
- The end screen shows the time and the wasted moves, then one work habit per lock.

## Known weaknesses

1. **Page 3 can be solved by elimination.** There are three checks and three pages, and each check is the right one exactly once. A player who has used two checks knows the third without reading the page. Fix in a real build: draw each run's pages from a larger pool of page types, so any check can be the answer on any page and a check can be right twice or not at all.
2. **Locks 2 and 3 can be brute-forced.** There are four seals and five possible button orders, and a wrong try costs only a wasted move.
3. **The skill overlaps the bomb-defusal game**, which already covers attention to detail.
4. **No new player has tried it.** Whether people find the file, and connect a page to a lock without the hints, is untested.

## Re-skin without building

Open `dist/out-of-the-box-mock.html` in a text editor. The config block is at the top of the first script: title, accent color, flash on or off, hint timings, praise words, the names of the three checks, and the three debrief lines. There is no logo slot yet.

## What was tested

- Full runs with real mouse clicks at 1366x768, including a wrong check, the printed total entered on the wheels, a wrong seal, drag and arrow-key turning, and starting a new box.
- At 390x844, the front of the box and the first two pages of the file. Not a full run.

## Not tested

- Sound heard by a person. The sound is a small placeholder synth.
- Touch input on a real phone.
- A firm laptop, and opening from SharePoint.
- Subject-matter review of the three pages.

## To turn this into a real game

- Move the file generator and lock rules into a DOM-free `src/rules.js`, with a validator and a bot simulation like the other games.
- Build the page pool described under weakness 1.
- Decide a cost for wrong tries on the box.
- A baked sound kit and the brand pass.
