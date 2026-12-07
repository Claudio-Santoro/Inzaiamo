// node tmp-vista/perf-game.mjs [gl=0|1] — gioco vero su Ultra, guida libera con gas: profilo CPU (self time) di ~6 s
import { chromium } from '@playwright/test';
const [gl = '0'] = process.argv.slice(2);
const args = ['--enable-unsafe-swiftshader', ...(gl === '1' ? [] : ['--enable-unsafe-webgpu'])];
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.route('**/@vite/client', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await p.addInitScript((q) => localStorage.setItem('inzaiamo.quality', q), process.env.Q ?? 'ultra');
await p.goto('http://localhost:5173/');
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 300000 });
await p.evaluate(() => document.querySelector('[data-ev="-1"]').click()); // p.click resta appeso su WebGL2 software
await p.keyboard.down('ArrowUp');
await p.waitForTimeout(3000);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
const f0 = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const tick = () => (++n, performance.now() - t0 < 6000 ? requestAnimationFrame(tick) : res(n)); requestAnimationFrame(tick); }));
const { profile } = await cdp.send('Profiler.stop');
console.log('backend', await p.evaluate(() => window.__game.backend()), 'qualità', await p.evaluate(() => window.__game.quality()), 'frame in 6 s:', f0);
const self = new Map(), dt = new Map();
profile.samples.forEach((s, i) => dt.set(s, (dt.get(s) ?? 0) + (profile.timeDeltas[i] ?? 0)));
for (const n of profile.nodes) { const fr = n.callFrame, k = `${fr.functionName || '(anon)'} ${fr.url.split('/').pop().split('?')[0]}:${fr.lineNumber}`; self.set(k, (self.get(k) ?? 0) + (dt.get(n.id) ?? 0)); }
for (const [k, v] of [...self].sort((a, c) => c[1] - a[1]).slice(0, 25)) console.log((v / 1000 / f0).toFixed(2).padStart(6), 'ms/frame', k);
await b.close();
