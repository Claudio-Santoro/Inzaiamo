import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const outDir = process.argv[2] ?? 'tmp-vista/citta-realistica/prima';
const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const port = process.env.PORT ?? '5173';
mkdirSync(outDir, { recursive: true });

// 8 punti rappresentativi dei 4 quartieri + SP31/Martogna + Porto + Villa Margherita + Erice
// [id, x, z, headingRad, distBack, camHeight, lookHeight]
const SHOTS = [
  ['01-fardella', 7.5, -25.4, 0.14, 10, 3.3, 4.2],
  ['02-centro-corso', -1494.3, 406.3, 2.90, 8, 2.8, 4.4],
  ['03-villa-margherita', -805, 84, -1.35, 10, 4.0, 2.6],
  ['04-lungomare', -1042.6, 53.6, 0.88, 12, 3.8, 2.8],
  ['05-porto', -1260, 616, -2.65, 12, 5.5, 1.5],
  ['06-casa-santa', 1950, -315, 0.14, 12, 3.8, 5.0],
  ['07-sp31-martogna', 3261.5, -2291.1, 0.90, 14, 4.8, 2.5],
  ['08-erice-borgo', 5185, -1903, 0.42, 8, 2.8, 3.8],
  ['09-fardella-semaforo', 120, -41.5, 0.14, 10, 3.2, 4.2],
  ['11-senatorio', -1395, 428, -0.22, 10, 2.6, 8.0],
  ['12-purgatorio', -1556, 455, -1.45, 6, 2.4, 9.0],
  ['13-mura-tramontana', -1690, 290, -1.85, 12, 3.0, 2.0],
  ['14-san-lorenzo', -1505, 414, 1.37, 3, 1.8, 12.0],
  ['15-agostino', -1352, 507, -0.40, 6, 2.0, 8.0],
  ['10-balio', 5720, -1830, 2.23, 6, 3.5, 3.0],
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
    await page.screenshot({ path: file });
    const row = { id, mood, ...stats };
    report.shots.push(row);
    console.log(`${id} [${mood}]  tri=${Math.round(stats.tri / 1000)}k  calls=${stats.calls}  gy=${stats.gy}m`);
  }
}

if (!only) writeFileSync(`${outDir}/stats.json`, JSON.stringify(report, null, 2));
await browser.close();
