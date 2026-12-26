// Draws the Android icon, start screen icon and store icon: the same jade lattice as the web icons (tools/icons.html).
// node icons.mjs, from PowerShell (needs Microsoft Edge)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const here = import.meta.dirname, res = path.join(here, 'android/app/src/main/res');
const { chromium } = createRequire(path.join(here, '../node_modules/arcade-kit/package.json'))('playwright-core');
const b = await chromium.launch(process.env.EXE ? { executablePath: process.env.EXE } : { channel: 'msedge' }), p = await b.newPage();
const font = fs.readFileSync(path.join(here, 'node_modules/@fontsource/bungee/files/bungee-latin-400-normal.woff2')).toString('base64');
await p.setContent(`<style>@font-face{font-family:Bungee;src:url(data:font/woff2;base64,${font})}</style>`);
await p.evaluate(() => document.fonts.load('40px Bungee'));
// layer: back (the jade glow), front (the lattice), mono (the lattice in one colour), all (both, in a rounded square), splash (the lattice alone)
// k: how big the lattice is in the square. Android masks the outer third of the layers away, so they use a smaller one.
const draw = (size, layer, k, square) => p.evaluate(([s, layer, k, square]) => {   // square: no rounded corners (Google Play rounds them itself)
  const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  if (layer === 'back' || layer === 'all') {
    const bg = g.createRadialGradient(s * .5, s * .28, 0, s * .5, s * .5, s * .78);
    bg.addColorStop(0, '#2a6b52'); bg.addColorStop(.55, '#0f2a20'); bg.addColorStop(1, '#07110d');
    g.fillStyle = bg; if (layer === 'all' && !square) { g.beginPath(); g.roundRect(0, 0, s, s, s * .2); g.fill(); } else g.fillRect(0, 0, s, s);
  }
  if (layer === 'back') return c.toDataURL('image/png');
  const mono = layer === 'mono';
  const DIGITS = { 0: '5', 2: '3', 6: '8', 8: '1' };   // a puzzle under way: a few boxes have their digit, the rest are empty
  g.save(); g.translate(s / 2, s / 2); g.scale(k, k);
  const w = s * .76, x0 = -w / 2, gap = s * .022, bw = (w - gap * 2) / 3;
  if (!mono) { g.shadowColor = '#000a'; g.shadowBlur = s * .05 * k; g.shadowOffsetY = s * .02 * k; }
  g.fillStyle = mono ? '#fff' : '#5fbf97'; g.beginPath(); g.roundRect(x0 - gap, x0 - gap, w + gap * 2, w + gap * 2, s * .07); g.fill();
  g.shadowColor = 'transparent';
  for (let i = 0; i < 9; i++) {
    const bx = x0 + (i % 3) * (bw + gap), by = x0 + Math.floor(i / 3) * (bw + gap), center = i === 4;
    if (mono) {   // the boxes are holes with their digits in white; the middle one stays white
      if (!center) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.roundRect(bx + gap * .6, by + gap * .6, bw - gap * 1.2, bw - gap * 1.2, s * .03); g.fill(); g.globalCompositeOperation = 'source-over'; }
    if (DIGITS[i]) { g.fillStyle = '#fff'; g.font = `${bw * .66}px Bungee`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(DIGITS[i], bx + bw / 2, by + bw * .54); }
      continue;
    }
    const fg = g.createLinearGradient(bx, by, bx + bw, by + bw);
    if (center) { fg.addColorStop(0, '#9af0cd'); fg.addColorStop(1, '#3fd6a0'); } else { fg.addColorStop(0, '#16392c'); fg.addColorStop(1, '#0c2219'); }
    g.fillStyle = fg; g.beginPath(); g.roundRect(bx, by, bw, bw, s * .035); g.fill();
    if (!center && !DIGITS[i]) {
      g.strokeStyle = '#2b5244'; g.lineWidth = s * .006;
      for (const t of [1, 2]) { g.beginPath(); g.moveTo(bx + bw * t / 3, by + s * .01); g.lineTo(bx + bw * t / 3, by + bw - s * .01); g.stroke(); g.beginPath(); g.moveTo(bx + s * .01, by + bw * t / 3); g.lineTo(bx + bw - s * .01, by + bw * t / 3); g.stroke(); }
    }
    if (DIGITS[i]) { g.fillStyle = '#7fdcb5'; g.font = `${bw * .66}px Bungee`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(DIGITS[i], bx + bw / 2, by + bw * .54); }
  }
  g.restore();
  return c.toDataURL('image/png');
}, [size, layer, k, square]);
const put = (f, url) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); };
for (const [d, m] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  for (const l of ['back', 'front', 'mono']) put(path.join(res, 'mipmap-' + d, `ic_launcher_${l}.png`), await draw(108 * m, l, .537));
  put(path.join(res, 'mipmap-' + d, 'ic_launcher.png'), await draw(48 * m, 'all', 1));
}
put(path.join(res, 'drawable-xxhdpi/splash_icon.png'), await draw(864, 'splash', .6));
put(path.join(here, 'store/icon-512.png'), await draw(512, 'all', .9, true));
await b.close();
