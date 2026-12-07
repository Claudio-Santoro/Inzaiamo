// node tmp-vista/veg-stats.mjs — conteggi della vegetazione (Milestone 4) dalla città completa
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome' });
const p = await b.newPage();
await p.goto('http://localhost:5173/fonts/OFL-Saira.txt');
console.log(await p.evaluate(`(async () => {
  const { Scene } = await import('/node_modules/three/build/three.webgpu.js');
  const [{ buildCity }, { loadTerrain }] = await Promise.all([import('/src/city.ts'), import('/src/terrain.ts')]);
  const data = await (await fetch('/data/fardella.json')).json();
  const salita = new Uint8Array(await (await fetch('/data/salita.bin')).arrayBuffer());
  const w = { createStaticBox() {}, createStaticMeshQueued() {}, pumpMeshQueue() {}, createStaticCompound() {}, createHeightfieldChunk() {} };
  const c = buildCity(data, new Scene(), w, await loadTerrain(), salita);
  return JSON.stringify({ ...c.debug.vegStats, solid: c.debug.vegSolid.length });
})()`));
await b.close();
