import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
for (const m of ['nostro', 'blosm', 'osm2world']) for (const v of ['far', 'near']) {
  await p.goto(`http://localhost:5173/tmp-confronto/index.html?m=${m}&v=${v}`);
  await p.waitForFunction(() => window.__done, null, { timeout: 300000 });
  await p.waitForTimeout(500);
  console.log(m, v, JSON.stringify(await p.evaluate(() => window.__info)));
  await p.screenshot({ path: `tmp-confronto/${m}-${v}.png` });
}
await b.close();
