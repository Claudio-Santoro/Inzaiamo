// node tmp-vista/camera.mjs [prefisso] — ticket 31: inquadratura in gioco su telefono e desktop, ferma, in velocità, in curva
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'tmp-vista/camera/dopo';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const sim = async (p, s) => {
  const t0 = await p.evaluate('window.__game.simTime()');
  await p.waitForFunction((t) => window.__game.simTime() >= t, t0 + s, { timeout: 300000 });
};
for (const [name, opts] of [['tel', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }], ['desk', { viewport: { width: 1280, height: 720 } }]].filter(([n]) => !process.env.SOLO || n === process.env.SOLO)) {
  const ctx = await b.newContext({ ...opts, locale: 'it-IT' }), p = await ctx.newPage();
  await p.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
  p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
  await p.addInitScript(() => localStorage.setItem('inzaiamo.quality', 'low'));
  await p.goto('http://localhost:5173/');
  await p.waitForFunction(() => window.__game?.ready, null, { timeout: 300000 });
  await p.evaluate(() => document.querySelector('#events [data-ev="-1"]').click()); // guida libera
  await sim(p, 1);
  await p.screenshot({ path: `${out}-${name}-ferma.png` });
  await p.keyboard.down('KeyW'); await sim(p, 3.5);
  await p.screenshot({ path: `${out}-${name}-veloce.png` });
  await p.evaluate('window.__game.addBoost(100)'); await p.keyboard.down('ShiftLeft'); await sim(p, 0.6);
  await p.screenshot({ path: `${out}-${name}-boost.png` }); await p.keyboard.up('ShiftLeft');
  await p.keyboard.down('KeyD'); await sim(p, 0.25);
  await p.screenshot({ path: `${out}-${name}-curva.png` });
  await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW');
  console.log(name, 'km/h', Math.round(Math.abs(await p.evaluate('window.__game.speed?.() ?? 0')) * 3.6));
  await ctx.close();
}
await b.close();
