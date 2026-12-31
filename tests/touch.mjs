// Real mouse clicks and real taps, sent to the place of each button: whatever lies on top gets them.
// The tests in ui.html press buttons from inside the page and can't see that. npm run test:touch
import { chromium } from 'playwright-core';
import { serve } from 'arcade-kit/tools/serve.mjs';
import { fileURLToPath } from 'node:url';

const server = await serve({ dir: fileURLToPath(new URL('..', import.meta.url)), port: 0, quiet: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' }), sizes = [[412, 915], [320, 568], [844, 390], [1280, 800]];
let good = 0, bad = 0;
const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };

for (const touch of [false, true]) for (const [width, height] of sizes) for (const theme of ['jade', 'ink', 'paper']) {
  const name = `${touch ? 'taps' : 'clicks'} ${width}x${height} ${theme}`, c = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' }), p = await c.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(8000);
  try {
    await p.addInitScript(t => { localStorage.jadeLattice9 = JSON.stringify({ v: 1, level: 'easy', theme: t, opts: {}, stats: {} }); }, theme);
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?test&seed=5`);
    const idle = () => p.waitForFunction(() => window.__jl?.ready && !__jl.busy), at = (x, y) => touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
    const press = async sel => {
      await idle(); await p.waitForFunction(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2) !== document.documentElement);   // the fade between levels is over
      const b = await p.locator(sel).boundingBox(); if (!b) throw new Error(sel + ' is not on the screen');
      const x = b.x + b.width / 2, y = b.y + b.height / 2, top = await p.evaluate(([x, y, s]) => { const e = document.elementFromPoint(x, y); return e?.closest(s) ? '' : '#' + (e?.closest('[id]')?.id); }, [x, y, sel]);
      if (top) throw new Error(`${sel} lies under ${top}`);
      await at(x, y); await p.waitForTimeout(60); await idle();
    };
    // the name follows a moment after the press: the fade starts with the next picture the browser draws
    const level = async () => { await p.waitForFunction(() => document.getElementById('homeLv').textContent.toLowerCase() === __jl.pick); return p.evaluate(() => __jl.pick); }, home = () => p.evaluate(() => __jl.home), numbers = () => p.evaluate(() => __jl.S.games[__jl.S.level].givens?.join('') ?? __jl.S.games[__jl.S.level].vals.join(''));
    await idle(); eq(await level(), 'easy', 'first level');
    await press('#next'); eq(await level(), 'medium', 'next');
    await press('#prev'); eq(await level(), 'easy', 'previous');
    for (const [i, l] of [[3, 'hard'], [4, 'expert'], [2, 'medium'], [1, 'easy']]) { await press(`#dots button:nth-child(${i})`); eq(await level(), l, 'dot ' + i); }
    // quick presses, in the middle of the fade: none gets lost, and none counts twice
    const middle = async sel => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, next = await middle('#next'), prev = await middle('#prev');
    for (const l of ['medium', 'hard', 'expert']) { await at(...next); await p.waitForTimeout(90); await idle(); eq(await level(), l, 'quick next'); }
    for (const l of ['hard', 'medium', 'easy']) { await at(...prev); await p.waitForTimeout(90); await idle(); eq(await level(), l, 'quick previous'); }
    await at(...next); await p.waitForTimeout(90); await idle(); const go = await middle('#play'); await at(...go); await p.waitForTimeout(60); await idle(); eq(await home(), false, 'Play in the middle of the fade'); await press('#backBtn'); await press('#prev');
    // a swipe over the puzzle: one level on, and the puzzle stays closed
    const b = await p.locator('#board').boundingBox(), y = b.y + b.height / 2, from = b.x + b.width * .8, to = b.x + b.width * .3;
    const swipe = async (from, to) => {
    if (touch) { const s = await c.newCDPSession(p), send = (type, x) => s.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] }); await send('touchStart', from); for (let i = 1; i <= 6; i++) await send('touchMove', from + (to - from) * i / 6); await send('touchEnd'); }
    else { await p.mouse.move(from, y); await p.mouse.down(); await p.mouse.move(to, y, { steps: 6 }); await p.mouse.up(); }
    await p.waitForTimeout(80); await idle(); };
    await swipe(from, to); eq(await level(), 'medium', 'swipe'); await swipe(from, to); eq(await level(), 'hard', 'a second swipe in the middle of the fade'); await swipe(to, from); eq(await level(), 'medium', 'swipe back'); eq(await home(), true, 'the swipe leaves the puzzle closed');
    await press('#menuBtn'); eq(await p.evaluate(() => document.getElementById('menu').open), true, 'Menu opens'); await press('#menuClose'); eq(await p.evaluate(() => document.getElementById('menu').open), false, 'Menu closes'); eq(await home(), true, 'still the level screen');
    await press('#play'); eq(await home(), false, 'Play');
    const cell = await p.evaluate(() => __jl.S.games.medium.vals.findIndex(v => !v)); await press(`.cell[data-i="${cell}"]`); await press('.dig[data-d="' + await p.evaluate(i => __jl.sol()[i], cell) + '"]');
    eq(await p.evaluate(i => !!__jl.S.games.medium.vals[i], cell), true, 'the digit is in the cell');
    await press('#menuBtn'); await press('#menuClose'); await press('#backBtn'); eq(await home(), true, 'Back');
    await press('#play'); eq(await home(), false, 'Carry on'); await press('#backBtn');
    await at(b.x + b.width / 2, y); await p.waitForTimeout(60); await idle(); eq(await home(), false, 'a press on the puzzle opens it'); await press('#backBtn');
    // the question before a new puzzle: No keeps it, Yes brings another
    const old = await numbers(); await press('#homeNew'); eq(await p.locator('#homeAsk').isVisible(), true, 'the question');
    await press('#askNo'); eq(await p.locator('#homeAsk').isVisible(), false, 'No'); eq(await numbers(), old, 'No keeps the puzzle');
    await press('#homeNew'); await press('#askYes'); eq(await p.locator('#homeAsk').isVisible(), false, 'Yes'); if (await numbers() === old && !await p.evaluate(() => !__jl.S.games.medium)) throw new Error('Yes brings no new puzzle');
    eq(errors.join(), '', 'page errors'); good++;
  } catch (e) { bad++; console.log('FAIL', name, '|', e.message.split('\n')[0]); }
  await c.close();
}
console.log(`${good} / ${good + bad} passed`);
await browser.close(); server.close(); process.exitCode = bad ? 1 : 0;
