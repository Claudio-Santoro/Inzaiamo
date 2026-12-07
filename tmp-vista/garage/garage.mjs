// node tmp-vista/garage/garage.mjs <prefisso> — menu + garage (4 auto) a 1280×720 e 844×390; LANG2=en-US per l'inglese
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'tmp-vista/garage/g';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const sizes = process.env.ONLY === 'phone' ? [['phone', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]]
  : [['desk', { viewport: { width: 1280, height: 720 } }], ['phone', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }]];
for (const [name, opts] of sizes) {
  const ctx = await b.newContext({ ...opts, locale: process.env.LANG2 ?? 'it-IT' }), p = await ctx.newPage();
  await p.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
  p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
  p.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('CONSOLE', m.text()));
  await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { localStorage.setItem('inzaiamo.race.lungomare', JSON.stringify({ pos: 2, takedowns: 3 })); localStorage.setItem('inzaiamo.quality', 'low'); sessionStorage.setItem('s', '1'); } });
  await p.goto('http://localhost:5173/');
  await p.waitForFunction(() => window.__game?.ready, null, { timeout: 300000 });
  const shot = async (n) => { await p.waitForTimeout(+(process.env.WAIT ?? 1500)); await p.screenshot({ path: `${out}-${name}-${n}.png`, timeout: 180000 }); };
  const m = await p.evaluate(() => { const m = document.getElementById('menu'), e = [...document.querySelectorAll('#events .ev')]; return { scroll: m.scrollHeight - m.clientHeight, evOnScreen: e.map((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; }), stripScroll: document.getElementById('events').scrollWidth - document.getElementById('events').clientWidth }; });
  console.log(name, 'menu', JSON.stringify(m));
  await shot('menu');
  await p.evaluate((s) => document.querySelector(s).click(), '#opt-car');
  await shot('fuat');
  for (const id of ['porcedes', 'masuki', 'tanky']) {
    await p.evaluate((s) => document.querySelector(s).click(), '#g-next');
    await p.waitForFunction((id) => document.getElementById('g-name').textContent.toLowerCase() === id, id);
    if (id === 'tanky') await p.evaluate((s) => document.querySelector(s).click(), '.sw[data-paint="wine"]');
    await shot(id);
  }
  const g = await p.evaluate(() => { const m = document.getElementById('menu'); return { scroll: m.scrollHeight - m.clientHeight, focus: document.activeElement?.id || document.activeElement?.className }; });
  console.log(name, 'garage', JSON.stringify(g));
  await p.evaluate((s) => document.querySelector(s).click(), '#g-ok');
  console.log(name, 'dopo SCEGLI', await p.textContent('#opt-car'), await p.evaluate(() => [localStorage.getItem('inzaiamo.car'), localStorage.getItem('inzaiamo.vernice'), document.activeElement?.id]));
  await p.evaluate((s) => document.querySelector(s).click(), '#opt-car'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Escape');
  console.log(name, 'Esc annulla', await p.textContent('#opt-car'), await p.evaluate(() => [!document.getElementById('menu').hidden, document.getElementById('garage').hidden]));
  await p.evaluate((s) => document.querySelector(s).click(), '#opt-sky');
  console.log(name, 'cielo', await p.textContent('#opt-sky'));
  await shot('menu-dopo');
  await ctx.close();
}
await b.close();
