// Per tests/smoke.spec.ts: la verifica della rete stradale (tests/rete.ts) sulla città costruita come nel gioco.
import * as THREE from 'three/webgpu';
import { buildCity } from '../src/city';
import { loadTerrain } from '../src/terrain';
import { verifyNet } from './rete';

export async function net() {
  const stub: any = { createStaticBox() {}, createStaticMeshQueued() {}, pumpMeshQueue() {}, createStaticCompound() {}, createHeightfieldChunk() {} };
  const city = buildCity(await (await fetch('/data/fardella.json')).json(), new THREE.Scene(), stub, await loadTerrain());
  const r = verifyNet(city.debug as any);
  // il precalcolo che il gioco legge è quello che il codice di oggi calcola da capo?
  const saved = new Uint8Array(await (await fetch('/data/salita.bin')).arrayBuffer()), fresh = city.salita!;
  const stale = saved.length !== fresh.length || saved.some((b, i) => b !== fresh[i]);
  return { stale, total: r.defects.length, counts: r.counts, worst: [...r.defects].sort((a, b) => b.v - a.v).slice(0, 5) };
}
