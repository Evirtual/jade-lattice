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
// without the garden the browser and status bar take the colour at the top of the page, so they meet it without a seam
const THEME_BG = { jade: '#1c4b39', ink: '#33265a', paper: '#fffaf0' };
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const spoken = lv => L(lv).givens.join(' to ') + ' numbers to start';
const rc = i => `row ${E.ROW(i) + 1}, column ${E.COL(i) + 1}`;

// ---------- state + storage ----------
const blank = () => ({ played: 0, solved: 0, best: null, hints: 0 });
let S = { v: 1, level: 'easy', theme: 'jade', notes: false, opts: { check: false, auto: true, same: true, peers: true, garden: true }, stats: {}, games: {} };   // games: one puzzle for each level
const G = () => S.games[S.level] || null;
let SOL = null;                                          // the solution of the puzzle in play (worked out, not saved)
let home = true, pick = 'easy', homeNote = '';              // the main screen, the level in its window, and what it has to say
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
const fitAll = force => { for (const b of document.querySelectorAll('#bar small,#bar b,.tool>span,#homeLine')) fitVal(b, force); if (force) fitName(); };
// the game's name stays clear of the header's buttons, 8px or more each side
function fitName() {
  for (const n of document.querySelectorAll('.brand')) {
    const bar = n.parentElement;
    if (!bar.clientWidth) continue;
    n.style.fontSize = '';
    let px = parseFloat(getComputedStyle(n).fontSize);
    while (n.offsetWidth > bar.clientWidth - 2 * bar.querySelector('.icon').offsetWidth - 16 && px > 10) drawAt(n, px -= 0.5);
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
  setText($('vLevel'), L(g ? g.level : S.level).name);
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
  $('pauseBtn').disabled = !g || g.done || busy;
  renderPause();
  $('pauseCover').hidden = !paused || !g || g.done;
  const over = !!(g && g.done), card = over && !celebrating;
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
function makeAway(level, seed, id) {
  return new Promise((ok, no) => {
    try { maker ||= new Worker('js/engine.js'); } catch { return no(); }
    maker.onmessage = e => { if (e.data.id === id) e.data.p ? ok(e.data.p) : no(); };
    maker.onerror = () => { maker = null; no(); };
    maker.postMessage({ id, level, seed });
  });
}
function newGame(level, why = '') {
  if (runFrom != null) { G().elapsed += performance.now() - runFrom; runFrom = null; }
  busy = true; paused = false; celebrating = false;
  S.level = level;
  render(); placeScene();
  const id = ++making, first = nextSeed ?? randSeed();
  nextSeed = null;
  const make = (p = null) => {
    if (id !== making) return;                           // another puzzle was asked for meanwhile
    let seed = first;
    for (let k = 0; !p && k < 5; k++) { try { p = E.generate(level, seed); } catch { seed = randSeed(); } }
    PZ = p.puzzle; SOL = p.solution;
    S.games[level] = { level, seed: p.seed, puzzle: E.encode(p.puzzle), vals: p.puzzle.slice(), notes: Array(81).fill(0), hinted: [], undo: [],
      elapsed: 0, hints: 0, mistakes: 0, counted: false, done: false, sel: -1, newBest: false };
    busy = false;
    note = why; if (why) noteTone = 'bad';
    lastCell = 40;
    save(); render(); deal(); if (menuOpen()) renderMenu(); if (home) renderHome();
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

// ---------- the main screen ----------
const started = lv => { const g = S.games[lv]; return g && !g.done && (g.counted || g.elapsed >= 1000) ? g : null; };
const slots = {};
// the garden of one level in the window, drawn when it is first needed and again for another size or look
function slot(lv) {
  const el = slots[lv], d = Math.round($('views').clientWidth), key = d + S.theme;
  if (!drawn || !d || el._key === key) return;
  el._key = key; el.innerHTML = Garden.view(S.theme, lv, Garden.round(d, S.theme));
}
let lastPick = null, slideT = 0;
function renderHome() {
  const i = E.ORDER.indexOf(pick), g = started(pick), best = S.stats[pick].best, name = L(pick).name;
  setText($('homeSay'), homeNote || (matchMedia('(hover:hover)').matches ? '' : 'Swipe to choose'));
  $('homeSay').classList.toggle('told', !!homeNote);
  setText($('homeLv'), name);
  setText($('homeLine'), spoken(pick) + (best == null ? '' : ', best ' + E.fmtTime(best)));
  fitVal($('homeLine'));
  setText($('play').querySelector('span'), g ? 'Carry on, ' + E.fmtTime(g.elapsed) : 'Play');
  setText($('homeNew'), `New ${name} puzzle`);
  $('homeNew').classList.toggle('none', !g);
  $('prev').disabled = i === 0; $('next').disabled = i === 3;
  document.querySelectorAll('#dots button').forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
  if (home && drawn) { slot(pick); if (ringOf !== S.theme) { ringOf = S.theme; $('ring').innerHTML = Garden.frame(S.theme); } }
  if (lastPick !== pick) {
    lastPick = pick; $('track').style.setProperty('--at', i * 100 + '%'); $('track').style.transform = `translateX(${-100 * i}%)`;
    clearTimeout(slideT); slideT = setTimeout(settle, fast || RM.matches ? 0 : 440);
  }
}
let ringOf = null;
// only the garden in the window is drawn and moves; the others wait unseen
function settle() { for (const lv of E.ORDER) slots[lv].hidden = lv !== pick; if (home) { stir(); soon(150); } }
function choose(i) {
  const lv = E.ORDER[Math.max(0, Math.min(3, i))];
  if (lv === pick) return;
  const el = slots[lv]; el.hidden = false; slot(lv);
  pick = lv; homeNote = ''; renderHome(); stir();
}
function buildHome() {
  $('track').innerHTML = E.ORDER.map((lv, i) => `<div class="garden" data-lv="${lv}" style="left:${i * 100}%" hidden></div>`).join('');
  document.querySelectorAll('#track .garden').forEach(x => { slots[x.dataset.lv] = x; });
  $('dots').innerHTML = E.ORDER.map(lv => `<button role="radio" data-lv="${lv}" aria-label="${L(lv).name}, ${spoken(lv)}"><i></i></button>`).join('');
}
// The page shows its wall, words and buttons first. What that picture does not need comes right after it: the board (hidden), the Menu's
// table and js/garden.js with the garden for the window. Whoever is quicker gets the board or the Menu made on the spot
let made = false, drawn = false;
function makeBoard() { if (!made) { made = true; buildGrid(); buildStatic(); } }
const frames = f => requestAnimationFrame(() => requestAnimationFrame(f));
function afterFirst() {
  if (afterFirst.done) return;
  afterFirst.done = true;
  const js = document.createElement('script'); js.src = 'js/garden.js';
  js.onload = () => { if (!home) placeScene(); else if (fast) gardenReady(); else frames(gardenReady); };
  document.head.append(js);
  setTimeout(makeBoard); $('home').classList.add('set');
}
function gardenReady() {
  if (drawn || typeof Garden === 'undefined') return;
  drawn = true;
  if (home) renderHome();
  $('win').classList.add('in'); stir();
  if (home) soon(150);
}
// The gardens that are on screen move; the others have no movement at all. Still while nobody can see it or the game waits (rest)
const moving = new Map();
function stir() {
  const on = fast || RM.matches || !drawn ? [] : home ? E.ORDER.map(lv => slots[lv]).filter(x => !x.hidden && x.firstChild) : $('scene').hidden || pieces.length ? [] : [$('behind')];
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
// a swipe anywhere above the buttons moves the view along with the finger
let drag = null;
function dragStart(e) {
  if (e.button || !$('homeAsk').hidden || e.target.closest('button')) return;
  drag = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, on: false };
}
function dragMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
    drag.on = true; clearTimeout(slideT); $('track').classList.add('drag'); try { $('homeIn').setPointerCapture(e.pointerId); } catch {}
  }
  const w = $('views').clientWidth, i = E.ORDER.indexOf(pick), end = (i === 0 && dx > 0) || (i === 3 && dx < 0);
  const next = E.ORDER[i - Math.sign(dx)];              // only the view that comes in is needed
  if (next && slots[next].hidden) { slots[next].hidden = false; slot(next); stir(); }
  drag.dx = dx; $('track').style.transform = `translateX(${-i * w + Math.max(-w, Math.min(w, end ? dx * .25 : dx))}px)`;
}
function dragEnd(e) {
  const d = drag; drag = null;
  if (!d || !d.on || e.pointerId !== d.id) return;
  const w = $('views').clientWidth, i = E.ORDER.indexOf(pick), quick = performance.now() - d.t < 350;
  void $('track').offsetWidth; $('track').classList.remove('drag');
  const to = e.type === 'pointercancel' ? i : Math.abs(d.dx) > (quick ? 24 : w * .3) ? Math.max(0, Math.min(3, i - Math.sign(d.dx))) : i;
  lastPick = null; if (to === i) renderHome(); else choose(to);
}
// Play and Carry on: the saved puzzle of the level in the window, or a new one
function play() {
  const lv = pick, g = S.games[lv];
  homeNote = '';
  if (g && !g.done) {
    const p = E.decode(g.puzzle);
    if (E.count(p, 2) === 1) {
      leaveHome(); making++; busy = false; swapped = true;    // one still being made for another level is no longer wanted
      S.level = lv; PZ = p; SOL = E.solve(p); paused = false; celebrating = false;
      save(); render(); deal(); placeScene(); syncClock(); return;
    }
    delete S.games[lv]; leaveHome(); return newGame(lv, 'The saved puzzle could not be read');
  }
  leaveHome(); newGame(lv);
}
function leaveHome() { noFaint(); makeBoard(); steps = steps.filter(f => f.side); coverUp(false); home = false; $('home').hidden = true; $('app').hidden = false; syncBack(); }
function goHome() {
  syncClock();
  if (runFrom != null) { G().elapsed += performance.now() - runFrom; runFrom = null; }
  home = true; paused = false; celebrating = false; $('shine').classList.remove('on');
  $('pauseCover').hidden = true; $('app').hidden = true; $('scene').hidden = true; $('home').hidden = false;
  pick = S.level; lastPick = null; save();
  $('track').classList.add('drag'); renderHome(); settle(); void $('track').offsetWidth; $('track').classList.remove('drag');
  statusBar(topColour()); rest(); syncBack(); fitName(); $('play').focus({ preventScroll: true });
}
function ask(on) {
  const g = started(pick), name = L(pick).name;
  $('homeAsk').hidden = !on; $('homeIn').inert = on;
  if (on) { $('askTitle').textContent = `New ${name} puzzle?`; $('askText').textContent = `Your puzzle, ${E.fmtTime(g.elapsed)} so far, will be gone.`; $('askNo').focus(); }
  else $('homeNew').focus();
  syncBack();
}

// ---------- the garden behind the board ----------
let sceneKey = '', room = null;                          // room: where bar, board and keys stand, and for which screen
function placeScene() {
  const on = !home && S.opts.garden;
  $('scene').hidden = !on;
  statusBar(menuOpen() ? menuTop() : topColour());
  if (on) { gardenReady(); if (drawn) { measure(); drawScene(S.level); } }
  stir();
}
function measure() {
  const r = q => document.querySelector(q).getBoundingClientRect(), b = r('#board'), w = innerWidth, h = innerHeight, side = r('#keys').right < b.left + 1;
  room = { w, h, g: { barBottom: Math.round(r('#bar').bottom), boardTop: Math.round(b.top), boardBottom: Math.round(b.bottom), keysTop: Math.round(r('#keys').top), left: Math.round(Math.min(b.left, r('#bar').left)), right: Math.round(b.right), side } };
}
function drawScene(level) {
  const { w, h, g } = room, key = [S.theme, level, w, h, ...Object.values(g)].join();
  if (key !== sceneKey) {
    sceneKey = key; const el = $('behind'), html = Garden.view(S.theme, level, Garden.behind(w, h, g, S.theme));
    if (primed || fast) { pieces = []; el.innerHTML = html; }
    else { pieces = inPieces(html); el.replaceChildren(); }
  }
  if (pieces.length && !home) pour();
}
// The first time a browser draws the board and its garden it stops for a moment. So while the main screen waits they are drawn once
// underneath it, unseen, one small step at a time (steps), with nothing done while a finger is on the screen or was just now; the board's
// fonts are fetched then too. Whoever is quicker with Play gets the board at once and the garden's pieces right after
let ahead = 0, primed = false, pieces = [], pouring = false;
function inPieces(html) {
  const t = document.createElement('template'), out = []; t.innerHTML = html;
  for (const x of [...t.content.children]) { const last = out.at(-1), big = x.matches('.still'); if (!last || big || last.big || last.length > 5) { const p = [x]; p.big = big; out.push(p); } else last.push(x); }
  return out;
}
function piece() { $('behind').append(...pieces.shift()); if (!pieces.length) { primed = true; stir(); } }
function pour() {
  if (fast) { while (pieces.length) piece(); return; }
  if (pouring) return;
  pouring = true;
  const next = () => { if (pieces.length) { piece(); frames(next); } else pouring = false; };
  frames(next);
}
let held = false, touched = -1e9;
for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'keydown']) addEventListener(t, () => { held = t === 'pointerdown'; touched = performance.now(); if (home) noFaint(); }, { capture: true, passive: true });
// the board under the main screen: in its place, but out of sight and out of reach
function coverUp(on) {
  const app = $('app');
  $('home').classList.toggle('over', on); app.classList.toggle('prep', on); app.inert = on;
  if (on) app.hidden = false;
  else { $('shine').classList.remove('on'); if (home) $('scene').classList.remove('awake'); for (const x of app.querySelectorAll('.seen')) x.classList.remove('seen'); }
}
function noFaint() { for (const x of document.querySelectorAll('#track .faint')) { x.classList.remove('faint'); x.hidden = x.dataset.lv !== pick; } }
const see = (...x) => () => x.forEach(e => e.classList.add('seen'));
let steps = [
  makeBoard, () => coverUp(true),
  () => see(...document.querySelectorAll('#app .top,#bar'))(), () => see($('board'))(),
  ...[0, 3, 6].map(k => () => see(...[...document.querySelectorAll('#grid .box')].slice(k, k + 3))()),
  () => see($('tools'))(), () => see($('pad'))(), () => see($('keys'))(),
  () => { if (S.opts.garden) { measure(); $('scene').hidden = false; drawScene(pick); } },   // and then its pieces
  () => $('shine').classList.add('on'), () => {},                                           // the light of a win, and the brighter garden
  () => { $('shine').classList.remove('on'); if (S.opts.garden) $('scene').classList.add('awake'); },
  () => { coverUp(false); $('app').hidden = $('scene').hidden = true; },
  // the other views, each drawn once in the window but too faint to see (a view beside it isn't drawn at all): the first swipe finds them ready
  ...E.ORDER.flatMap(lv => [() => slot(lv), () => { if (lv !== pick) { slots[lv].classList.add('faint'); slots[lv].hidden = false; } }, () => {}, noFaint].map(f => Object.assign(f, { side: true }))),
];
const idle = window.requestIdleCallback || (f => setTimeout(f, 50));
function soon(ms) { clearTimeout(ahead); ahead = setTimeout(() => idle(getReady), ms); }
function getReady() {
  if (!home || fast || !drawn) return;
  if (held || performance.now() - touched < 600 || drag || menuOpen() || document.hidden || !$('homeAsk').hidden) return soon(300);
  const waiting = $('home').classList.contains('over');
  if (steps.length || (waiting && pieces.length)) {
    if (waiting && pieces.length) piece(); else steps.shift()();
    return frames(() => soon(0));
  }
  // later only what another size or look needs, and the garden of the level in the window
  const d = Math.round($('views').clientWidth), lv = E.ORDER.find(x => slots[x]._key !== d + S.theme);
  if (d && lv) { slot(lv); return soon(60); }
  if (primed && S.opts.garden && room && room.w === innerWidth && room.h === innerHeight) drawScene(pick);
}
// nothing moves while nobody can see it, or while the game waits
function rest() { document.documentElement.classList.toggle('rest', menuOpen() || document.hidden || paused); stir(); }
// the colour at the very top of what is on screen
function topColour() {
  if (home) return cssVar('--wall0');
  if (!S.opts.garden || !drawn) return THEME_BG[S.theme];
  const wide = matchMedia('(orientation:landscape)').matches, v = cssVar('--veil'), a = wide ? .45 : .8, all = parseFloat(cssVar('--dim-by')) / 100;
  return Garden.mixed(Garden.mixed(Garden.top(S.theme, S.level), v, all), v, a);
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
  if (home) renderHome(); else placeScene();
  statusBar($('menu').open ? menuTop() : topColour());   // a look picked inside the Menu colours the Menu's top
}
// the Menu fills an upright phone, so the status bar takes the Menu's own colour; over a wider screen it sits on the dark layer, black at the top
const MENU_FULL = matchMedia('(max-width:600px) and (orientation:portrait)');
function menuTop() { return MENU_FULL.matches ? cssVar('--rail') : '#000000'; }
MENU_FULL.addEventListener('change', () => { if ($('menu').open) statusBar(menuTop()); });
// the phone's status bar (clock, battery) takes the colour at the top of what is on screen
function statusBar(c) { document.querySelector('meta[name=theme-color]').content = c; }

// ---------- wiring ----------
buildHome();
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
$('play').onclick = play;
$('homeNew').onclick = () => ask(true);
$('askNo').onclick = () => ask(false);
$('askYes').onclick = () => { ask(false); homeNote = ''; leaveHome(); newGame(pick); };
$('homeAsk').addEventListener('click', e => { if (e.target === $('homeAsk')) ask(false); });
$('prev').onclick = () => choose(E.ORDER.indexOf(pick) - 1);
$('next').onclick = () => choose(E.ORDER.indexOf(pick) + 1);
$('dots').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(E.ORDER.indexOf(b.dataset.lv)); });
$('homeIn').addEventListener('pointerdown', dragStart);
for (const [t, f] of [['pointermove', dragMove], ['pointerup', dragEnd], ['pointercancel', dragEnd]]) $('homeIn').addEventListener(t, f);
function openMenu() { makeBoard(); confirmStats(false); openTab = 'play'; showTab('play'); $('menu').showModal(); statusBar(menuTop()); syncClock(); rest(); syncBack(); }
$('menuBtn').onclick = $('homeMenu').onclick = openMenu;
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
window.gameBack = () => { if (!$('homeAsk').hidden) ask(false); else if (!home) goHome(); else return false; return true; };
// in a browser: one history entry while there is anything to go back from
const somethingOpen = () => menuOpen() || !home || !$('homeAsk').hidden, hasEntry = () => !!(history.state && history.state.over);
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
document.fonts?.addEventListener?.('loadingdone', () => { fitMsg(true); fitAll(true); });
{ const ro = new ResizeObserver(() => { fitMsg(true); fitAll(true); if (!home) placeScene(); }); ro.observe($('app')); ro.observe($('tools')); }   // the keys' column can change alone: a bar at one side
new ResizeObserver(() => { fitName(); fitVal($('homeLine'), true); if (home && $('views').clientWidth) slot(pick); }).observe($('home'));
matchMedia('(orientation:landscape)').addEventListener('change', () => { if (!menuOpen()) statusBar(topColour()); });

$('home').hidden = false;
renderHome(); settle();
frames(() => setTimeout(afterFirst)); setTimeout(afterFirst, 1500);   // a page opened out of sight gets no frames
document.fonts?.ready.then(() => { fitMsg(true); fitAll(true); });

syncBack();                                                 // a reload with the Menu open leaves an entry behind
if (TEST) window.__jl = {
  get S() { return S; }, get busy() { return busy; }, get home() { return home; }, get ready() { return drawn && made; }, get pick() { return pick; }, E, save, choose, goHome,
  // fast: no motion and no waiting, so a test never waits on the clock
  set fast(v) { fast = v; document.documentElement.classList.toggle('fast', !!v); stir(); },
  sol() { return SOL.slice(); },
  seed(n) { nextSeed = n; },                       // the next new puzzle uses this seed
  elapsed, get paused() { return paused; },
};
try { if ('serviceWorker' in navigator && !TEST && !window.Capacitor &&   // the Android app has every file inside already
    (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
})();

showVersion(document.getElementById('ver'));
// iPhone Safari ignores user-scalable=no, so stop its pinch gestures here
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
