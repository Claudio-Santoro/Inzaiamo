// node tmp-vista/imgdiff.mjs dirA dirB — per ogni PNG comune: % pixel diversi (>8/255 su un canale) e differenza media
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
const [a, b] = process.argv.slice(2);
const files = readdirSync(a).filter((f) => f.endsWith('.png') && readdirSync(b).includes(f));
const br = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome' });
const p = await br.newPage();
for (const f of files) {
  const r = await p.evaluate(async ([x, y]) => {
    const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const A = await load(x), B = await load(y); let n = 0, s = 0;
    for (let k = 0; k < A.length; k += 4) { const d = Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2])); s += d; if (d > 8) n++; }
    return { pct: (100 * n / (A.length / 4)).toFixed(3), mean: (s / (A.length / 4)).toFixed(3) };
  }, ['data:image/png;base64,' + readFileSync(`${a}/${f}`).toString('base64'), 'data:image/png;base64,' + readFileSync(`${b}/${f}`).toString('base64')]);
  console.log(f.padEnd(30), `${r.pct}% px diversi`, `media ${r.mean}`);
}
await br.close();
