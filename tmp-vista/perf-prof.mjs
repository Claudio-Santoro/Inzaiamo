// node tmp-vista/perf-prof.mjs [gl=0|1] [id] — profilo CPU (self time) di 30 frame Ultra su un punto fisso
import { chromium } from '@playwright/test';
const [gl = '0', id = '01-fardella'] = process.argv.slice(2);
const S = { '01-fardella': [7.5, -25.4, 0.14, 10, 3.3, 4.2], '07-sp31-martogna': [3261.5, -2291.1, 0.90, 14, 4.8, 2.5], '04-lungomare': [-1042.6, 53.6, 0.88, 12, 3.8, 2.8] }[id];
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader', '--enable-unsafe-webgpu'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.route('**/@vite/client', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
await p.goto(`http://localhost:5173/tmp-vista/perf.html?gl=${gl}&q=ultra`);
await p.waitForFunction(() => window.__ready, null, { timeout: 300000 });
await p.evaluate((a) => window.__shot(...a), [...S, 'day', 2]);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 }); await cdp.send('Profiler.start');
await p.evaluate((a) => window.__shot(...a), [...S, 'day', 30]);
const { profile } = await cdp.send('Profiler.stop');
const self = new Map(), dt = new Map();
profile.samples.forEach((s, i) => dt.set(s, (dt.get(s) ?? 0) + (profile.timeDeltas[i] ?? 0)));
for (const n of profile.nodes) { const f = n.callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber}`; self.set(k, (self.get(k) ?? 0) + (dt.get(n.id) ?? 0)); }
const tot = [...self.values()].reduce((a, b) => a + b, 0);
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log((v / 1000 / 30).toFixed(2).padStart(6), 'ms/frame', (100 * v / tot).toFixed(1).padStart(5) + '%', k);
await b.close();
