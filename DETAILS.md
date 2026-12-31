# Jade Lattice: the details

How the game works inside. The short version is in the [README](README.md).

## The levels

| Level | Numbers to start | What the solve needs |
| --- | ---: | --- |
| Easy | 36–40 | singles only (a cell with one possible digit, or a digit with one possible cell) |
| Medium | 30–35 | singles and at least one locked-candidates step (pointing or claiming) |
| Hard | 26–31 | at least one naked or hidden pair or triple, nothing harder |
| Expert | 22–28 | at least one X-Wing, Swordfish or XY-Wing, nothing harder |

## How a puzzle is made

A seeded generator (seed from `crypto.getRandomValues`) fills a whole grid at random, then takes digits away in
rotationally symmetric pairs, keeping a removal only if the puzzle still has exactly one solution. The game's own
logical solver then works the puzzle the way a person would, always with the easiest technique that makes progress.
A puzzle is kept only when its givens and the hardest technique it needed fit the level; otherwise another is made.
The puzzle number (for example `3-0123456789`) is the level and the seed: the same number is always the same puzzle.

## The main screen and the garden

The game opens on the puzzle of one level, with the garden around it: swipe (or use the arrows) between Easy, Medium, Hard and Expert, then press Play or tap the puzzle. The colours and the view change with the level, from day to a thin moon, and each look has its own garden. The arrow beside the Menu goes back to the levels. Each level keeps its
own puzzle: "Carry on, 4:12" opens it where you left it, and only starting a new one at the same level asks first. The
same garden lies behind the board while you play; Menu > Look turns it off while you play. It stands still while the Menu is open, the
game is paused, the page is hidden or reduced motion is on.

## Playing

- Tap a cell, then a digit; tap the same digit again to take it out. **Notes** writes pencil marks instead; placing
  a digit clears it from the notes in its row, column and box (can be turned off). **Undo** steps back one move.
- The digit pad shows how many of each digit are left to place; a used-up digit can only be taken out again.
- A digit repeated in a row, column or box is always marked (a plain clash). **Mistake check** is off unless you turn
  it on; then digits that differ from the solution turn red, and each one placed while it is on counts as a mistake.
  The bar says "Not checked" when it is off.
- **Hint** fills or corrects the picked cell or, if that cell is already right or none is picked, the easiest one. Hinted cells
  keep a dot, and every hint is counted (undoing a hint does not take it off the count).
- The clock runs only while the puzzle is on screen: it stops when paused (which also hides the grid), while the Menu
  is open, and while the app is in the background. A reload carries on with the same puzzle, notes, undo steps and clock.
- When it is solved a light passes over the board, the garden wakes up and a card shows your time; reduced motion turns the motion off.
- Menu tabs: **Play** (the puzzle in play, back to the main screen, mistake check, clearing notes, your record),
  **Look** (Jade, Ink or Paper; the garden while you play; same-digit and row/column/box highlights), **Stats** (per level: played,
  solved, best time without hints, hints used), **Rules**, **More** (the Android test app to download, on the web only; privacy; reset statistics with a confirm step). The version is at the end of every tab.
- Keys: 1–9 place, arrows move, Backspace or Delete erase, N notes, Z (or Ctrl+Z) undo, H hint, P pause.

## Files

- `index.html` (page), `css/app.css`, `css/fit.css` (sizes), `css/levels.css` (the colours of each level), `css/garden.css` and `js/garden.js` (the main screen and the garden, drawn as SVG), `js/engine.js` (generator, solver, grader, checks; no DOM), `js/app.js` (screen, Menu).
- `privacy.html`: the privacy policy, linked from the Menu (More)
- `app/`: the Android app, made from these same files (see `app/README.md`)
- `sw.js`, `precache.json`, `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png`: offline cache and install.
- `tools/icons.html` draws the icons (`?save` with `npm run serve` running writes them).

## Tests

```
npm test
```

Engine tests with `node:test`: 40 puzzles per level each have exactly one solution, the one stored with them; givens
are in range and rotationally symmetric; the logical solver finishes every one at exactly its level's technique tier;
the same seed gives the same puzzle; the solver solves a known puzzle and refuses broken grids; and a sample of 25
seeds per level is timed (median and slowest are printed).

UI tests run in a browser: `npm run serve`, then open http://127.0.0.1:5194/tests/ui.html. They play the real app in
a frame through a `?test`-only hook that picks the seed: a new game, entering digits and highlights, notes, undo,
mistake check, hints, solving a puzzle end to end (with and without hints), a full but wrong grid, reload, a damaged
save, each level, the main screen, keys, pause, statistics reset, Look, and layout at 28 screen sizes, from 280x653 to 3440x1440
(no scrolling, nothing cut off or overlapping, the grid square and centred). Your saved game is put back afterwards.

`npm run test:touch` presses the buttons of the main screen with real mouse clicks and real taps, at four screen sizes in
all three looks, so a button that lies under something is noticed. It uses the installed Microsoft Edge and is run by
hand before a release; GitHub Actions does not run it.

Shared tooling comes from [arcade-kit](https://github.com/Evirtual/arcade-kit), a dev dependency pinned to a release tag (`npm install` fetches it). The local server, the offline file list and the UI test runner run from the package, and the test-and-deploy pipeline is its reusable workflow. `sw.js` and `js/version.js` are copied in by `npm run kit`; do not edit them here, CI fails if they differ from the pinned kit. To move to a newer kit: `npx arcade-kit bump vX.Y.Z` (see the kit's README).

Deploys: every push to main runs the engine tests and the UI tests in headless Chromium on GitHub Actions. Only if they
all pass is the commit published to GitHub Pages. The deploy stamps the commit id into `sw.js` (so installed copies
update) and writes `version.json`, shown at the end of every Menu tab.
