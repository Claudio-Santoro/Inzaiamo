// node tmp-vista/garage/shot.mjs <prefisso> [js da eseguire prima dello scatto] — menu a 1280×720 e 844×390, IT o EN (LANG)
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'tmp-vista/garage/menu', pre = process.argv[3] ?? '';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
for (const [name, opts] of [['desk', { viewport: { width: 1280, height: 720 } }], ['phone', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]) {
  const ctx = await b.newContext({ ...opts, locale: process.env.LANG2 ?? 'it-IT' }), p = await ctx.newPage();
  await p.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
  p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
  await p.addInitScript(() => { localStorage.setItem('inzaiamo.race.lungomare', JSON.stringify({ pos: 2, takedowns: 3 })); localStorage.setItem('inzaiamo.quality', 'low'); });
  await p.goto('http://localhost:5173/');
  await p.waitForFunction(() => window.__game?.ready, null, { timeout: 300000 });
  if (pre) { await p.evaluate(pre); await p.waitForTimeout(+(process.env.WAIT ?? 600)); }
  await p.screenshot({ path: `${out}-${name}.png`, timeout: 180000 });
  console.log(name, 'scroll', await p.evaluate(() => { const m = document.getElementById('menu'); return m.scrollHeight - m.clientHeight; }),
    'ultimo evento visibile', await p.evaluate(() => { const e = [...document.querySelectorAll('#events .ev')].at(-1); return e ? e.getBoundingClientRect().bottom <= innerHeight : null; }));
  await ctx.close();
}
await b.close();
