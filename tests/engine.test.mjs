// Engine tests. Run with:  npm test
// The engine is js/engine.js, the same file the page loads, so what is tested is exactly what players get.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
const E = new Function('module', src + ';return Engine')(undefined);
const seedOf = i => (Math.imul(i + 1, 2654435761) >>> 0) || 1;
const PER_LEVEL = 40;                                      // puzzles made per level in the main test

// the figures the game prints in its Menu and README; if the levels change, these must be changed on purpose
const PUBLISHED = { easy: [36, 40, 1], medium: [30, 35, 2], hard: [26, 31, 3], expert: [22, 28, 4] };

// a well-known puzzle, and grids that must be refused
const KNOWN = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const KNOWN_SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

const made = {};
for (const lv of E.ORDER) made[lv] = [...Array(PER_LEVEL)].map((_, i) => E.generate(lv, seedOf(i)));

test('four levels, published givens and techniques', () => {
  assert.deepEqual(E.ORDER, ['easy', 'medium', 'hard', 'expert']);
  for (const lv of E.ORDER) {
    const L = E.LEVELS[lv];
    assert.deepEqual([...L.givens, L.tiers[0]], PUBLISHED[lv], lv);
    assert.equal(L.tiers[0], L.tiers[1], `${lv}: one technique tier per level`);
  }
});

test('the board: 27 units of 9, every cell has 20 peers', () => {
  assert.equal(E.UNITS.length, 27);
  for (const u of E.UNITS) assert.equal(new Set(u).size, 9);
  for (let i = 0; i < 81; i++) assert.equal(E.PEERS[i].length, 20);
});

test('the solver solves a known puzzle, and refuses broken ones', () => {
  assert.equal(E.encode(E.solve(E.decode(KNOWN))), KNOWN_SOLUTION);
  assert.equal(E.count(E.decode(KNOWN), 5), 1);
  const clash = E.decode(KNOWN); clash[1] = 5;              // two 5s in the top row
  assert.equal(E.solve(clash), null);
  assert.deepEqual([...E.conflicts(clash)].sort((a, b) => a - b), [0, 1]);
  assert.equal(E.solve([1, 2, 3]), null);
  assert.ok(E.count(Array(81).fill(0), 2) === 2, 'an empty grid has many solutions');
  const few = E.decode(KNOWN).map((v, i) => (i < 9 ? 0 : v));   // the top row emptied: still one solution?
  assert.ok(E.count(few, 2) >= 1);
});

test('every generated puzzle has exactly one solution, and it is the one stored with it', () => {
  for (const lv of E.ORDER) for (const p of made[lv]) {
    assert.equal(E.count(p.puzzle, 2), 1, `${lv} ${p.seed}: solutions`);
    assert.deepEqual(E.solve(p.puzzle), p.solution, `${lv} ${p.seed}: solver agrees`);
    assert.ok(E.solvedOk(p.solution), `${lv} ${p.seed}: the solution is a valid grid`);
    p.puzzle.forEach((v, i) => v && assert.equal(v, p.solution[i], 'givens match the solution'));
    p.puzzle.forEach((v, i) => assert.equal(!!v, !!p.puzzle[80 - i], 'givens are rotationally symmetric'));
  }
});

test('givens are within the range of each level', () => {
  for (const lv of E.ORDER) {
    const [lo, hi] = E.LEVELS[lv].givens;
    for (const p of made[lv]) {
      const n = p.puzzle.filter(Boolean).length;
      assert.equal(n, p.givens);
      assert.ok(n >= lo && n <= hi, `${lv} ${p.seed}: ${n} givens, not ${lo}-${hi}`);
    }
  }
});

test('each level needs exactly its techniques: the logical solver finishes every puzzle at that tier', () => {
  for (const lv of E.ORDER) for (const p of made[lv]) {
    const g = E.grade(p.puzzle);
    assert.ok(g.solved, `${lv} ${p.seed}: logical solve`);
    assert.equal(g.tier, E.LEVELS[lv].tiers[0], `${lv} ${p.seed}: tier`);
  }
});

test('the same seed gives the same puzzle; different seeds give different ones', () => {
  for (const lv of E.ORDER) {
    for (const p of made[lv].slice(0, 5)) assert.deepEqual(E.generate(lv, p.seed).puzzle, p.puzzle, `${lv} ${p.seed}`);
    assert.equal(new Set(made[lv].map(p => E.encode(p.puzzle))).size, PER_LEVEL, `${lv}: all different`);
  }
});

test('helpers: options, time format, serial, encode and decode', () => {
  const g = E.decode(KNOWN);
  assert.deepEqual(E.digitsOf(E.options(g, 2)), [1, 2, 4]);
  assert.equal(E.options(g, 0), 0, 'a filled cell has no options');
  assert.equal(E.fmtTime(0), '0:00'); assert.equal(E.fmtTime(65999), '1:05'); assert.equal(E.fmtTime(3725000), '1:02:05');
  assert.equal(E.serial('hard', 42), '3-0000000042');
  assert.equal(E.decode('12'), null); assert.equal(E.decode('x'.repeat(81)), null);
  assert.equal(E.encode(E.decode(KNOWN)), KNOWN);
});

test('timing: a sample of seeds per level (reported, with a generous ceiling)', () => {
  const lines = [];
  for (const lv of E.ORDER) {
    const ms = [];
    for (let i = 0; i < 25; i++) { const t = performance.now(); E.generate(lv, seedOf(1000 + i)); ms.push(performance.now() - t); }
    ms.sort((a, b) => a - b);
    const med = ms[12], max = ms[24];
    lines.push(`${lv.padEnd(7)} median ${med.toFixed(0).padStart(4)} ms, slowest ${max.toFixed(0).padStart(4)} ms`);
    assert.ok(med < 1500 && max < 8000, `${lv}: median ${med.toFixed(0)} ms, slowest ${max.toFixed(0)} ms`);
  }
  console.log('  ' + lines.join('\n  '));
});
