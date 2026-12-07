// node tmp-vista/perf-runs.mjs — ticket 22 bis, fase 1: per i BatchedMesh a riquadri (matrice identità, niente colori)
// quante draw call WebGPU resterebbero unendo i riquadri visibili contigui nel buffer: ordine attuale, a righe, Morton.
// Gira su WebGL2 (stesso insieme di istanze visibili di WebGPU: culling di three o di cullCity, uguale sui due backend).
import { chromium } from '@playwright/test';
const SHOTS = (await import('./perf-shots.mjs')).SHOTS;
const CELLS = { 'strade-salita': 380, 'dettagli-piano': 450, edifici: 600, muretti: 240, 'terreno-rado': 640 };
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.route('**/@vite/client', (route) => route.fulfill({ contentType: 'application/javascript', body: '' }));
p.on('pageerror', (e) => console.error('PAGEERROR:', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5173}/tmp-vista/perf.html?gl=1&q=ultra&frames=1`);
await p.waitForFunction(() => window.__ready, null, { timeout: 300000 });
for (const mood of ['day']) for (const [id, ...s] of SHOTS) {
  await p.evaluate((a) => window.__shot(...a), [...s, mood]);
  const out = await p.evaluate((CELLS) => {
    const res = {};
    window.__scene.traverse((o) => {
      const cs = CELLS[o.name];
      if (!o.isBatchedMesh || !cs) return;
      const n = o._multiDrawCount, ind = o._indirectTexture.image.data, info = o._instanceInfo;
      const cellOf = (gid) => { const c = o.getBoundingSphereAt(gid, { copy(sp) { this.c = sp.center; return this; } }).c; return [Math.floor(c.x / cs) + 64, Math.floor(c.z / cs) + 64]; };
      const morton = ([x, z]) => { let m = 0; for (let k = 0; k < 8; k++) m |= (((x >> k) & 1) << (2 * k)) | (((z >> k) & 1) << (2 * k + 1)); return m; };
      const all = info.map((it, i) => ({ i, g: it.geometryIndex, cell: cellOf(it.geometryIndex) }));
      const rank = (key) => { const r = new Map(); [...all].sort((a, b) => key(a) - key(b) || a.i - b.i).forEach((a, k) => r.set(a.i, k)); return r; };
      const runs = (r) => { const v = [...Array(n)].map((_, k) => r.get(ind[k])).sort((a, b) => a - b); let c = 0; v.forEach((x, k) => { if (k === 0 || x !== v[k - 1] + 1) c++; }); return c; };
      res[o.name] = { ora: n, contigue: runs(rank((a) => a.g)), righe: runs(rank((a) => a.cell[1] * 1000 + a.cell[0])), morton: runs(rank((a) => morton(a.cell))), celle: info.length };
    });
    return res;
  }, CELLS);
  console.log(id.padEnd(20), Object.entries(out).map(([k, v]) => `${k} ${v.ora}→${v.contigue}/${v.righe}/${v.morton} (${v.celle})`).join(' · '));
}
await b.close();
