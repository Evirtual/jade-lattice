(() => {
const E = Engine;
const KEY = 'jadeLattice9';
const TEST = new URLSearchParams(location.search).has('test');
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
// writing the same text again still swaps the text node, and the next measure pays a layout for it
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const L = lv => E.LEVELS[lv];
const randSeed = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] || 1; };
const THEMES = ['jade', 'ink', 'paper'];
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const spoken = lv => L(lv).givens.join(' to ') + ' numbers to start';
const rc = i => `row ${E.ROW(i) + 1}, column ${E.COL(i) + 1}`;

// ---------- state + storage ----------
const blank = () => ({ played: 0, solved: 0, best: null, hints: 0 });
let S = { v: 1, level: 'easy', theme: 'jade', notes: false, opts: { check: false, auto: true, same: true, peers: true, garden: true }, stats: {}, games: {} };   // games: one puzzle for each level
const G = () => S.games[home ? pick : S.level] || null;   // on the main screen: the one in view
let SOL = null;                                          // the solution of the puzzle in play (worked out, not saved)
let home = true, pick = 'easy', homeNote = '';              // the main screen, the level it shows, and what it has to say
let busy = false, fast = false, paused = false, note = '', noteTone = '';
let nextSeed = TEST && +new URLSearchParams(location.search).get('seed') || null;   // tests can ask for a puzzle
let runFrom = null;                                      // when the clock last started running
const okN = x => Number.isInteger(x) && x >= 0 && x < 1e12;
function readGame(g) {
  // a saved puzzle is used only if it is whole: entries that fit its puzzle (and, checked when it is opened, one solution)
  if (!g || typeof g !== 'object' || !L(g.level)) return null;
  const p = E.decode(g.puzzle);
  if (!p || !E.isGrid(g.vals) || !Array.isArray(g.notes) || g.notes.length !== 81) return null;
  if (!g.notes.every(n => Number.isInteger(n) && n >= 0 && n < 512)) return null;
  if (p.some((v, i) => v && g.vals[i] !== v)) return null;
  const hinted = Array.isArray(g.hinted) ? g.hinted.filter(i => Number.isInteger(i) && i >= 0 && i < 81 && !p[i]) : [];
  const undo = Array.isArray(g.undo) ? g.undo.filter(u => u && Array.isArray(u.c) && u.c.every(c => Array.isArray(c) && c.length === 3 && !p[c[0]])).slice(-300) : [];
  return { level: g.level, seed: okN(g.seed) ? g.seed : 0, puzzle: g.puzzle, vals: g.vals.slice(), notes: g.notes.slice(), hinted, undo,
    elapsed: Number.isFinite(g.elapsed) && g.elapsed >= 0 ? Math.round(g.elapsed) : 0, hints: okN(g.hints) ? g.hints : 0, mistakes: okN(g.mistakes) ? g.mistakes : 0,
    counted: !!g.counted, done: !!g.done, sel: Number.isInteger(g.sel) && g.sel >= -1 && g.sel < 81 ? g.sel : -1, newBest: !!g.newBest };
}
function load() {
  let s = null, raw = null;
  try { raw = localStorage.getItem(KEY); s = JSON.parse(raw); } catch {}
  if (s && typeof s === 'object') {
    if (L(s.level)) S.level = s.level;
    if (THEMES.includes(s.theme)) S.theme = s.theme;
    S.notes = !!s.notes;
    if (s.opts && typeof s.opts === 'object') for (const k of Object.keys(S.opts)) if (typeof s.opts[k] === 'boolean') S.opts[k] = s.opts[k];
    if (s.stats && typeof s.stats === 'object') for (const lv of E.ORDER) {
      const x = s.stats[lv];
      if (x && okN(x.played) && okN(x.solved) && okN(x.hints) && (x.best === null || okN(x.best))) S.stats[lv] = { played: x.played, solved: x.solved, best: x.best, hints: x.hints };
    }
    // before 1.0.9 there was one saved puzzle, S.g; it becomes the one of its own level
    const old = s.g ? [s.g] : [], all = s.games && typeof s.games === 'object' ? E.ORDER.map(lv => s.games[lv]).filter(Boolean) : [];
    for (const x of [...old, ...all]) {
      const g = readGame(x);
      if (g) { S.games[g.level] = g; if (x === s.g) S.level = g.level; }
      else homeNote = 'A saved puzzle could not be read';
    }
  } else if (raw) homeNote = 'The saved game could not be read';
  for (const lv of E.ORDER) if (!S.stats[lv]) S.stats[lv] = blank();
}
function save() {
  clearTimeout(saveT); saveT = 0;
  const g = G();
  if (g && runFrom != null) { const now = performance.now(); g.elapsed += now - runFrom; runFrom = now; }
  if (g) g.elapsed = Math.round(g.elapsed);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
}
// a tap is saved a moment after the last one; leaving the page, the game or the screen saves at once
let saveT = 0;
const saveSoon = () => { if (fast) return save(); clearTimeout(saveT); saveT = setTimeout(save, 400); };
// S.level is the level in play, and the one the main screen opens on
load();
pick = S.level;
let PZ = null;                                            // the givens of the puzzle in play

// ---------- the clock: runs only while the puzzle is on screen ----------
const menuOpen = () => $('menu').open;
const running = () => !!(!home && PZ && G() && !G().done && !paused && !busy && !menuOpen() && document.visibilityState === 'visible');
function syncClock() {
  const on = running();
  if (on && runFrom == null) runFrom = performance.now();
  else if (!on && runFrom != null) { G().elapsed += performance.now() - runFrom; runFrom = null; save(); }
}
const elapsed = () => (G() ? G().elapsed + (runFrom != null ? performance.now() - runFrom : 0) : 0);
let lastSave = 0;
setInterval(() => {
  syncClock();
  if (home) return;
  setText($('vTime'), E.fmtTime(elapsed()));   // 4 ticks a second, one new value: an unchanged text is not written, so no layout
  if (runFrom != null && performance.now() - lastSave > 5000) { lastSave = performance.now(); save(); }
}, 250);
document.addEventListener('visibilitychange', () => { syncClock(); save(); rest(); });
addEventListener('pagehide', () => { syncClock(); if (!TEST) save(); });   // the UI tests put your saved game back as they leave

// ---------- the board ----------
const cells = [];
function buildGrid() {
  const grid = $('grid');
  grid.innerHTML = '';
  for (let b = 0; b < 9; b++) {
    const box = document.createElement('div'); box.className = 'box'; box.setAttribute('role', 'presentation');
    for (const i of E.UNITS[18 + b]) {
      const c = document.createElement('div'); c.className = 'cell'; c.dataset.i = i; c.id = 'c' + i; c.tabIndex = -1; c.style.setProperty('--r', E.ROW(i));
      c.setAttribute('role', 'gridcell'); c.setAttribute('aria-colindex', E.COL(i) + 1);
      cells[i] = c; box.append(c);
    }
    grid.append(box);
  }
  // the boxes are nine by nine for the eye; a screen reader gets rows
  for (let r = 0; r < 9; r++) { const w = document.createElement('div'); w.className = 'sr'; w.setAttribute('role', 'row'); w.setAttribute('aria-rowindex', r + 1); w.setAttribute('aria-owns', E.UNITS[r].map(i => 'c' + i).join(' ')); grid.append(w); }
  $('pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button class="dig" data-d="${d}"><b>${d}</b><small></small></button>`).join('');
}
const cellKey = [], cellHtml = [];
function renderGrid() {
  const g = G(), sel = g ? g.sel : -1, v = g ? g.vals : null;
  const selV = sel >= 0 && v ? v[sel] : 0;
  const clash = g ? E.conflicts(v) : new Set();
  const hidden = paused || busy || !g || !PZ, soft = !fast && !RM.matches && !hidden && !swapped;
  swapped = false;
  const at = sel >= 0 ? sel : lastCell;                     // Tab reaches one cell, the arrows go from there
  if (at !== tabCell) { if (tabCell >= 0) cells[tabCell].tabIndex = -1; cells[at].tabIndex = 0; tabCell = at; }
  if (sel >= 0) lastCell = sel;
  for (let i = 0; i < 81; i++) {
    const c = cells[i];
    if (hidden) { if (cellKey[i] !== 'x') { c.className = 'cell'; c.innerHTML = ''; c.setAttribute('aria-label', busy ? 'Not ready' : 'Hidden'); c.removeAttribute('aria-selected'); cellKey[i] = 'x'; cellHtml[i] = ''; } continue; }
    const val = v[i], gv = PZ[i];
    const cls = ['cell'];
    if (gv) cls.push('given');
    if (i === sel) cls.push('sel');
    else if (S.opts.same && selV && val === selV) cls.push('same');
    else if (S.opts.peers && sel >= 0 && (E.ROW(i) === E.ROW(sel) || E.COL(i) === E.COL(sel) || E.BOX(i) === E.BOX(sel))) cls.push('peer');
    if (val && !gv && S.opts.check && val !== SOL[i]) cls.push('wrong');
    if (clash.has(i)) cls.push('clash');
    if (val === SOL[i] && g.hinted.includes(i)) cls.push('hinted');
    let html;
    if (val) html = `<span class="v">${val}</span>`;
    else if (g.notes[i]) html = '<span class="nt">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => g.notes[i] & E.BIT(d) ? `<i${S.opts.same && d === selV ? ' class="hl"' : ''}>${d}</i>` : '<i></i>').join('') + '</span>';
    else html = '';
    const label = `Row ${E.ROW(i) + 1}, column ${E.COL(i) + 1}: ` + (val ? val + (gv ? ', given' : '') : g.notes[i] ? 'notes ' + E.digitsOf(g.notes[i]).join(' ') : 'empty');
    const key = cls.join(' ') + '|' + html;
    if (cellKey[i] === key) continue;
    cellKey[i] = key;
    const was = c.querySelector('.v')?.textContent, old = cellHtml[i];
    c.className = cls.join(' ');
    c.setAttribute('aria-selected', String(i === sel));
    if (cellHtml[i] !== html) { cellHtml[i] = html; c.innerHTML = html; if (soft && old && old !== 'x' && (!val || !was) && !html.includes('nt')) fadeOut(c, old); c.setAttribute('aria-label', label); }
    else if (!html || !c.hasAttribute('aria-label')) c.setAttribute('aria-label', label);
    if (val && String(val) !== was && !gv && !fast && !RM.matches && popNext === i) c.classList.add('pop');
  }
  popNext = -1;
}
let popNext = -1, tabCell = -1, lastCell = 40;
let swapped = false;                                      // another puzzle is on the board: nothing of the last one fades out
function fadeOut(c, html) {
  const o = document.createElement('span'); o.className = 'gone'; o.setAttribute('aria-hidden', 'true'); o.innerHTML = html.replace('class="v"', '');
  c.append(o); o.onanimationend = () => o.remove(); setTimeout(() => o.remove(), 400);
}

// ---------- messages ----------
function setMsg(t, tone = '') {
  const m = $('msg'), s = m.firstElementChild;
  const changed = s.textContent !== t;
  if (m.className !== tone) m.className = tone;
  if (changed) s.textContent = t;
  fitMsg();
  if (changed && t && !fast && !RM.matches) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
}
// measuring forces a layout, and render() runs on every tap: so the fit is redone only when the text or tone changed,
// or when force says the box or the fonts did (the ResizeObserver, fonts.ready)
// Android's text size setting scales the sizes set here too: dr is the size as drawn, whatever that setting is
function drawAt(el, dr) {
  el.style.fontSize = dr + 'px';
  const got = parseFloat(getComputedStyle(el).fontSize);
  if (Math.abs(got - dr) > 0.01) el.style.fontSize = dr * dr / got + 'px';
}
function fitMsg(force) {
  const m = $('msg'), s = m.firstElementChild, k = s.textContent + '|' + m.className;
  if (!force && s._fit === k) return;
  s._fit = k;
  s.style.fontSize = '';
  let px = parseFloat(getComputedStyle(s).fontSize);
  s.style.maxWidth = 'none';                                // the whole pill as wide as its text wants it, so the text stays inside it
  while (s.offsetWidth > m.clientWidth - 8 && px > 8) drawAt(s, px -= 0.5);
  s.style.maxWidth = '';
}
// a value shrinks to fit its box instead of being cut off; like fitMsg, measured again only when its text or class changed, or on force
function fitVal(b, force) {
  const k = b.textContent + '|' + b.className;
  if (!force && b._fit === k) return;
  b._fit = k;
  b.style.fontSize = '';
  let px = parseFloat(getComputedStyle(b).fontSize);
  while (b.scrollWidth > b.clientWidth + 0.5 && px > 8) drawAt(b, px -= 0.5);
}
const fitAll = force => { for (const b of document.querySelectorAll('#bar small,#bar b,.tool>span')) fitVal(b, force); if (force) { fitName(); fitHome(true); } };
// the game's name stays clear of the header's buttons, 8px or more each side
function fitName() {
  for (const n of document.querySelectorAll('.brand')) {
    const bar = n.parentElement;
    if (!bar.clientWidth) continue;
    n.style.fontSize = '';
    let px = parseFloat(getComputedStyle(n).fontSize);
    const from = bar.querySelector('#backBtn').getBoundingClientRect().right + 6, to = $('pauseBtn').getBoundingClientRect().left - 6, over = () => { const r = n.getBoundingClientRect(); return r.left < from || r.right > to; };
    while (over() && px > 9) drawAt(n, px -= 0.5);
  }
}
// the line over the keys speaks only when there is something to say; which cell is picked, the board shows (and a screen reader reads the cell itself)
function message() {
  const g = G();
  if (note) return setMsg(note, noteTone);
  if (busy) return setMsg(`Making ${/^[EAIOU]/.test(L(S.level).name) ? 'an' : 'a'} ${L(S.level).name} puzzle\u2026`);
  setMsg(g && !g.done && !paused && !g.counted && g.sel < 0 ? 'Tap a cell, then a digit' : '');
}

// ---------- rendering ----------
function render() {
  const g = G(), off = !busy && (!g || g.done || paused);   // while a puzzle is made the keys do nothing but keep their look: it takes a blink
  renderGrid();
  setText($('vLevel'), L(level()).name);
  setText($('vTime'), E.fmtTime(elapsed()));
  const mi = $('vMist');
  if (S.opts.check) { setText(mi, g ? String(g.mistakes) : '0'); mi.className = g && g.mistakes ? 'bad' : ''; }
  else { setText(mi, 'Not checked'); mi.className = 'off'; }
  const used = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (g) for (const v of g.vals) used[v]++;
  document.querySelectorAll('.dig').forEach(b => {
    const d = +b.dataset.d, left = Math.max(0, 9 - used[d]);
    setText(b.querySelector('small'), g && !busy ? String(left) : '');
    b.classList.toggle('full', !!g && !busy && left === 0);
    b.classList.toggle('note', S.notes);
    b.disabled = off;
    if (g && left === 0 && !off && !busy) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    b.setAttribute('aria-label', `${d}, ${left} left to place`);
    b.title = `${d} (${left} left to place)`;
  });
  $('notes').setAttribute('aria-pressed', String(S.notes));
  setText($('notesState'), S.notes ? 'on' : 'off');
  setText($('hintCount'), g ? String(g.hints) : '0');
  $('hint').setAttribute('aria-label', `Hint, ${g ? g.hints : 0} used in this puzzle`);
  fitAll();
  $('undo').disabled = off || busy || !g.undo.length;
  $('erase').disabled = off;
  $('notes').disabled = off;
  $('hint').disabled = off;
  $('pauseBtn').disabled = home || !g || g.done || busy;
  renderPause();
  $('pauseCover').hidden = !paused || !g || g.done;
  const over = !home && !!(g && g.done), card = over && !celebrating;
  $('keys').classList.toggle('over', card);
  if (card) renderDone();
  if (card && $('done').hidden) { $('done').hidden = false; $('done').classList.toggle('in', !fast); if (!home) $('doneTitle').focus({ preventScroll: true }); }
  else if (!card) $('done').hidden = true;
  if ($('scene').classList.contains('awake') !== over) { $('scene').classList.toggle('awake', over); stir(); }
  rest();
  message();
  note = ''; noteTone = '';
  if (bumpNext) { bump(bumpNext); bumpNext = null; }         // after everything is drawn: drawing takes the class away
}
let bumpNext = null;
let pauseDrawn = null;
function renderPause() {
  if (pauseDrawn === paused) return;
  pauseDrawn = paused;
  $('pauseBtn').innerHTML = paused
    ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>';
  $('pauseBtn').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  $('pauseBtn').title = (paused ? 'Resume' : 'Pause') + ' (P)';
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function renderDone() {
  const g = G(), best = S.stats[g.level].best;
  setText($('doneTitle'), g.newBest ? 'New best!' : 'Solved!');
  const bits = [L(g.level).name + ' in ' + E.fmtTime(g.elapsed)];
  if (g.hints) bits.push(plural(g.hints, 'hint'));
  if (S.opts.check && g.mistakes) bits.push(plural(g.mistakes, 'mistake'));
  if (best != null && !g.newBest) bits.push('best ' + E.fmtTime(best));
  setText($('doneLine'), bits.join(', '));
}

// ---------- playing ----------
function select(i) {
  const g = G();
  if (!g || g.done || paused || busy) return;
  g.sel = i; saveSoon(); render();
  if (document.activeElement !== cells[i]) cells[i].focus({ preventScroll: true });
}
function countPlayed() {
  const g = G();
  if (!g.counted) { g.counted = true; S.stats[g.level].played++; }
}
// changes: [cell, new value, new notes]; kept as one step for Undo
function commit(changes, hintCell = -1) {
  const g = G();
  const before = changes.map(([i]) => [i, g.vals[i], g.notes[i]]);
  for (const [i, v, n] of changes) { g.vals[i] = v; g.notes[i] = n; }
  g.undo.push(hintCell >= 0 ? { c: before, h: hintCell } : { c: before });
  if (g.undo.length > 300) g.undo.shift();
  countPlayed();
  $('grid').classList.remove('deal');                       // still coming up: the digits stand at once
}
function clearPeers(i, d, changes) {
  if (!S.opts.auto) return;
  const g = G(), b = E.BIT(d);
  for (const p of E.PEERS[i]) if (!g.vals[p] && (g.notes[p] & b)) changes.push([p, 0, g.notes[p] & ~b]);
}
function cantEdit() {
  const g = G();
  if (!g || g.done || paused || busy) return true;
  if (g.sel < 0) { note = 'Pick a cell first'; render(); return true; }
  if (PZ[g.sel]) { note = `This ${g.vals[g.sel]} can\u2019t be changed`; render(); return true; }
  return false;
}
function digit(d) {
  if (cantEdit()) return;
  const g = G(), i = g.sel;
  // all nine are on the board: the key only takes that digit out of the picked cell
  if (g.vals.filter(v => v === d).length >= 9 && g.vals[i] !== d && !(S.notes && !g.vals[i] && g.notes[i] & E.BIT(d))) { note = `All nine ${d}s are placed`; render(); return; }
  if (S.notes) {
    if (g.vals[i]) { note = 'Notes go in empty cells'; render(); return; }
    commit([[i, 0, g.notes[i] ^ E.BIT(d)]]);
  } else if (g.vals[i] === d) {
    commit([[i, 0, 0]]);
  } else {
    const ch = [[i, d, 0]];
    clearPeers(i, d, ch);
    commit(ch);
    popNext = i;
    if (S.opts.check && d !== SOL[i]) { g.mistakes++; note = `${d} is not right here`; noteTone = 'bad'; bumpNext = $('vMist'); }
  }
  after();
}
function erase() {
  if (cantEdit()) return;
  const g = G(), i = g.sel;
  if (!g.vals[i] && !g.notes[i]) return;
  commit([[i, 0, 0]]);
  after();
}
function undo() {
  const g = G();
  if (!g || g.done || paused || busy || !g.undo.length) return;
  const u = g.undo.pop();
  for (const [i, v, n] of u.c) { g.vals[i] = v; g.notes[i] = n; }
  const h = u.h == null ? -1 : g.hinted.lastIndexOf(u.h);
  if (h >= 0) g.hinted.splice(h, 1);                         // this hint only: an earlier one in the same cell may be what comes back
  g.sel = u.c[0][0];
  if (u.h != null) note = 'Hint undone, still counted';
  saveSoon(); render();
}
function hint() {
  const g = G();
  if (!g || g.done || paused || busy) return;
  let i = g.sel;
  if (i < 0 || PZ[i] || g.vals[i] === SOL[i]) {
    // the easiest cell still empty or wrong: fewest options among the correct digits on the board
    const right = g.vals.map((v, k) => (v === SOL[k] ? v : 0));
    let best = 10; i = -1;
    for (let k = 0; k < 81; k++) if (g.vals[k] !== SOL[k]) { const n = E.POP[E.options(right, k)]; if (n < best) { best = n; i = k; } }
  }
  if (i < 0) return;
  const d = SOL[i], ch = [[i, d, 0]];
  clearPeers(i, d, ch);
  commit(ch, i);
  g.hinted.push(i); g.hints++; S.stats[g.level].hints++;
  g.sel = i; popNext = i;
  note = `${d} in ${rc(i)}`; noteTone = 'gold';
  bumpNext = $('hintCount');
  after();
}
function after() {
  const g = G();
  if (g.vals.every((v, i) => v === SOL[i])) return finish();
  if (E.filled(g.vals) && !note) { note = 'Full, but some digits are wrong'; noteTone = 'bad'; }
  saveSoon(); render();
}
let celebrating = false;
function finish() {
  const g = G();
  syncClock();
  if (runFrom != null) { g.elapsed += performance.now() - runFrom; runFrom = null; }
  g.done = true; g.sel = -1;
  g.elapsed = Math.round(g.elapsed);
  const st = S.stats[g.level];
  st.solved++;
  g.newBest = !g.hints && (st.best == null || g.elapsed < st.best);
  if (g.newBest) st.best = g.elapsed;
  save();
  const calm = fast || RM.matches;
  celebrating = !calm;
  render();
  if (calm) return;
  // the last digit lands, a soft light passes over the board, and then the card comes up where the keys were
  setTimeout(() => { if (celebrating) $('shine').classList.add('on'); }, 200);
  setTimeout(() => { $('shine').classList.remove('on'); if (celebrating) { celebrating = false; render(); } }, 1450);
}
function bump(el) { if (fast || RM.matches) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
let maker = null, making = 0;                            // the worker, and the number of the latest request
const answers = new Map();
function makeAway(level, seed, id) {
  return new Promise((ok, no) => {
    try { maker ||= new Worker('js/engine.js'); } catch { return no(); }
    answers.set(id, p => { answers.delete(id); p ? ok(p) : no(); });
    maker.onmessage = e => answers.get(e.data.id)?.(e.data.p);
    maker.onerror = () => { maker = null; for (const f of [...answers.values()]) f(); };
    maker.postMessage({ id, level, seed });
  });
}
// p: a puzzle from the worker; without one it is made here
function newPuzzle(level, seed, p) {
  for (let k = 0; !p && k < 5; k++) { try { p = E.generate(level, seed); } catch { seed = randSeed(); } }
  const g = S.games[level] = { level, seed: p.seed, puzzle: E.encode(p.puzzle), vals: p.puzzle.slice(), notes: Array(81).fill(0), hinted: [], undo: [],
    elapsed: 0, hints: 0, mistakes: 0, counted: false, done: false, sel: -1, newBest: false };
  whole.set(g, { p: p.puzzle, s: p.solution });
  return g;
}
const nextFirst = () => { const s = nextSeed ?? randSeed(); nextSeed = null; return s; };
// the next puzzle of this level, asked for in the game
function newGame(level) {
  if (runFrom != null) { G().elapsed += performance.now() - runFrom; runFrom = null; }
  busy = true; paused = false; celebrating = false;
  S.level = level;
  render(); placeScene();
  const id = asked[level] = ++making, first = nextFirst();
  const make = p => {
    if (asked[level] !== id) return;                     // another puzzle was asked for meanwhile
    delete asked[level]; newPuzzle(level, first, p);
    busy = false; lastCell = 40;
    if (home) { save(); show(); return; }
    ({ p: PZ, s: SOL } = whole.get(G()));
    save(); render(); deal(); if (menuOpen()) renderMenu();
  };
  if (fast) make(); else setTimeout(() => makeAway(level, first, id).then(make, () => make()), 30);   // let the "Making" message paint first
}
// a new puzzle's digits come up softly, row by row
let dealT = 0;
function deal() {
  if (fast || RM.matches) return;
  const c = $('grid').classList; c.remove('deal'); void $('grid').offsetWidth; c.add('deal');
  clearTimeout(dealT); dealT = setTimeout(() => c.remove('deal'), 420);
}
function togglePause() {
  const g = G();
  if (!g || g.done || busy) return;
  paused = !paused; syncClock();
  if (paused && !fast && !RM.matches) {                     // the cover comes up over the digits, and then they go
    $('pauseCover').hidden = false; $('grid').setAttribute('aria-hidden', 'true');
    renderPause(); setTimeout(() => { $('grid').removeAttribute('aria-hidden'); if (paused) render(); }, 160); rest(); return;
  }
  render(); if (!paused) deal0();
}
// the digits come back all at once, softly
function deal0() { if (fast || RM.matches) return; $('grid').animate([{ opacity: .35 }, { opacity: 1 }], { duration: 150 }); }

// ---------- the main screen: the puzzle of each level is in view, and Play brings the keys ----------
const started = lv => { const g = S.games[lv]; return g && !g.done && (g.counted || g.elapsed >= 1000) ? g : null; };
const whole = new WeakMap(), asked = {};                  // the givens and the solution of each puzzle; the puzzles being made
// what the level has to play: its unfinished puzzle, seen or not. One that was saved is looked through first: it must have one solution
function ready(lv) {
  const g = S.games[lv];
  if (!g || g.done) return null;
  if (!whole.has(g)) {
    const p = E.decode(g.puzzle);
    if (E.count(p, 2) !== 1) { delete S.games[lv]; homeNote = 'The saved puzzle could not be read'; return null; }
    whole.set(g, { p, s: E.solve(p) });
  }
  return whole.get(g);
}
// makes a level's next puzzle before anyone asks to play it, so that the one in view is the one you get. It counts as played from the first move
function prepare(lv) {
  if (asked[lv] || ready(lv)) return;
  const id = asked[lv] = ++making, first = lv === pick ? nextFirst() : randSeed();
  const put = p => {
    if (asked[lv] !== id) return;
    delete asked[lv]; newPuzzle(lv, first, p); save();
    if (home && pick === lv) { show(); deal(); }
  };
  if (fast) put(); else makeAway(lv, first, id).then(put, () => put());
}
const fitHome = force => { for (const x of [$('homeLine'), $('homeSay'), $('play').querySelector('span')]) fitVal(x, force); };
let homeWide = 0;
function renderHome() {
  const i = E.ORDER.indexOf(pick), g = started(pick), best = S.stats[pick].best, name = L(pick).name;
  setText($('homeSay'), homeNote);
  setText($('homeLv'), name);
  const line = spoken(pick).replace(' to start', '<span> to start</span>') + (best == null ? '' : ', best ' + E.fmtTime(best));   // without the last two words where there is little room
  if ($('homeLine').innerHTML !== line) $('homeLine').innerHTML = line;
  setText($('play').querySelector('span'), g ? 'Carry on, ' + E.fmtTime(g.elapsed) : 'Play');
  $('homeNew').setAttribute('aria-label', `New ${name} puzzle`);
  $('homeNew').classList.toggle('none', !g);
  fitHome();
  $('prev').disabled = i === 0; $('next').disabled = i === 3;
  document.querySelectorAll('#dots button').forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
}
// the level on the main screen: its colours, words, garden and puzzle
function show() {
  const k = ready(pick);
  PZ = k && k.p; SOL = k && k.s; swapped = true;
  document.documentElement.dataset.level = pick;
  renderHome(); if (made) render();
  placeScene();
  if (!k) prepare(pick); else if (waiting && made) goIn();
}
// one level fades into the next, all at once
let fading = null;
function softly(f) {
  if (fast || document.hidden || !document.startViewTransition) return f();
  fading?.skipTransition();
  const t = fading = document.startViewTransition(f);
  t.ready.catch(() => {}); t.finished.finally(() => { if (fading === t) fading = null; });
}
// While one level fades into the next the browser shows a picture of the page, and a press lands on the page itself:
// the press ends the fade, and goes to the button that is there
let caught = false;
document.addEventListener('pointerdown', e => { caught = !!fading && e.target === document.documentElement; if (caught) fading.skipTransition(); }, true);
document.addEventListener('click', e => {
  if (!caught) return;
  caught = false; if (e.target !== document.documentElement) return;
  const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('button');
  if (b && !b.disabled) { b.focus({ preventScroll: true }); b.click(); }
}, true);
function choose(i) {
  const lv = E.ORDER[Math.max(0, Math.min(3, i))];
  if (lv === pick || way || waiting) return;
  pick = lv; homeNote = ''; softly(show); soon(700);
}
function buildHome() {
  $('dots').innerHTML = E.ORDER.map(lv => `<button role="radio" data-lv="${lv}" aria-label="${L(lv).name}, ${spoken(lv)}"><i></i></button>`).join('');
}
// The page shows its colours, words and buttons first. Right after it come the board, the Menu's table and js/garden.js with the garden
let made = false, drawn = false;
function makeBoard() { if (!made) { made = true; buildGrid(); buildStatic(); } }
const frames = f => requestAnimationFrame(() => requestAnimationFrame(f));
function afterFirst() {
  if (afterFirst.done) return;
  afterFirst.done = true;
  const js = document.createElement('script'); js.src = 'js/garden.js';
  js.onload = () => { if (fast || !home) gardenReady(); else frames(gardenReady); };
  document.head.append(js);
  setTimeout(() => { if (!made) { makeBoard(); if (home) show(); } });
}
function gardenReady() {
  if (drawn || typeof Garden === 'undefined') return;
  drawn = true; placeScene(); soon(600);
}
// The gardens that are on screen move; the others have no movement at all. Still while nobody can see it or the game waits (rest)
const moving = new Map();
function stir() {
  const on = fast || RM.matches || !drawn || pieces.length ? [] : $('scene').hidden ? [] : [$('behind')];
  for (const [el, m] of moving) if (!on.includes(el) || m.first !== el.firstChild) { [...m.list, ...m.more].forEach(a => a.cancel()); moving.delete(el); }
  const still = document.documentElement.classList.contains('rest'), awake = $('scene').classList.contains('awake');
  for (const el of on) {
    let m = moving.get(el);
    if (!m) moving.set(el, m = { first: el.firstChild, list: Garden.move(el), more: [] });
    if (!home && awake && !m.more.length) m.more = Garden.move(el, true);
    else if (!awake && m.more.length) { m.more.forEach(a => a.cancel()); m.more = []; }
    for (const a of [...m.list, ...m.more]) if (still) a.pause(); else if (a.playState === 'paused') a.play();
  }
}
RM.addEventListener?.('change', () => stir());
// a swipe anywhere but on the buttons changes the level as soon as it is clear; a tap on the puzzle opens it
let drag = null;
function dragStart(e) {
  if (!home || menuOpen() || e.button || way || !$('homeAsk').hidden || e.target.closest('button')) return;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, far: false };
}
function dragMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 10) drag.far = true;
  if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) { drag = null; choose(E.ORDER.indexOf(pick) - Math.sign(dx)); }
}
function dragEnd(e) {
  const d = drag; drag = null;
  if (!d || d.far || e.pointerId !== d.id || e.type === 'pointercancel') return;
  const b = $('board').getBoundingClientRect(), { clientX: x, clientY: y } = e;
  if (x >= b.left && y >= b.top && x <= b.right && y <= b.bottom) open();
}
// Play, Carry on or a tap on the puzzle starts the game: at once, or the moment the puzzle is made
let waiting = false, way = null;
function open() {
  if (way || waiting) return;
  waiting = true; homeNote = '';
  if (!made) makeBoard();
  if (PZ) goIn(); else show();
  if (waiting) { homeNote = 'Making your puzzle\u2026'; renderHome(); syncBack(); }
}
function goIn() { waiting = false; homeNote = ''; S.level = pick; save(); pass(1); }
// The way in (to 1) or back out (to 0): the level to choose fades, the keys come, and nothing else moves. On the way out the same runs
// backwards. The clock and the cells wait until it is over
const WAY = 420;
function pass(to) {
  fading?.skipTransition();
  const app = $('app'), T = RM.matches ? 200 : WAY, list = [], off = [{ opacity: 1 }, { opacity: 0 }], on = [{ opacity: 0 }, { opacity: 1 }];
  $('home').hidden = false; app.classList.add('shut', 'way'); $('homeIn').inert = true; reach(false);
  way = { to, list }; syncBack();
  if (fast || document.hidden) return landed();
  const add = (el, frames) => { const a = el.animate(frames, { duration: T, fill: 'both' }); if (!to) { a.playbackRate = -1; a.play(); } list.push(a); };
  add($('homeIn'), off);
  for (const x of ['keys', 'backBtn']) add($(x), on);
  if (!S.opts.garden) add($('scene'), off);
  list[0].onfinish = landed;
}
function landed() {
  const { to, list } = way, app = $('app');
  way = null; home = !to;
  $('home').hidden = !home; app.classList.toggle('shut', home); app.classList.remove('way'); reach(!home); $('homeIn').inert = false; holdSwipes();
  if (home) { show(); $('play').focus({ preventScroll: true }); soon(500); } else { if (busy) busy = false; swapped = true; render(); placeScene(); syncClock(); }
  list.forEach(a => a.cancel());
  statusBar(menuOpen() ? menuTop() : topColour()); syncBack();
}
// on the main screen the board and the keys are out of reach
function reach(on) { $('stage').inert = $('keys').inert = $('backBtn').inert = !on; }
function turnBack() { way.to = way.to ? 0 : 1; way.list.forEach(a => a.reverse()); }
function goHome() {
  if (way) return;
  syncClock();
  if (runFrom != null) { G().elapsed += performance.now() - runFrom; runFrom = null; }
  busy = false; delete asked[S.level];                       // a puzzle still being made for the game is made again for the main screen
  home = true; paused = false; celebrating = false; $('shine').classList.remove('on'); $('pauseCover').hidden = true;
  pick = S.level; save(); rest();
  if (PZ && G() && !G().done) { swapped = true; render(); }
  renderHome(); placeScene(); pass(0);
}
function ask(on) {
  const g = started(pick), name = L(pick).name;
  $('homeAsk').hidden = !on; $('homeIn').inert = $('app').inert = on;
  if (on) { $('askTitle').textContent = `New ${name} puzzle?`; $('askText').textContent = `Your puzzle, ${E.fmtTime(g.elapsed)} so far, will be gone.`; $('askNo').focus(); }
  else $('homeNew').focus();
  syncBack();
}

// ---------- the garden: all of the main screen, and behind the board while you play ----------
let sceneKey = '', room = null;           // room: where bar, board and keys stand, and for which screen
const level = () => (home ? pick : S.level);
function placeScene() {
  const on = home || !!way || S.opts.garden;
  $('scene').hidden = !on;
  document.documentElement.dataset.level = level();
  if (on) measure();
  if (on && drawn) drawScene(level());
  statusBar(menuOpen() ? menuTop() : topColour());
  stir();
}
function measure() {
  const r = q => document.querySelector(q).getBoundingClientRect(), b = r('#board'), bar = r('#bar'), keys = r('#keys'), w = innerWidth, h = innerHeight, side = keys.right < b.left + 1;
  room = { w, h, g: { barBottom: Math.round(bar.bottom), boardTop: Math.round(b.top), boardBottom: Math.round(b.bottom), keysTop: Math.round(keys.top), left: Math.round(Math.min(b.left, bar.left)), right: Math.round(b.right), side } };
  if (!home && !way) return;
  // the words of the main screen: in the middle between the board and the bottom edge, or in the keys' column beside it
  const iy = side ? bar.bottom : b.bottom, end = side ? keys.bottom : h - parseFloat(getComputedStyle(document.body, '::after').height);   // down to the phone's own bar
  for (const [k, v] of Object.entries({ ix: side ? keys.left : b.left, iw: side ? keys.width : b.width, iy: iy + 4, ih: end - iy - 8 })) $('home').style.setProperty('--' + k, v.toFixed(1) + 'px');
  const wide = $('homeIn').offsetWidth + 1e4 * $('homeIn').offsetHeight;
  if (wide !== homeWide) { homeWide = wide; fitHome(true); }
}
function drawScene(level) {
  const { w, h, g } = room, key = [S.theme, level, w, h, ...Object.values(g)].join();
  if (key !== sceneKey) {
    sceneKey = key; const el = $('behind'), html = Garden.view(S.theme, level, Garden.behind(w, h, g, S.theme));
    if (primed || fast) { pieces = []; el.innerHTML = html; $('scene').classList.add('in'); }
    else { pieces = inPieces(html); el.replaceChildren(); }
  }
  if (pieces.length) pour();
}
// The first time a browser draws the garden it stops for a moment: so it goes in piece by piece, and then comes up
let ahead = 0, primed = false, pieces = [], pouring = false;
function inPieces(html) {
  const t = document.createElement('template'), out = []; t.innerHTML = html;
  for (const x of [...t.content.children]) { const last = out.at(-1), big = x.matches('.still'); if (!last || big || last.big || last.length > 5) { const p = [x]; p.big = big; out.push(p); } else last.push(x); }
  return out;
}
function piece() { $('behind').append(...pieces.shift()); if (!pieces.length) { primed = true; $('scene').classList.add('in'); stir(); } }
function pour() {
  if (fast) { while (pieces.length) piece(); return; }
  if (pouring) return;
  pouring = true;
  const next = () => { const t = performance.now(); while (pieces.length && performance.now() - t < 3) piece(); if (pieces.length) frames(next); else pouring = false; };   // as many at a time as the phone manages
  frames(next);
}
// while the main screen waits, the other levels get their puzzles, one after another
const idle = window.requestIdleCallback || (f => setTimeout(f, 50));
function soon(ms) { clearTimeout(ahead); ahead = setTimeout(() => idle(getReady), ms); }
function getReady() {
  if (!home || fast || way || document.hidden) return;
  const lv = E.ORDER.find(x => !asked[x] && (!S.games[x] || S.games[x].done));
  if (Object.keys(asked).length) return soon(200);
  if (lv) { prepare(lv); soon(200); }
}
// nothing moves while nobody can see it, or while the game waits
function rest() { document.documentElement.classList.toggle('rest', menuOpen() || document.hidden || paused); stir(); }
// the colour at the very top of what is on screen
function topColour() {
  if (!(home || way || S.opts.garden) || !drawn) return cssVar('--glow');
  const wide = matchMedia('(orientation:landscape)').matches, v = cssVar('--veil'), a = wide ? .45 : .8, all = parseFloat(cssVar('--dim-by')) / 100;
  return Garden.mixed(Garden.mixed(Garden.top(S.theme, level()), v, all), v, a);
}

// ---------- menu ----------
let openTab = 'play';
// labelled numbers side by side: the value big, its label under it
const tiles = list => '<dl class="tiles">' + list.map(([label, v]) => `<div><dt>${label}</dt><dd${/^[A-Z]/.test(v) ? ' class="word"' : ''}>${v}</dd></div>`).join('') + '</dl>';
const PREVIEW = ['5.467891.', '67.195.48', '1.83.2567'];   // the sample board in Look: the 5 in the middle row is picked
function renderMenu() {
  // only the page that is open is filled in; showTab does the next one
  const on = openTab, g = busy ? null : G();
  if (on === 'play') {
    $('playing').hidden = home;
    const filled = g ? g.vals.filter(v => v > 0).length : 0;   // every digit on the board, the ones to start with too
    setText($('nowTitle'), g && g.done ? 'Last puzzle' : 'Now playing');
    $('nowPlaying').innerHTML = g
      ? `<dl class="nowtop"><div><dt>Level</dt><dd>${L(g.level).name}</dd></div><div><dt>Puzzle number</dt><dd>${E.serial(g.level, g.seed)}</dd></div></dl>`
        + (g.done ? '<div class="nobar"></div>' : `<div class="prog" aria-hidden="true"><i style="width:${filled / 81 * 100}%"></i></div>`)
        + tiles([[g.done ? 'Solved in' : 'Time', E.fmtTime(g.done ? g.elapsed : elapsed())], ['Cells filled', filled + '/81'], ['Hints', g.hints], ['Mistakes', S.opts.check ? g.mistakes : 'Not checked']])
      : `<p>${busy ? 'Making your puzzle\u2026' : 'No puzzle in play'}</p>`;
  $('optCheck').setAttribute('aria-checked', String(S.opts.check));
  $('optCheckNote').textContent = S.opts.check
    ? 'Wrong digits turn red, and new ones are counted.'
    : 'Only a digit twice in a row, column or box is marked.';
  $('optAuto').setAttribute('aria-checked', String(S.opts.auto));
    const lv = home ? pick : S.level, rec = S.stats[lv];
    $('recTitle').textContent = `Your ${L(lv).name} record`;
    $('recTiles').innerHTML = tiles([['Played', rec.played], ['Solved', rec.solved], ['Best, <span class="nw">no hints</span>', rec.best == null ? '\u2014' : E.fmtTime(rec.best)]]);
  }
  if (on === 'look') {
  $('optGarden').setAttribute('aria-checked', String(S.opts.garden));
  $('optSame').setAttribute('aria-checked', String(S.opts.same));
  $('optPeers').setAttribute('aria-checked', String(S.opts.peers));
  document.querySelectorAll('.themeopt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === S.theme)));
  $('preview').innerHTML = [0, 1, 2].map(b => '<div>' + PREVIEW.map((row, r) => [0, 1, 2].map(k => {
    const c = b * 3 + k, v = row[c], sel = r === 1 && c === 5;
    const cls = sel ? 'sel' : S.opts.same && v === '5' ? 'same' : S.opts.peers && (r === 1 || c === 5 || b === 1) ? 'peer' : '';
    return `<i class="${cls}">${v === '.' ? '' : v}</i>`;
  }).join('')).join('') + '</div>').join('');
  }
  if (on !== 'stats' && on !== 'more') return;
  let tp = 0, ts = 0, th = 0;
  const rows = E.ORDER.map(lv => {
    const x = S.stats[lv]; tp += x.played; ts += x.solved; th += x.hints;
    return `<tr><td>${L(lv).name}</td><td>${x.played}</td><td>${x.solved}</td><td>${x.best == null ? '\u2014' : E.fmtTime(x.best)}</td><td>${x.hints}</td></tr>`;
  });
  $('statsTable').innerHTML = '<tr><th>Level</th><th>Played</th><th>Solved</th><th>Best<br>no hints</th><th>Hints</th></tr>' + rows.join('');
  $('allTiles').innerHTML = tiles([['Played', tp], ['Solved', ts], ['Hints used', th]]);
  $('statNote').textContent = `${tp} ${tp === 1 ? 'puzzle' : 'puzzles'} played, ${ts} solved. Your puzzles stay when you reset.`;
  document.querySelectorAll('.webonly').forEach(x => { x.hidden = !!window.Capacitor; });   // the Android app does not offer itself
}
function buildStatic() {
  $('lvlTable').innerHTML = '<tr><th>Level</th><th>Numbers</th><th>Hardest step</th></tr>'
    + E.ORDER.map(lv => `<tr><td>${L(lv).name}</td><td>${L(lv).givens[0]}\u2013${L(lv).givens[1]}</td><td>${{ easy: 'Only one digit fits', medium: 'Pointing or claiming', hard: 'Pairs or triples', expert: 'X-Wing, Swordfish or XY-Wing' }[lv]}</td></tr>`).join('');
}
const mtabs = [...document.querySelectorAll('.mtab')];
function showTab(id, focus) {
  for (const b of mtabs) { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
  document.querySelectorAll('.mpanel').forEach(p => { p.hidden = p.id !== 'tab-' + id; });
  openTab = id; renderMenu();
  $('menu').querySelector('.sheet').scrollTop = 0;
}
mtabs.forEach((b, i) => {
  b.addEventListener('click', () => showTab(b.dataset.tab));
  b.addEventListener('keydown', e => {
    const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: mtabs.length - 1 }[e.key];
    if (k === undefined) return;
    e.preventDefault(); showTab(mtabs[(k + mtabs.length) % mtabs.length].dataset.tab, true);
  });
});
// puzzles you have started stay, and stay counted, when the statistics are reset
const startedLevels = () => E.ORDER.filter(lv => { const g = S.games[lv]; return g && g.counted && !g.done; });
function confirmStats(on) {
  $('statReset').hidden = on; $('statConfirm').hidden = !on;
  if (on) $('statAsk').textContent = 'Counts go back to zero and best times are cleared' + (startedLevels().length ? '; a puzzle you have started still counts as played' : '') + '. This can\u2019t be undone.';
}
function applyTheme() {
  document.documentElement.dataset.theme = S.theme;
  placeScene();
  statusBar($('menu').open ? menuTop() : topColour());   // a look picked inside the Menu colours the Menu's top
}
// the Menu fills an upright phone, so the status bar takes the Menu's own colour; over a wider screen it sits on the dark layer, black at the top
const MENU_FULL = matchMedia('(max-width:600px) and (orientation:portrait)');
function menuTop() { return MENU_FULL.matches ? cssVar('--rail') : '#000000'; }
MENU_FULL.addEventListener('change', () => { if ($('menu').open) statusBar(menuTop()); });
// the phone's status bar (clock, battery) takes the colour at the top of what is on screen
function statusBar(c) { document.querySelector('meta[name=theme-color]').content = c; }

// ---------- wiring ----------
buildHome(); reach(false);
applyTheme();
$('grid').addEventListener('pointerdown', e => { const c = e.target.closest('.cell'); if (c) { e.preventDefault(); select(+c.dataset.i); } });
$('grid').addEventListener('click', e => { const c = e.target.closest('.cell'); if (c && G() && G().sel !== +c.dataset.i) select(+c.dataset.i); });
$('pad').addEventListener('click', e => { const b = e.target.closest('.dig'); if (b) digit(+b.dataset.d); });
$('undo').onclick = undo;
$('erase').onclick = erase;
$('grid').addEventListener('focusin', e => { const c = e.target.closest('.cell'); if (c && c.matches(':focus-visible') && G() && G().sel !== +c.dataset.i) select(+c.dataset.i); });
function switchNotes() { S.notes = !S.notes; note = S.notes ? 'Notes on' : ''; saveSoon(); render(); }
$('notes').onclick = switchNotes;
$('hint').onclick = hint;
$('pauseBtn').onclick = togglePause;
$('resume').onclick = togglePause;
$('doneNext').onclick = () => newGame(S.level);
$('doneHome').onclick = goHome;
$('play').onclick = () => open();
$('backBtn').onclick = goHome;
$('homeNew').onclick = () => ask(true);
$('askNo').onclick = () => ask(false);
$('askYes').onclick = () => { ask(false); homeNote = ''; delete S.games[pick]; PZ = SOL = null; open(); };
$('homeAsk').addEventListener('click', e => { if (e.target === $('homeAsk')) ask(false); });
$('prev').onclick = () => choose(E.ORDER.indexOf(pick) - 1);
$('next').onclick = () => choose(E.ORDER.indexOf(pick) + 1);
$('dots').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(E.ORDER.indexOf(b.dataset.lv)); });
// a swipe there is never scrolling: else the browser lets it roll out, and loses a tap that comes right after it
const noRoll = e => { if (home && e.cancelable && !menuOpen()) e.preventDefault(); };
const holdSwipes = () => document[home ? 'addEventListener' : 'removeEventListener']('touchmove', noRoll, { passive: false });   // only there: in the game it would slow scrolling in the Menu
holdSwipes();
document.addEventListener('pointerdown', dragStart);
for (const [t, f] of [['pointermove', dragMove], ['pointerup', dragEnd], ['pointercancel', dragEnd]]) document.addEventListener(t, f);
function openMenu() { if (way || waiting) return; if (!made) { makeBoard(); show(); } confirmStats(false); openTab = 'play'; showTab('play'); $('menu').showModal(); statusBar(menuTop()); syncClock(); rest(); syncBack(); }
$('menuBtn').onclick = openMenu;
$('toHome').onclick = () => { shutMenu(); goHome(); };
// after the Menu: the status bar back to the top of the page, the clock on. Run at once by the Menu's own buttons, and by the close event for Escape
// (which fires later, and not at all in a page the browser is not drawing); running twice is harmless
function menuClosed() { if (home) { renderHome(); statusBar(topColour()); rest(); } else { render(); placeScene(); } syncClock(); syncBack(); }
// back and Escape go one step back: a question first, then the Menu, then from the puzzle to the main screen, and only then out of the game.
// The Android app sends its back button the same way (app/native.js: a cancel event to the Menu, else gameBack)
function dropQuestion() {
  const open = id => $(id).getClientRects().length > 0;     // one left open in another tab doesn't count
  if (open('statConfirm')) { confirmStats(false); $('statReset').focus(); return true; }
  return false;
}
$('menu').addEventListener('cancel', e => { if (dropQuestion()) e.preventDefault(); });
// one step back outside the Menu; false: nothing left to close
window.gameBack = () => { if (way) { if (way.to) turnBack(); } else if (waiting) { waiting = false; homeNote = ''; renderHome(); syncBack(); } else if (!$('homeAsk').hidden) ask(false); else if (!home) goHome(); else return false; return true; };
// in a browser: one history entry while there is anything to go back from
const somethingOpen = () => menuOpen() || (way ? way.to : !home) || waiting || !$('homeAsk').hidden, hasEntry = () => !!(history.state && history.state.over);
let dropping = false;                                       // the entry is being taken away by the game itself
function syncBack() {
  if (window.Capacitor || dropping) return;
  if (somethingOpen() && !hasEntry()) history.pushState({ over: 1 }, '');
  else if (!somethingOpen() && hasEntry()) { dropping = true; history.back(); }
}
addEventListener('popstate', () => {
  if (dropping) dropping = false;
  else if (menuOpen()) { if (!dropQuestion()) shutMenu(); }
  else window.gameBack();
  syncBack();                                               // still something open: the next back needs an entry too
});
function shutMenu() { $('menu').close(); menuClosed(); }
$('menuClose').onclick = shutMenu;
$('menu').addEventListener('close', menuClosed);
$('menu').addEventListener('click', e => { if (e.target === $('menu')) shutMenu(); });
const toggle = k => () => { S.opts[k] = !S.opts[k]; save(); renderMenu(); if (!home) { render(); placeScene(); } };
$('optCheck').onclick = toggle('check');
$('optAuto').onclick = toggle('auto');
$('optSame').onclick = toggle('same');
$('optPeers').onclick = toggle('peers');
$('optGarden').onclick = toggle('garden');
document.querySelectorAll('.themeopt').forEach(b => b.addEventListener('click', () => { S.theme = b.dataset.look; save(); applyTheme(); renderMenu(); }));
$('statReset').onclick = () => { confirmStats(true); $('statYes').focus(); };
$('statNo').onclick = () => { confirmStats(false); $('statReset').focus(); };
$('statYes').onclick = () => {
  for (const lv of E.ORDER) S.stats[lv] = blank();
  const kept = startedLevels();
  for (const lv of kept) S.stats[lv].played = 1;
  save(); confirmStats(false); renderMenu(); $('statReset').focus();
  $('statNote').textContent = 'Statistics reset.' + (kept.length ? ` ${plural(kept.length, 'started puzzle')} still ${kept.length === 1 ? 'counts' : 'count'} as played.` : '');
};
document.addEventListener('pointerup', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.pointerType !== '') setTimeout(() => b.blur(), 0); });
addEventListener('keydown', e => {
  if (menuOpen()) return;
  const k = e.key, g = G();
  if (way || waiting) { if (k === 'Escape') { e.preventDefault(); window.gameBack(); } return; }
  if (home) {
    if (!$('homeAsk').hidden) { if (k === 'Escape') { e.preventDefault(); ask(false); } return; }
    const d = { ArrowLeft: -1, ArrowRight: 1 }[k];
    if (d && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); const f = $('dots').contains(document.activeElement); choose(E.ORDER.indexOf(pick) + d); if (f) $('dots').querySelector('[aria-checked=true]').focus(); }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat && /^([1-9nhp]|escape)$/i.test(k)) return e.preventDefault();   // a key held down is one press: no row of hints, no digit in and out
  if (/^[1-9]$/.test(k)) { e.preventDefault(); return digit(+k); }
  const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[k];
  if (mv !== undefined) {
    e.preventDefault();
    if (!g || g.done || paused || busy) return;
    if (g.sel < 0) return select(40);
    const r = E.ROW(g.sel), c = E.COL(g.sel);
    return select(mv === -9 ? ((r + 8) % 9) * 9 + c : mv === 9 ? ((r + 1) % 9) * 9 + c : mv === -1 ? r * 9 + (c + 8) % 9 : r * 9 + (c + 1) % 9);
  }
  const lk = k.toLowerCase();
  if (k === 'Backspace' || k === 'Delete' || k === '0') { e.preventDefault(); return erase(); }
  if (lk === 'n') { e.preventDefault(); if (g && !g.done && !paused && !busy) switchNotes(); return; }
  if (lk === 'z' || lk === 'u') { e.preventDefault(); return undo(); }
  if (lk === 'h') { e.preventDefault(); return hint(); }
  if (lk === 'p') { e.preventDefault(); return togglePause(); }
  if (k === 'Escape') { e.preventDefault(); if (g && g.sel >= 0) { g.sel = -1; saveSoon(); render(); document.activeElement?.blur?.(); } else window.gameBack(); }
});
// a font is fetched when the first text in it shows, which for the board is after Play
document.fonts?.addEventListener?.('loadingdone', () => { fitMsg(true); fitAll(true); placeScene(); });
{ const ro = new ResizeObserver(() => { fitMsg(true); fitAll(true); placeScene(); }); for (const x of ['app', 'tools', 'board', 'bar']) ro.observe($(x)); }   // the keys' column can change alone: a bar at one side
matchMedia('(orientation:landscape)').addEventListener('change', () => { if (!menuOpen()) statusBar(topColour()); });

show();
frames(() => setTimeout(afterFirst)); setTimeout(afterFirst, 1500);   // a page opened out of sight gets no frames
document.fonts?.ready.then(() => { fitMsg(true); fitAll(true); });

syncBack();                                                 // a reload with the Menu open leaves an entry behind
if (TEST) window.__jl = {
  get S() { return S; }, get busy() { return !!(busy || way || waiting || (home && asked[pick])); }, get home() { return home; }, get ready() { return drawn && made; }, get pick() { return pick; }, E, save, choose, goHome,
  // fast: no motion and no waiting, so a test never waits on the clock
  set fast(v) { fast = v; document.documentElement.classList.toggle('fast', !!v); stir(); },
  sol() { return SOL.slice(); },
  seed(n) { nextSeed = n; if (home && !started(pick)) { delete S.games[pick]; delete asked[pick]; show(); } },   // the next new puzzle uses this seed: here the one in view, unless it was begun
  way: () => way && way.list,
  elapsed, get paused() { return paused; },
};
try { if ('serviceWorker' in navigator && !TEST && !window.Capacitor &&   // the Android app has every file inside already
    (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
})();

showVersion(document.getElementById('ver'));
// iPhone Safari ignores user-scalable=no, so stop its pinch gestures here
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
