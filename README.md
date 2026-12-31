<div align="center">

<img src="icon-192.png" width="112" alt="">

# Jade Lattice

Sudoku with four levels and one solution each

[![Tests](https://github.com/Evirtual/jade-lattice/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/Evirtual/jade-lattice/actions/workflows/deploy.yml) [![Version](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2FEvirtual%2Fjade-lattice%2Fmain%2Fapp%2Fandroid%2Fapp%2Fbuild.gradle&search=versionName%20%22(%5B%5E%22%5D%2B)%22&replace=%241&label=version&color=2f9e74)](https://github.com/Evirtual/jade-lattice/commits/main) [![Play](https://img.shields.io/badge/play-in%20your%20browser-e0b450)](https://jadelattice.edgarasneverdauskas.com/) [![Android](https://img.shields.io/badge/android-test%20app-3a9a5b)](https://github.com/Evirtual/jade-lattice/releases/latest)

[**Play**](https://jadelattice.edgarasneverdauskas.com/) · [How it was made](https://articles.edgarasneverdauskas.com/arcade-jade-lattice/) · [More games](https://arcade.edgarasneverdauskas.com/)

</div>

Every puzzle is made fresh and has exactly one solution. The levels go by the thinking a puzzle needs, not only by how many numbers you start with.

Free, with no ads and nothing to buy. It works offline, and your progress stays on your device.

## Levels

<table>
<tr><th width="160">Level</th><th width="200">Numbers to start</th><th width="480">What it takes</th></tr>
<tr><td>Easy</td><td>36 to 40</td><td>One number at a time</td></tr>
<tr><td>Medium</td><td>30 to 35</td><td>Seeing where a number must be in a box or row</td></tr>
<tr><td>Hard</td><td>26 to 31</td><td>Pairs and triples</td></tr>
<tr><td>Expert</td><td>22 to 28</td><td>X-Wing, Swordfish or XY-Wing</td></tr>
</table>

## How to play

- Tap a cell, then a number. **Notes** writes small pencil marks instead.
- **Undo** goes back one move, and **Hint** fills in one number.
- Each level keeps its own puzzle, so you can carry on later.
- Three looks, Jade, Ink and Paper, each with its own garden.

## For developers

Plain HTML, CSS and JavaScript, with no build step.

```
npm install
npm run serve    # play it here
npm test         # puzzles, solver
npm run test:ui  # in a browser
```

How it works inside, and how the tests and releases run: [DETAILS.md](DETAILS.md)
