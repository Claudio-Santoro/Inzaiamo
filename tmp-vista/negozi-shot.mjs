import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const outDir = process.argv[2] ?? 'tmp-vista/citta-realistica/prima';
const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const port = process.env.PORT ?? '5173';
mkdirSync(outDir, { recursive: true });

// 8 punti rappresentativi dei 4 quartieri + SP31/Martogna + Porto + Villa Margherita + Erice
// [id, x, z, headingRad, distBack, camHeight, lookHeight]
const SHOTS = [
  ['f1-farmacia', 440, -98, 0.14, 12, 3.0, 3.0],
  ['f2-farmacia-b', 110, -55, 0.14, 12, 3.0, 3.0],
  ['f3-fardella-ovest', -100, -22, 0.14, 12, 3.0, 3.0],
  ['f4-fardella-centro', 280, -76, 0.14, 12, 3.0, 3.0],

  ['01-fardella', 7.5, -25.4, 0.14, 10, 3.3, 4.2],







  ['09-fardella-semaforo', 120, -41.5, 0.14, 10, 3.2, 4.2],






];

const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.route('**/@vite/client', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
page.on('pageerror', (e) => console.error('PAGEERROR:', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('CONSOLE:', m.text().slice(0, 200)); });

await page.goto(`http://localhost:${port}/tmp-vista/citta-vista.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready, null, { timeout: 180_000 });
const meta = await page.evaluate(() => window.__meta);
console.log('META:', JSON.stringify(meta));

const report = { meta, shots: [] };
for (const mood of (process.env.MOOD ?? 'day,night').split(',')) {
  for (const [id, x, z, h, d, y, la] of SHOTS) {
    if (only && !only.has(id)) continue;
    const stats = await page.evaluate(
      ([ax, az, ah, ad, ay, ala, am]) => window.__shot(ax, az, ah, ad, ay, ala, am),
      [x, z, h, d, y, la, mood],
    );
    const file = `${outDir}/${id}-${mood}.png`;
    await page.screenshot({ path: file, timeout: 300_000 });
    const row = { id, mood, ...stats };
    report.shots.push(row);
    console.log(`${id} [${mood}]  tri=${Math.round(stats.tri / 1000)}k  calls=${stats.calls}  gy=${stats.gy}m`);
  }
}

if (!only) writeFileSync(`${outDir}/stats.json`, JSON.stringify(report, null, 2));
await browser.close();
