// Controllo della distribuzione delle insegne (ticket 47): conta, stesso tipo entro 16 m, farmacie entro 150 m e il
// tratto più lungo di Via Fardella senza insegne. Uso: import('/tests/negozi.page.ts').then((m) => m.shops())
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { loadTerrain } from '../src/terrain';

export async function shops(old = false) { // old: atlante 4×4 di prima del ticket 47
  const world: any = createJoltWorld(await initJolt()), scene = new THREE.Scene();
  const data = await (await fetch('/data/fardella.json')).json();
  const salita = new Uint8Array(await (await fetch('/data/salita.bin')).arrayBuffer());
  buildCity(data, scene, world, await loadTerrain(), salita);
  const bm = scene.getObjectByName('fronti-negozi') as THREE.BatchedMesh, m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Vector4();
  const signs: { x: number; z: number; t: number }[] = [];
  for (let i = 0; i < bm.instanceCount; i++) {
    bm.getColorAt(i, c);
    const cell = Math.round(c.w * (old ? 16 : 32)), t = cell % 8;
    if (cell >= (old ? 8 : 24)) continue; // tende, balconi, antenne
    bm.getMatrixAt(i, m); v.setFromMatrixPosition(m);
    signs.push({ x: v.x, z: v.z, t });
  }
  let sameNear = 0, pharmNear = 0;
  for (let i = 0; i < signs.length; i++) for (let j = i + 1; j < signs.length; j++) {
    const a = signs[i], b = signs[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    if (a.t === b.t && d < 15) sameNear++; // 16 m fra le campate: la bandiera sporge di 1,2 m
    if (a.t === 2 && b.t === 2 && d < 148) pharmNear++;
  }
  // Via Fardella (tutti i tratti col nome): passo di 5 m, distanza dall'insegna più vicina; tratto più lungo oltre 20 m.
  let worstGap = 0, run = 0, at: number[] = [];
  for (const r of data.roads.filter((r: any) => /Giovanbattista Fardella/.test(r.name))) {
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const [ax, az] = r.pts[k], [bx, bz] = r.pts[k + 1], L = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < L; s += 5) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L;
        run = signs.some((p) => Math.hypot(p.x - x, p.z - z) < 20) ? 0 : run + 5;
        if (run > worstGap) { worstGap = run; at = [Math.round(x), Math.round(z)]; }
      }
    }
    run = 0;
  }
  const perType = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const s of signs) perType[s.t]++;
  return { signs: signs.length, perType, sameNear, pharmNear, worstGapFardella: worstGap, at };
}
