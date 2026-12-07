// node tmp-vista/perf.mjs [gl=0|1] [q=ultra] [filtro id] — banco fase 2 (vedi perf.html)
import { chromium } from '@playwright/test';
const [gl = '0', q = 'ultra', only] = process.argv.slice(2);
const SHOTS = [ // gli stessi 15 punti di citta-shot.mjs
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
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.route('**/@vite/client', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
p.on('pageerror', (e) => console.error('PAGEERROR:', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE:', m.text().slice(0, 300)); });
await p.goto(`http://localhost:${process.env.PORT ?? 5173}/tmp-vista/perf.html?gl=${gl}&q=${q}&frames=4`);
await p.waitForFunction(() => window.__ready, null, { timeout: 300000 });
console.log('META', JSON.stringify(await p.evaluate(() => window.__meta)));
for (const mood of (process.env.MOOD ?? 'day,night').split(',')) for (const [id, ...s] of SHOTS) {
  if (only && !only.split(',').includes(id)) continue;
  const r = await p.evaluate((a) => window.__shot(...a), [...s, mood]).catch((e) => ({ calls: -1, tri: 0, cpu: 0, tot: String(e.message).slice(0, 60) }));
  console.log(`${id.padEnd(18)} ${mood.padEnd(5)} calls=${String(r.calls).padStart(5)} (col ${String(r.col).padStart(3)} + ombra ${String(r.sh).padStart(3)}) tri=${String(Math.round(r.tri / 1000)).padStart(4)}k cpu=${String(r.cpu).padStart(6)}ms tot=${r.tot}ms${r.merge?.checks ? ` unione: ${r.merge.checks} verifiche, ${r.merge.err} errori, -${r.merge.saved}` : ''}`);
  if (process.env.BREAK) console.log('   ', (await p.evaluate(() => window.__breakdown())).map(([k, n]) => `${k} ${n}`).join(' · '));
}
await b.close();
