import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +(process.env.W ?? 960), height: +(process.env.H ?? 540) } }); p.on('pageerror', (e) => console.log('ERR', e.message));
for (const [name, c] of process.argv.slice(2).map((a) => a.split('='))) {
  await p.goto(`http://localhost:${process.env.PORT ?? 5173}/tmp-vista/index.html${c ? '?c=' + c : '?'}${process.env.NT ? '&nt=1' : ''}${process.env.CAM ? '&cam=' + process.env.CAM + '&far=' + (process.env.FAR ?? 15000) : ''}`); await p.waitForFunction(() => window.__done, null, { timeout: 180000 });
  await p.waitForTimeout(500); console.log(name, JSON.stringify(await p.evaluate(() => window.__info))); await p.screenshot({ path: `tmp-vista/${name}.png` });
}
await b.close();
