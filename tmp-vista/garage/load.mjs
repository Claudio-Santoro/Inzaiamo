import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'it-IT' });
await p.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await p.addInitScript(() => localStorage.setItem('inzaiamo.quality', 'low'));
await p.goto('http://localhost:5173/'); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 300000 });
const click = (s) => p.evaluate((s) => document.querySelector(s).click(), s);
await click('#opt-car');
for (const [n, id, paint] of [[-1, 'tanky', 'wine'], [1, 'fuat', 'red'], [1, 'porcedes', 'night'], [1, 'masuki', 'olive']]) {
  await click(n < 0 ? '#g-prev' : '#g-next');
  const t0 = Date.now();
  await p.waitForFunction(() => !document.getElementById('garage').classList.contains('loading'), null, { timeout: 120000 });
  await click(`.sw[data-paint="${paint}"]`);
  console.log(id, 'caricata in', Date.now() - t0, 'ms');
  await p.waitForTimeout(2500); await p.screenshot({ path: `tmp-vista/garage/load-${id}.png`, timeout: 180000 });
}
await b.close();
