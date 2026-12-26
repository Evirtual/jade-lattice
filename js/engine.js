// Jade Lattice: Sudoku engine. Pure functions over plain arrays. No DOM, no clock, no Math.random.
// A grid is an array of 81 numbers, row by row: 1-9 for a digit, 0 for an empty cell.
//
// How a puzzle is made: a seeded generator fills a whole grid at random, then takes digits away in
// rotationally symmetric pairs, keeping only removals after which the puzzle still has exactly one
// solution. The result is graded by a logical solver that works the way a person does, using the
// easiest technique that makes progress; a puzzle is kept only if its number of givens and the hardest
// technique it needs fit the chosen level. The same level and seed always make the same puzzle.
const Engine = (() => {
  // ---------- the board ----------
  const ROW = i => (i / 9) | 0, COL = i => i % 9, BOX = i => ((ROW(i) / 3) | 0) * 3 + ((COL(i) / 3) | 0);
  const UNITS = [];                                    // 27 units: 9 rows, 9 columns, 9 boxes
  for (let r = 0; r < 9; r++) UNITS.push([...Array(9)].map((_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) UNITS.push([...Array(9)].map((_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) UNITS.push([...Array(9)].map((_, k) => (((b / 3) | 0) * 3 + ((k / 3) | 0)) * 9 + (b % 3) * 3 + (k % 3)));
  const PEERS = [...Array(81)].map((_, i) => {
    const s = new Set();
    for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) s.add(j);
    return [...s];
  });
  const BIT = d => 1 << (d - 1), ALL = 0x1ff;
  const POP = new Uint8Array(512); for (let m = 1; m < 512; m++) POP[m] = POP[m >> 1] + (m & 1);
  const digitsOf = m => { const a = []; for (let d = 1; d <= 9; d++) if (m & BIT(d)) a.push(d); return a; };
  const lowDigit = m => 32 - Math.clz32(m & -m);       // the smallest digit in a mask

  // ---------- the levels ----------
  // tiers of technique: 1 singles (naked and hidden), 2 locked candidates (pointing and claiming),
  // 3 naked and hidden pairs and triples, 4 X-Wing, Swordfish and XY-Wing, 5 beyond those (chains or trial).
  const TECH = { 1: 'Singles', 2: 'Locked candidates', 3: 'Pairs and triples', 4: 'X-Wing, Swordfish, XY-Wing', 5: 'Beyond X-Wing and XY-Wing' };
  const LEVELS = {
    easy:   { name: 'Easy',   givens: [36, 40], tiers: [1, 1], says: 'singles only (a cell with one possible digit, or a digit with one possible cell)' },
    medium: { name: 'Medium', givens: [30, 35], tiers: [2, 2], says: 'singles and at least one locked-candidates step (pointing or claiming)' },
    hard:   { name: 'Hard',   givens: [26, 31], tiers: [3, 3], says: 'at least one naked or hidden pair or triple, nothing harder' },
    expert: { name: 'Expert', givens: [22, 28], tiers: [4, 4], says: 'at least one X-Wing, Swordfish or XY-Wing, nothing harder' },
  };
  const ORDER = ['easy', 'medium', 'hard', 'expert'];

  // seeded generator (mulberry32): the same seed always gives the same numbers
  function rng32(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const int = (r, n) => Math.floor(r() * n);
  function mix(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = int(r, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- checking ----------
  const isGrid = g => Array.isArray(g) && g.length === 81 && g.every(v => Number.isInteger(v) && v >= 0 && v <= 9);
  // cells whose digit is repeated in a row, column or box
  function conflicts(g) {
    const bad = new Set();
    for (const u of UNITS) {
      const seen = {};
      for (const i of u) if (g[i]) (seen[g[i]] ||= []).push(i);
      for (const k in seen) if (seen[k].length > 1) seen[k].forEach(i => bad.add(i));
    }
    return bad;
  }
  const filled = g => g.every(v => v > 0);
  const solvedOk = g => isGrid(g) && filled(g) && conflicts(g).size === 0;

  // ---------- the solver: depth-first search, always on the cell with fewest options ----------
  // returns up to `limit` solutions; order(r) shuffles the digits tried when making a random full grid
  function search(grid, limit, r) {
    const g = grid.slice(), rows = new Int32Array(9), cols = new Int32Array(9), boxes = new Int32Array(9);
    for (let i = 0; i < 81; i++) if (g[i]) {
      const b = BIT(g[i]);
      if ((rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & b) return [];   // a repeated digit: no solution
      rows[ROW(i)] |= b; cols[COL(i)] |= b; boxes[BOX(i)] |= b;
    }
    const empties = []; for (let i = 0; i < 81; i++) if (!g[i]) empties.push(i);
    const out = [];
    (function go(n) {
      if (out.length >= limit) return;
      if (n === empties.length) { out.push(g.slice()); return; }
      // pick the empty cell with the fewest options
      let best = -1, bestM = 0, bestC = 10;
      for (let k = n; k < empties.length; k++) {
        const i = empties[k], m = ALL & ~(rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]), c = POP[m];
        if (c < bestC) { bestC = c; best = k; bestM = m; if (c < 2) break; }
      }
      if (bestC === 0) return;
      [empties[n], empties[best]] = [empties[best], empties[n]];
      const i = empties[n], ri = ROW(i), ci = COL(i), bi = BOX(i);
      const ds = digitsOf(bestM); if (r) mix(r, ds);
      for (const d of ds) {
        const b = BIT(d);
        g[i] = d; rows[ri] |= b; cols[ci] |= b; boxes[bi] |= b;
        go(n + 1);
        rows[ri] &= ~b; cols[ci] &= ~b; boxes[bi] &= ~b; g[i] = 0;
        if (out.length >= limit) break;
      }
      [empties[n], empties[best]] = [empties[best], empties[n]];
    })(0);
    return out;
  }
  const count = (g, limit = 2) => search(g, limit).length;
  const solve = g => (isGrid(g) ? search(g, 1)[0] || null : null);

  // ---------- the grader: a logical solver ----------
  function grade(grid) {
    const v = grid.slice(), cand = new Int32Array(81);
    for (let i = 0; i < 81; i++) if (!v[i]) { let m = ALL; for (const p of PEERS[i]) if (v[p]) m &= ~BIT(v[p]); cand[i] = m; }
    const used = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const place = (i, d) => { v[i] = d; cand[i] = 0; for (const p of PEERS[i]) cand[p] &= ~BIT(d); };
    const cut = (i, m) => { if (!v[i] && (cand[i] & m)) { cand[i] &= ~m; return true; } return false; };

    function singles() {
      for (let i = 0; i < 81; i++) if (!v[i] && POP[cand[i]] === 1) { place(i, lowDigit(cand[i])); return true; }
      for (const u of UNITS) for (let d = 1; d <= 9; d++) {
        let at = -1, n = 0;
        for (const i of u) if (!v[i] && (cand[i] & BIT(d))) { at = i; n++; }
        if (n === 1) { place(at, d); return true; }
      }
      return false;
    }
    function locked() {
      let ch = false;
      for (let d = 1; d <= 9; d++) {
        const b = BIT(d);
        for (let u = 0; u < 27; u++) {
          const cells = UNITS[u].filter(i => !v[i] && (cand[i] & b));
          if (cells.length < 2) continue;
          if (u >= 18) {                                // pointing: a box's options for d all in one row or column
            const r0 = ROW(cells[0]), c0 = COL(cells[0]);
            if (cells.every(i => ROW(i) === r0)) for (const i of UNITS[r0]) if (BOX(i) !== u - 18) ch = cut(i, b) || ch;
            if (cells.every(i => COL(i) === c0)) for (const i of UNITS[9 + c0]) if (BOX(i) !== u - 18) ch = cut(i, b) || ch;
          } else {                                      // claiming: a row's or column's options for d all in one box
            const b0 = BOX(cells[0]);
            if (cells.every(i => BOX(i) === b0)) for (const i of UNITS[18 + b0]) if (!UNITS[u].includes(i)) ch = cut(i, b) || ch;
          }
          if (ch) return true;
        }
      }
      return false;
    }
    function combos(a, k, start = 0, pre = [], out = []) {
      if (pre.length === k) { out.push(pre); return out; }
      for (let j = start; j < a.length; j++) combos(a, k, j + 1, [...pre, a[j]], out);
      return out;
    }
    function subsets() {
      for (const k of [2, 3]) for (const u of UNITS) {
        const open = u.filter(i => !v[i]);
        if (open.length <= k) continue;
        // naked: k cells whose options together are k digits
        for (const set of combos(open.filter(i => POP[cand[i]] <= k), k)) {
          const m = set.reduce((a, i) => a | cand[i], 0);
          if (POP[m] !== k) continue;
          let ch = false;
          for (const i of open) if (!set.includes(i)) ch = cut(i, m) || ch;
          if (ch) return true;
        }
        // hidden: k digits that fit only in the same k cells
        const ds = []; for (let d = 1; d <= 9; d++) { const n = open.filter(i => cand[i] & BIT(d)).length; if (n >= 2 && n <= k) ds.push(d); }
        for (const set of combos(ds, k)) {
          const m = set.reduce((a, d) => a | BIT(d), 0);
          const cells = open.filter(i => cand[i] & m);
          if (cells.length !== k) continue;
          let ch = false;
          for (const i of cells) ch = cut(i, ALL & ~m) || ch;
          if (ch) return true;
        }
      }
      return false;
    }
    // X-Wing (n=2) and Swordfish (n=3), on rows and on columns
    function fish(n) {
      for (let d = 1; d <= 9; d++) {
        const b = BIT(d);
        for (const byRow of [true, false]) {
          const lines = [];
          for (let L = 0; L < 9; L++) {
            const pos = UNITS[byRow ? L : 9 + L].filter(i => !v[i] && (cand[i] & b)).map(i => (byRow ? COL(i) : ROW(i)));
            if (pos.length >= 2 && pos.length <= n) lines.push({ L, pos });
          }
          for (const set of combos(lines, n)) {
            const across = new Set(set.flatMap(x => x.pos));
            if (across.size !== n) continue;
            const mine = new Set(set.map(x => x.L));
            let ch = false;
            for (const a of across) for (const i of UNITS[byRow ? 9 + a : a]) if (!mine.has(byRow ? ROW(i) : COL(i))) ch = cut(i, b) || ch;
            if (ch) return true;
          }
        }
      }
      return false;
    }
    function xyWing() {
      const two = []; for (let i = 0; i < 81; i++) if (!v[i] && POP[cand[i]] === 2) two.push(i);
      for (const p of two) {
        const wings = PEERS[p].filter(q => !v[q] && POP[cand[q]] === 2 && POP[cand[q] & cand[p]] === 1);
        for (let a = 0; a < wings.length; a++) for (let b = a + 1; b < wings.length; b++) {
          const x = wings[a], y = wings[b], cx = cand[x] & ~cand[p], cy = cand[y] & ~cand[p];
          if (cx !== cy || (cand[x] & cand[p]) === (cand[y] & cand[p])) continue;
          let ch = false;
          for (const i of PEERS[x]) if (i !== y && i !== p && PEERS[y].includes(i)) ch = cut(i, cx) || ch;
          if (ch) return true;
        }
      }
      return false;
    }

    for (;;) {
      if (v.every(x => x)) break;
      for (let i = 0; i < 81; i++) if (!v[i] && !cand[i]) return { tier: 0, solved: false, used, contradiction: true };
      if (singles()) { used[1]++; continue; }
      if (locked()) { used[2]++; continue; }
      if (subsets()) { used[3]++; continue; }
      if (fish(2) || fish(3) || xyWing()) { used[4]++; continue; }
      return { tier: 5, solved: false, used };
    }
    const tier = used[4] ? 4 : used[3] ? 3 : used[2] ? 2 : 1;
    return { tier, solved: conflicts(v).size === 0, used };
  }

  // ---------- making a puzzle ----------
  const MAX_TRIES = 5000;
  function generate(level, seed) {
    const L = LEVELS[level];
    if (!L) throw new Error('unknown level ' + level);
    const r = rng32(seed);
    const [lo, hi] = L.givens, [t0, t1] = L.tiers;
    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      const solution = search(Array(81).fill(0), 1, r)[0];
      const p = solution.slice();
      const target = lo + int(r, hi - lo + 1);
      let givens = 81, best = null;
      for (const i of mix(r, [...Array(41).keys()])) {   // cell i and its mirror 80-i go together
        if (givens - (i === 40 ? 1 : 2) < lo) continue;
        const a = p[i], b = p[80 - i];
        p[i] = 0; p[80 - i] = 0;
        if (count(p, 2) !== 1) { p[i] = a; p[80 - i] = b; continue; }
        givens -= i === 40 ? 1 : 2;
        if (givens > target) continue;
        const g = grade(p);
        if (g.tier > t1) { p[i] = a; p[80 - i] = b; givens += i === 40 ? 1 : 2; continue; }   // too hard: put it back
        if (g.tier >= t0) { best = { puzzle: p.slice(), tier: g.tier, used: g.used }; break; }
      }
      if (best) return { level, seed: seed >>> 0, puzzle: best.puzzle, solution, givens: best.puzzle.filter(Boolean).length, tier: best.tier, used: best.used, attempts: attempt + 1 };
    }
    throw new Error(`no ${level} puzzle from seed ${seed} in ${MAX_TRIES} tries`);
  }

  // ---------- helpers for the game ----------
  const encode = g => g.join('');
  const decode = s => (typeof s === 'string' && /^[0-9]{81}$/.test(s) ? [...s].map(Number) : null);
  // the digits still possible in cell i, given the digits on the board
  function options(g, i) { if (g[i]) return 0; let m = ALL; for (const p of PEERS[i]) if (g[p]) m &= ~BIT(g[p]); return m; }
  const fmtTime = ms => {
    const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  };
  const serial = (level, seed) => `${ORDER.indexOf(level) + 1}-${String(seed >>> 0).padStart(10, '0')}`;

  return { ROW, COL, BOX, UNITS, PEERS, BIT, POP, digitsOf, LEVELS, ORDER, TECH, rng32, isGrid, conflicts, filled, solvedOk,
    count, solve, grade, generate, encode, decode, options, fmtTime, serial };
})();
if (typeof module !== 'undefined') module.exports = Engine;
// the game also starts this file as a worker, so a puzzle that takes long to make doesn't stop the page
if (typeof importScripts === 'function') onmessage = e => {
  const { id, level, seed } = e.data; let p = null;
  try { p = Engine.generate(level, seed); } catch {}
  postMessage({ id, p });
};
