// node tmp-vista/menu-check.mjs [out] — ticket 25: menu (stelle, audio, lingua, comandi) su desktop e telefono
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'tmp-vista/menu25';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const run = async (name, opts, fn) => {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  await p.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
  p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
  await p.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) { // record finti per vedere le stelle: 2° posto sul Lungomare
      localStorage.setItem('inzaiamo.race.lungomare', JSON.stringify({ pos: 2, takedowns: 3 }));
      localStorage.setItem('inzaiamo.quality', 'low'); sessionStorage.setItem('seeded', '1');
    }
  });
  await p.goto('http://localhost:5173/');
  await p.waitForFunction(() => window.__game?.ready, null, { timeout: 300000 });
  await fn(p);
  await ctx.close();
};
await run('desk', { viewport: { width: 1280, height: 720 }, locale: 'it-IT' }, async (p) => {
  await p.screenshot({ path: `${out}-desk.png` });
  console.log('progress:', await p.textContent('#progress'));
  console.log('stelle evento 1:', await p.getAttribute('.ev[data-ev="0"] .stars', 'aria-label'));
  console.log('help:', await p.textContent('#help'));
  console.log('audio:', await p.textContent('#opt-audio'), '| lingua:', await p.textContent('#opt-lang'));
  await p.evaluate(() => document.getElementById('opt-audio').click());
  console.log('audio dopo click:', await p.textContent('#opt-audio'), 'storage', await p.evaluate(() => localStorage.getItem('inzaiamo.muto')));
  await p.evaluate(() => document.getElementById('opt-keys').click());
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}-keys.png` });
  // rimappa il gas (slot 1) su I
  await p.evaluate(() => document.querySelector('[data-act="gas"][data-slot="0"]').click());
  console.log('cattura:', await p.textContent('[data-act="gas"][data-slot="0"]'), '|', await p.textContent('#keys-hint'));
  await p.screenshot({ path: `${out}-capture.png` });
  await p.keyboard.press('KeyI');
  console.log('gas ora:', await p.textContent('[data-act="gas"][data-slot="0"]'), '| focus su', await p.evaluate(() => document.activeElement?.dataset.act + document.activeElement?.dataset.slot));
  // assegna R (raddrizza) al freno a mano slot 2: R si libera da raddrizza
  await p.evaluate(() => document.querySelector('[data-act="handbrake"][data-slot="1"]').click());
  await p.keyboard.press('KeyR');
  console.log('raddrizza:', await p.textContent('[data-act="reset"][data-slot="0"]'), '| freno a mano 2:', await p.textContent('[data-act="handbrake"][data-slot="1"]'));
  // Esc in cattura annulla e la finestra resta aperta; Esc dopo chiude la finestra ma non il menu
  await p.evaluate(() => document.querySelector('[data-act="boost"][data-slot="0"]').click());
  await p.keyboard.press('Escape');
  console.log('dopo Esc in cattura: finestra aperta', await p.evaluate(() => document.getElementById('keys').open), '| boost', await p.textContent('[data-act="boost"][data-slot="0"]'));
  await p.keyboard.press('Escape');
  console.log('dopo Esc: finestra aperta', await p.evaluate(() => document.getElementById('keys').open), '| menu visibile', await p.evaluate(() => !document.getElementById('menu').hidden));
  console.log('help ora:', await p.textContent('#help'));
  console.log('salvati:', await p.evaluate(() => localStorage.getItem('inzaiamo.tasti')));
  // M (audio) con la finestra chiusa riaccende l'audio
  await p.keyboard.press('KeyM');
  console.log('audio dopo M:', await p.textContent('#opt-audio'));
  // lingua: passa a inglese e ricarica
  await p.evaluate(() => document.getElementById('opt-lang').click());
  await p.waitForFunction(() => window.__game?.ready && document.documentElement.lang === 'en', null, { timeout: 300000 });
  console.log('EN:', await p.textContent('#opt-lang'), '|', await p.textContent('#progress'), '|', await p.textContent('#help'));
  await p.screenshot({ path: `${out}-desk-en.png` });
});
await run('phone', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'it-IT' }, async (p) => {
  await p.screenshot({ path: `${out}-phone.png` });
  console.log('phone: comandi visibile', await p.isVisible('#opt-keys'), '| giroscopio visibile', await p.isVisible('#opt-gyro'));
  await p.evaluate(() => document.getElementById('menu').scrollTo(0, 9999));
  await p.screenshot({ path: `${out}-phone-bottom.png` });
});
await b.close();
