// Verifica della rete stradale su tutta la città (tests/rete.ts), in node: costruisce la città come nel gioco e
// segnala ogni difetto con le sue coordinate. Deve dare zero.
// Uso: node scripts/verifica-rete.mjs [x0 z0 x1 z1] [--json file] [--salita]
// --salita (npm run salita): riscrive anche public/data/salita.bin, il precalcolo che il gioco legge all'avvio.
import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
// gli import di src/ sono senza estensione (Vite): qui si risolvono verso .ts; immagini e modelli diventano il loro URL
register('data:text/javascript,' + encodeURIComponent(`
import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
export async function resolve(s, c, next) {
  if (/\\.(jpe?g|png|webp|glb)(\\?url)?$/.test(s)) return { url: 'data:text/javascript,export default ' + encodeURIComponent(JSON.stringify(new URL(s.replace('?url', ''), c.parentURL).href)), shortCircuit: true }; // immagini e modelli (Vite: il loro URL)
  if ((s.startsWith('./') || s.startsWith('../')) && !/\\.[cm]?[jt]s$/.test(s)) { const u = new URL(s + '.ts', c.parentURL); if (existsSync(fileURLToPath(u))) return next(u.href, c); }
  return next(s, c);
}
`));
// i modelli GLB (carModel.ts, landmarks.ts) si scaricano con fetch: in node, dal disco
const webFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const h = typeof u === 'string' ? u : u.url ?? String(u); if (!h.startsWith('file:')) return webFetch(u, o); const { readFileSync } = await import('node:fs'); return new Response(readFileSync(new URL(h))); };
globalThis.self ??= globalThis;
globalThis.ProgressEvent ??= class extends Event { constructor(t, o) { super(t); Object.assign(this, o); } };
// le texture (ground.ts, GLTFLoader) si caricano con un <img> o createImageBitmap: in node basta uno stub che risolve subito
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
// getImageData: carModel.ts legge i pixel della texture per trovare i vetri (qui tutti trasparenti, nessun vetro)
const noopCtx = new Proxy({}, { get: (_, k) => (k === 'getImageData' ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}) });
globalThis.document ??= {
  createElementNS: () => ({ addEventListener(ev, fn) { if (ev === 'load') queueMicrotask(fn); }, removeEventListener() {}, style: {} }),
  createElement: () => ({ width: 0, height: 0, getContext: () => noopCtx }),
};
const root = new URL('../', import.meta.url);
const THREE = await import('three/webgpu');
const { makeTerrain } = await import('../src/terrain.ts');
const { buildCity } = await import('../src/city.ts');
const { verifyNet } = await import('../tests/rete.ts');
const args = process.argv.slice(2).filter((a) => a !== '--salita'), save = process.argv.includes('--salita'), ji = args.indexOf('--json'), json = ji >= 0 ? args.splice(ji, 2)[1] : null;
const area = args.length === 4 ? args.map(Number) : undefined;
const meta = JSON.parse(readFileSync(new URL('public/data/dem.json', root), 'utf8')), b = readFileSync(new URL('public/data/dem.bin', root));
const terrain = makeTerrain(meta, new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2));
const data = JSON.parse(readFileSync(new URL('public/data/fardella.json', root), 'utf8'));
const stub = { createStaticBox() {}, createStaticMeshQueued() {}, pumpMeshQueue() {}, createStaticCompound() {}, createHeightfieldChunk() {} };
let t0 = performance.now();
const city = buildCity(data, new THREE.Scene(), stub, terrain);
const tb = performance.now() - t0; t0 = performance.now();
if (save) { writeFileSync(new URL('public/data/salita.bin', root), city.salita); console.log(`public/data/salita.bin: ${(city.salita.length / 1024).toFixed(0)} KB`); }
const r = verifyNet(city.debug, area);
console.log(`città ${(tb / 1000).toFixed(1)} s, verifica ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log('difetti:', r.defects.length, JSON.stringify(r.counts), `(${r.raw} punti)`);
const by = {};
for (const d of r.defects) (by[d.type] ??= []).push(d);
for (const [type, list] of Object.entries(by)) {
  list.sort((a, b) => b.v - a.v);
  console.log(`\n${type} (${list.length}), i peggiori:`);
  for (const d of list.slice(0, 12)) console.log(`  x ${d.x.toFixed(1)} z ${d.z.toFixed(1)} quota ${d.y.toFixed(2)}  scarto ${d.v.toFixed(2)} m  (${d.n} punti)`);
}
if (json) writeFileSync(json, JSON.stringify(r.defects));
process.exit(r.defects.length ? 1 : 0);
