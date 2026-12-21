(() => {
const E = Engine;
const KEY = 'jadeLattice9';
const TEST = new URLSearchParams(location.search).has('test');
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const L = lv => E.LEVELS[lv];
const randSeed = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] || 1; };
const THEMES = ['jade', 'ink', 'paper'];
// the browser and status bar take the colour at the top of the page, so they meet it without a seam
const THEME_BG = { jade: '#1c4b39', ink: '#33265a', paper: '#fffaf0' };
const rc = i => `row ${E.ROW(i) + 1}, column ${E.COL(i) + 1}`;

// ---------- state + storage ----------
const blank = () => ({ played: 0, solved: 0, best: null, hints: 0 });
let S = { v: 1, level: 'easy', theme: 'jade', notes: false, opts: { check: false, auto: true, same: true, peers: true }, stats: {}, g: null };
let SOL = null;                                          // the solution of the puzzle in play (worked out, not saved)
let busy = false, fast = false, paused = false, note = '', noteTone = '';
let nextSeed = TEST && +new URLSearchParams(location.search).get('seed') || null;   // tests can ask for a puzzle
let runFrom = null;                                      // when the clock last started running
const okN = x => Number.isInteger(x) && x >= 0 && x < 1e12;
function readGame(g) {
  // a saved puzzle is used only if it is whole: a real puzzle with one solution, and entries that fit it
  if (!g || typeof g !== 'object' || !L(g.level)) return null;
  const p = E.decode(g.puzzle);
  if (!p || !E.isGrid(g.vals) || !Array.isArray(g.notes) || g.notes.length !== 81) return null;
  if (!g.notes.every(n => Number.isInteger(n) && n >= 0 && n < 512)) return null;
  if (p.some((v, i) => v && g.vals[i] !== v)) return null;
  if (E.count(p, 2) !== 1) return null;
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
    if (s.g) {
      const g = readGame(s.g);
      if (g) { S.g = g; SOL = E.solve(E.decode(g.puzzle)); S.level = g.level; }
      else note = 'The saved puzzle could not be read, so a new one was started';
    }
  } else if (raw) note = 'The saved game could not be read: a fresh start';
  for (const lv of E.ORDER) if (!S.stats[lv]) S.stats[lv] = blank();
}
function save() {
  const g = S.g;
  if (g && runFrom != null) { const now = performance.now(); g.elapsed += now - runFrom; runFrom = now; }
  if (g) g.elapsed = Math.round(g.elapsed);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
}
load();
const G = () => S.g;
let PZ = S.g ? E.decode(S.g.puzzle) : null;               // the givens of the puzzle in play

// ---------- the clock: runs only while the puzzle is on screen ----------
const menuOpen = () => $('menu').open;
const running = () => !!(S.g && !S.g.done && !paused && !busy && !menuOpen() && document.visibilityState === 'visible');
function syncClock() {
  const on = running();
  if (on && runFrom == null) runFrom = performance.now();
  else if (!on && runFrom != null) { S.g.elapsed += performance.now() - runFrom; runFrom = null; save(); }
}
const elapsed = () => (S.g ? S.g.elapsed + (runFrom != null ? performance.now() - runFrom : 0) : 0);
let lastSave = 0;
setInterval(() => {
  syncClock();
  $('vTime').textContent = E.fmtTime(elapsed());
  if (runFrom != null && performance.now() - lastSave > 5000) { lastSave = performance.now(); save(); }
}, 250);
document.addEventListener('visibilitychange', () => { syncClock(); save(); });
addEventListener('pagehide', () => { syncClock(); if (!TEST) save(); });   // the UI tests put your saved game back as they leave

// ---------- the board ----------
const cells = [];
function buildGrid() {
  const grid = $('grid');
  grid.innerHTML = '';
  for (let b = 0; b < 9; b++) {
    const box = document.createElement('div'); box.className = 'box';
    for (const i of E.UNITS[18 + b]) {
      const c = document.createElement('div'); c.className = 'cell'; c.dataset.i = i;
      cells[i] = c; box.append(c);
    }
    grid.append(box);
  }
  $('pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button class="dig" data-d="${d}"><b>${d}</b><small></small></button>`).join('');
}
const cellKey = [];
function renderGrid() {
  const g = G(), sel = g ? g.sel : -1, v = g ? g.vals : null;
  const selV = sel >= 0 && v ? v[sel] : 0;
  const clash = g ? E.conflicts(v) : new Set();
  const hidden = paused || busy || !g;
  for (let i = 0; i < 81; i++) {
    const c = cells[i];
    if (hidden) { if (cellKey[i] !== 'x') { c.className = 'cell'; c.innerHTML = ''; c.removeAttribute('aria-label'); cellKey[i] = 'x'; } continue; }
    const val = v[i], gv = PZ[i];
    const cls = ['cell'];
    if (gv) cls.push('given');
    if (i === sel) cls.push('sel');
    else if (S.opts.same && selV && val === selV) cls.push('same');
    else if (S.opts.peers && sel >= 0 && (E.ROW(i) === E.ROW(sel) || E.COL(i) === E.COL(sel) || E.BOX(i) === E.BOX(sel))) cls.push('peer');
    if (val && !gv && S.opts.check && val !== SOL[i]) cls.push('wrong');
    if (clash.has(i)) cls.push('clash');
    if (g.hinted.includes(i) && val) cls.push('hinted');
    let html;
    if (val) html = `<span class="v">${val}</span>`;
    else if (g.notes[i]) html = '<span class="nt">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i${S.opts.same && d === selV ? ' class="hl"' : ''}>${g.notes[i] & E.BIT(d) ? d : ''}</i>`).join('') + '</span>';
    else html = '';
    const label = `Row ${E.ROW(i) + 1}, column ${E.COL(i) + 1}: ` + (val ? val + (gv ? ', given' : '') : g.notes[i] ? 'notes ' + E.digitsOf(g.notes[i]).join(' ') : 'empty');
    const key = cls.join(' ') + '|' + html;
    if (cellKey[i] === key) continue;
    cellKey[i] = key;
    const was = c.querySelector('.v')?.textContent;
    c.className = cls.join(' ');
    c.innerHTML = html;
    c.setAttribute('aria-label', label);
    if (val && String(val) !== was && !gv && !fast && !RM.matches && popNext === i) c.classList.add('pop');
  }
  popNext = -1;
}
let popNext = -1;

// ---------- messages ----------
function setMsg(t, tone = '') {
  const m = $('msg'), s = m.firstElementChild;
  const changed = s.textContent !== t;
  m.className = tone; s.textContent = t;
  fitMsg();
  if (changed && t && !fast && !RM.matches) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
}
function fitMsg() {
  const m = $('msg'), s = m.firstElementChild;
  s.style.fontSize = '';
  let px = parseFloat(getComputedStyle(s).fontSize);
  while (s.scrollWidth > m.clientWidth - 2 && px > 9) s.style.fontSize = (px -= 0.5) + 'px';
}
// a value shrinks to fit its box instead of being cut off
function fitVal(b) {
  b.style.fontSize = '';
  let px = parseFloat(getComputedStyle(b).fontSize);
  while (b.scrollWidth > b.clientWidth + 0.5 && px > 9) b.style.fontSize = (px -= 0.5) + 'px';
}
function message() {
  const g = G();
  if (note) return setMsg(note, noteTone);
  if (busy) return setMsg(`Making ${/^[EAIOU]/.test(L(S.level).name) ? 'an' : 'a'} ${L(S.level).name} puzzle\u2026`);
  if (!g) return setMsg('');
  if (g.done) return setMsg(`Solved in ${E.fmtTime(g.elapsed)}: pick the next puzzle`, 'good');
  if (paused) return setMsg('Paused: the clock is stopped');
  if (g.sel < 0) return setMsg(S.notes ? 'Notes on: tap a cell, then digits to pencil in' : 'Tap a cell, then a digit');
  if (PZ[g.sel]) return setMsg(`A given ${g.vals[g.sel]}: it can't be changed`);
  setMsg(S.notes ? `Notes on: digits go in as pencil marks (${rc(g.sel)})` : `Row ${E.ROW(g.sel) + 1} \u00b7 column ${E.COL(g.sel) + 1}`);
}

// ---------- rendering ----------
function render() {
  const g = G(), off = !g || g.done || paused || busy;
  renderGrid();
  $('vLevel').textContent = L(g ? g.level : S.level).name;
  $('vTime').textContent = E.fmtTime(elapsed());
  const mi = $('vMist');
  if (S.opts.check) { $('lMist').textContent = 'Mistakes'; mi.textContent = g ? String(g.mistakes) : '0'; mi.className = g && g.mistakes ? 'bad' : ''; }
  else { $('lMist').textContent = 'Mistakes'; mi.textContent = 'Check off'; mi.className = 'off'; }
  for (const b of document.querySelectorAll('#bar b')) fitVal(b);
  const used = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (g) for (const v of g.vals) used[v]++;
  document.querySelectorAll('.dig').forEach(b => {
    const d = +b.dataset.d, left = Math.max(0, 9 - used[d]);
    b.querySelector('small').textContent = g ? String(left) : '';
    b.classList.toggle('full', !!g && left === 0);
    b.classList.toggle('note', S.notes);
    b.disabled = off;
    b.setAttribute('aria-label', `${d}, ${left} left to place`);
    b.title = `${d} (${left} left to place)`;
  });
  $('notes').setAttribute('aria-pressed', String(S.notes));
  $('notesState').textContent = S.notes ? 'on' : 'off';
  $('hintCount').textContent = g ? String(g.hints) : '0';
  $('hint').setAttribute('aria-label', `Hint, ${g ? g.hints : 0} used in this puzzle`);
  $('undo').disabled = off || !g.undo.length;
  $('erase').disabled = off;
  $('notes').disabled = off;
  $('hint').disabled = off;
  $('pauseBtn').disabled = !g || g.done || busy;
  renderPause();
  $('pauseCover').hidden = !paused || !g || g.done;
  $('doneCover').hidden = !(g && g.done) || celebrating;
  if (g && g.done) renderDone();
  message();
  note = ''; noteTone = '';
}
function renderPause() {
  $('pauseBtn').innerHTML = paused
    ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>';
  $('pauseBtn').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  $('pauseBtn').title = (paused ? 'Resume' : 'Pause') + ' (P)';
}
function renderDone() {
  const g = G();
  $('doneTitle').textContent = 'Solved!';
  const bits = [L(g.level).name, E.fmtTime(g.elapsed), g.hints ? `${g.hints} hint${g.hints > 1 ? 's' : ''}` : 'no hints'];
  if (S.opts.check) bits.push(`${g.mistakes} mistake${g.mistakes === 1 ? '' : 's'} marked`);
  $('doneLine').textContent = bits.join(' \u00b7 ');
  $('doneBest').hidden = !g.newBest;
  $('doneLevels').innerHTML = E.ORDER.map(lv => `<button data-lv="${lv}" class="${lv === g.level ? 'cur' : ''}">${L(lv).name}</button>`).join('');
}

// ---------- playing ----------
function select(i) {
  const g = G();
  if (!g || g.done || paused || busy) return;
  g.sel = i; save(); render();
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
  if (PZ[g.sel]) { note = `That ${g.vals[g.sel]} is a given: it can't be changed`; render(); return true; }
  return false;
}
function digit(d) {
  if (cantEdit()) return;
  const g = G(), i = g.sel;
  if (S.notes) {
    if (g.vals[i]) { note = 'Notes go in empty cells: erase the digit first'; render(); return; }
    commit([[i, 0, g.notes[i] ^ E.BIT(d)]]);
  } else if (g.vals[i] === d) {
    commit([[i, 0, 0]]);
    note = `${d} taken out of ${rc(i)}`;
  } else {
    const ch = [[i, d, 0]];
    clearPeers(i, d, ch);
    commit(ch);
    popNext = i;
    if (S.opts.check && d !== SOL[i]) { g.mistakes++; note = `${d} is not right here: mistake ${g.mistakes}`; noteTone = 'bad'; bump($('vMist')); }
  }
  after();
}
function erase() {
  if (cantEdit()) return;
  const g = G(), i = g.sel;
  if (!g.vals[i] && !g.notes[i]) { note = 'This cell is already empty'; render(); return; }
  commit([[i, 0, 0]]);
  after();
}
function undo() {
  const g = G();
  if (!g || g.done || paused || busy || !g.undo.length) return;
  const u = g.undo.pop();
  for (const [i, v, n] of u.c) { g.vals[i] = v; g.notes[i] = n; }
  if (u.h != null) g.hinted = g.hinted.filter(x => x !== u.h);
  g.sel = u.c[0][0];
  note = u.h != null ? `Hint undone: the count stays at ${g.hints} (a hint seen is a hint used)` : `Undone: ${rc(u.c[0][0])}`;
  save(); render();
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
  note = `Hint: ${d} in ${rc(i)} \u00b7 ${g.hints} hint${g.hints > 1 ? 's' : ''} used`; noteTone = 'gold';
  bump($('hintCount'));
  after();
}
function after() {
  const g = G();
  if (g.vals.every((v, i) => v === SOL[i])) return finish();
  if (E.filled(g.vals) && !note) { note = 'Every cell is filled, but the grid is not solved: some digits are wrong'; noteTone = 'bad'; }
  save(); render();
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
  if (!fast && !RM.matches) { celebrating = true; setTimeout(() => { celebrating = false; render(); }, 1000); }
  render();
  celebrate();
}
function celebrate() {
  if (fast || RM.matches) return;
  const last = G().undo.length ? G().undo[G().undo.length - 1].c[0][0] : 40;
  for (let i = 0; i < 81; i++) {
    const c = cells[i], dist = Math.abs(E.ROW(i) - E.ROW(last)) + Math.abs(E.COL(i) - E.COL(last));
    c.classList.remove('wave'); void c.offsetWidth;
    c.style.animationDelay = dist * 45 + 'ms'; c.classList.add('wave');
  }
  setTimeout(() => cells.forEach(c => { c.classList.remove('wave'); c.style.animationDelay = ''; }), 1600);
  const r = $('board').getBoundingClientRect(), fx = $('fx');
  const cols = ['--acc', '--acc2', '--gold', '--gold2'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
  for (let k = 0; k < 70; k++) {
    const b = document.createElement('i'); b.className = 'bit';
    b.style.background = cols[k % cols.length];
    b.style.left = r.left + r.width / 2 + 'px'; b.style.top = r.top + r.height / 2 + 'px';
    fx.append(b);
    const ang = Math.random() * Math.PI * 2, sp = 140 + Math.random() * 260, dx = Math.cos(ang) * sp, dy = Math.sin(ang) * sp - 120;
    b.animate([{ transform: 'translate(-50%,-50%) rotate(0) scale(.4)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) rotate(${360 + Math.random() * 360}deg) scale(1)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx * 1.15}px,${dy + 420}px) rotate(${900 + Math.random() * 360}deg) scale(.8)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.4,1)', delay: 150 + Math.random() * 200 }).onfinish = () => b.remove();
  }
}
function bump(el) { if (fast || RM.matches) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function newGame(level, why = '') {
  busy = true; paused = false;
  if (S.g && runFrom != null) { S.g.elapsed += performance.now() - runFrom; runFrom = null; }
  S.level = level;
  render();
  const make = () => {
    let seed = nextSeed ?? randSeed(), p = null;
    nextSeed = null;
    for (let k = 0; !p && k < 5; k++) { try { p = E.generate(level, seed); } catch { seed = randSeed(); } }
    PZ = p.puzzle; SOL = p.solution;
    S.g = { level, seed: p.seed, puzzle: E.encode(p.puzzle), vals: p.puzzle.slice(), notes: Array(81).fill(0), hinted: [], undo: [],
      elapsed: 0, hints: 0, mistakes: 0, counted: false, done: false, sel: -1, newBest: false };
    busy = false;
    note = why || `New ${L(level).name} puzzle, No. ${E.serial(level, p.seed)} \u00b7 ${p.givens} givens`;
    if (why) noteTone = 'bad';
    save(); render();
  };
  if (fast) make(); else setTimeout(make, 30);   // let the "Making" message paint first
}
function togglePause() {
  const g = G();
  if (!g || g.done || busy) return;
  paused = !paused; syncClock(); render();
}

// ---------- menu ----------
let menuLevel = S.level;
function renderMenu() {
  const g = G();
  $('nowPlaying').innerHTML = g
    ? `Now playing: ${L(g.level).name} <span class="nw">No. ${E.serial(g.level, g.seed)}</span> \u00b7 <span class="nw">${g.done ? 'solved in ' + E.fmtTime(g.elapsed) : E.fmtTime(elapsed()) + ' on the clock'}</span>`
    : 'No puzzle in play';
  document.querySelectorAll('.lvlopt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lv === menuLevel)));
  const ml = L(menuLevel);
  $('lvlNote').textContent = `${ml.name}: ${ml.givens[0]}\u2013${ml.givens[1]} givens; needs ${ml.says}.`;
  $('newGame').textContent = `New ${ml.name} puzzle`;
  $('optCheck').setAttribute('aria-checked', String(S.opts.check));
  $('optCheckNote').textContent = S.opts.check
    ? 'On: digits that differ from the solution turn red, and each one you place is counted as a mistake.'
    : 'Off: your digits are not compared with the solution. Only clashes (a digit twice in a row, column or box) are marked.';
  $('optAuto').setAttribute('aria-checked', String(S.opts.auto));
  $('optSame').setAttribute('aria-checked', String(S.opts.same));
  $('optPeers').setAttribute('aria-checked', String(S.opts.peers));
  document.querySelectorAll('.themeopt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === S.theme)));
  // stats
  let tp = 0, ts = 0, th = 0;
  const rows = E.ORDER.map(lv => {
    const x = S.stats[lv]; tp += x.played; ts += x.solved; th += x.hints;
    return `<tr><td>${L(lv).name}</td><td>${x.played}</td><td>${x.solved}</td><td>${x.best == null ? '\u2014' : E.fmtTime(x.best)}</td><td>${x.hints}</td></tr>`;
  });
  $('statsTable').innerHTML = '<tr><th>Level</th><th>Played</th><th>Solved</th><th>Best<br>no hints</th><th>Hints</th></tr>' + rows.join('')
    + `<tr class="tot"><td>All</td><td>${tp}</td><td>${ts}</td><td></td><td>${th}</td></tr>`;
  $('statNote').textContent = `${tp} played, ${ts} solved so far. Resetting sets every level back to zero and clears best times; the puzzle in play stays.`;
}
function buildStatic() {
  $('lvlOpts').innerHTML = E.ORDER.map(lv => `<button class="theme lvlopt" data-lv="${lv}" aria-pressed="false"><b>${L(lv).name}</b><small>${L(lv).givens[0]}\u2013${L(lv).givens[1]} givens</small></button>`).join('');
  $('lvlTable').innerHTML = '<tr><th>Level</th><th>Givens</th><th>What the solve needs</th></tr>'
    + E.ORDER.map(lv => `<tr><td>${L(lv).name}</td><td>${L(lv).givens[0]}\u2013${L(lv).givens[1]}</td><td>${L(lv).says[0].toUpperCase() + L(lv).says.slice(1)}</td></tr>`).join('');
}
const mtabs = [...document.querySelectorAll('.mtab')];
function showTab(id, focus) {
  for (const b of mtabs) { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
  document.querySelectorAll('.mpanel').forEach(p => { p.hidden = p.id !== 'tab-' + id; });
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
function confirmNew(on) {
  $('newGame').hidden = on; $('newConfirm').hidden = !on;
  if (on) $('newAsk').textContent = `Leave this ${L(G().level).name} puzzle? It stays counted as played, not solved, and can't be come back to.`;
}
function confirmStats(on) {
  $('statReset').hidden = on; $('statConfirm').hidden = !on;
  if (on) $('statAsk').textContent = 'Reset all statistics to zero, best times included? This can\u2019t be undone.';
}
function applyTheme() {
  document.documentElement.dataset.theme = S.theme;
  document.querySelector('meta[name=theme-color]').content = THEME_BG[S.theme];
}

// ---------- wiring ----------
buildGrid();
buildStatic();
applyTheme();
$('grid').addEventListener('pointerdown', e => { const c = e.target.closest('.cell'); if (c) { e.preventDefault(); select(+c.dataset.i); } });
$('grid').addEventListener('click', e => { const c = e.target.closest('.cell'); if (c && G() && G().sel !== +c.dataset.i) select(+c.dataset.i); });
$('pad').addEventListener('click', e => { const b = e.target.closest('.dig'); if (b) digit(+b.dataset.d); });
$('undo').onclick = undo;
$('erase').onclick = erase;
$('notes').onclick = () => { S.notes = !S.notes; save(); render(); };
$('hint').onclick = hint;
$('pauseBtn').onclick = togglePause;
$('resume').onclick = togglePause;
$('doneLevels').addEventListener('click', e => { const b = e.target.closest('button'); if (b) newGame(b.dataset.lv); });
$('menuBtn').onclick = () => { menuLevel = G() && !G().done ? G().level : S.level; confirmNew(false); confirmStats(false); renderMenu(); showTab('play'); $('menu').showModal(); syncClock(); };
$('menuClose').onclick = () => $('menu').close();
$('menu').addEventListener('close', () => { syncClock(); render(); });
$('menu').addEventListener('click', e => { if (e.target === $('menu')) $('menu').close(); });
$('lvlOpts').addEventListener('click', e => { const b = e.target.closest('.lvlopt'); if (b) { menuLevel = b.dataset.lv; confirmNew(false); renderMenu(); } });
$('newGame').onclick = () => {
  const g = G();
  if (g && !g.done && g.counted) { confirmNew(true); $('newYes').focus(); return; }
  $('menu').close(); newGame(menuLevel);
};
$('newNo').onclick = () => confirmNew(false);
$('newYes').onclick = () => { confirmNew(false); $('menu').close(); newGame(menuLevel); };
const toggle = k => () => { S.opts[k] = !S.opts[k]; save(); renderMenu(); render(); };
$('optCheck').onclick = toggle('check');
$('optAuto').onclick = toggle('auto');
$('optSame').onclick = toggle('same');
$('optPeers').onclick = toggle('peers');
document.querySelectorAll('.themeopt').forEach(b => b.addEventListener('click', () => { S.theme = b.dataset.theme; save(); applyTheme(); renderMenu(); }));
$('statReset').onclick = () => { confirmStats(true); $('statYes').focus(); };
$('statNo').onclick = () => confirmStats(false);
$('statYes').onclick = () => {
  for (const lv of E.ORDER) S.stats[lv] = blank();
  // the puzzle in play is not counted again unless it gets a new first move
  if (G() && G().counted && !G().done) S.stats[G().level].played = 1;
  save(); confirmStats(false); renderMenu();
  $('statNote').textContent = 'Statistics reset.' + (G() && G().counted && !G().done ? ' The puzzle in play counts as 1 played.' : '');
};
document.addEventListener('pointerup', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.pointerType !== '') setTimeout(() => b.blur(), 0); });
addEventListener('keydown', e => {
  if (menuOpen()) return;
  const k = e.key, g = G();
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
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
  if (lk === 'n') { e.preventDefault(); if (g && !g.done && !paused) { S.notes = !S.notes; save(); render(); } return; }
  if (lk === 'z' || lk === 'u') { e.preventDefault(); return undo(); }
  if (lk === 'h') { e.preventDefault(); return hint(); }
  if (lk === 'p') { e.preventDefault(); return togglePause(); }
  if (k === 'Escape' && g && g.sel >= 0) { g.sel = -1; save(); render(); }
});
new ResizeObserver(() => { fitMsg(); for (const b of document.querySelectorAll('#bar b')) fitVal(b); }).observe($('app'));

if (S.g) {
  if (!S.g.done && S.g.counted && !note) note = `Puzzle restored: ${L(S.g.level).name}, ${E.fmtTime(S.g.elapsed)} on the clock`;
  render();
} else { const why = note; note = ''; newGame(S.level, why); }
document.fonts?.ready.then(() => { fitMsg(); for (const b of document.querySelectorAll('#bar b')) fitVal(b); });

if (TEST) window.__jl = {
  get S() { return S; }, get busy() { return busy; }, E, save,
  // fast: no motion and no waiting, so a test never waits on the clock
  set fast(v) { fast = v; document.documentElement.classList.toggle('fast', !!v); },
  sol() { return SOL.slice(); },
  seed(n) { nextSeed = n; },                       // the next new puzzle uses this seed
  elapsed, get paused() { return paused; },
};
try { if ('serviceWorker' in navigator && !TEST && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
})();

showVersion(document.getElementById('ver'));
