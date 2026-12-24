import { chromium } from 'playwright-core';
// writes og-image.jpg (1200 x 630, the picture shown when the link is shared) from tools/og.html; needs Microsoft Edge
const b = await chromium.launch({ channel: 'msedge' }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(new URL('og.html', import.meta.url).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
await p.screenshot({ path: new URL('../og-image.jpg', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), type: 'jpeg', quality: 86 }); await b.close();
