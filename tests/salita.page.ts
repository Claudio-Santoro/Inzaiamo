// Salita a Erice: l'auto esce di strada in 8 punti della SP31 (sterzando per 4 s) e non deve mai scendere sotto la
// superficie vera (sezione stradale o terreno). Ritorna lo scarto minimo auto - superficie (metri, ~0,5 sulle ruote).
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { createCar } from '../src/car';
import { loadTerrain } from '../src/terrain';

export async function offRoad() {
  const Jolt = await initJolt(), world: any = createJoltWorld(Jolt), scene = new THREE.Scene();
  const data = await (await fetch('/data/fardella.json')).json();
  const city = buildCity(data, scene, world, await loadTerrain());
  const sp: [number, number][] = data.roads.filter((r: { name: string }) => r.name.includes('Provinciale 31')).flatMap((r: { pts: [number, number][] }) => r.pts);
  let worst = Infinity;
  for (let k = 0; k < 8; k++) {
    const i = Math.floor(((k + 0.5) / 8) * (sp.length - 1)), p = sp[i], q = sp[i + 1];
    const car = createCar(Jolt, world, scene, { x: p[0], z: p[1], heading: Math.atan2(-(q[1] - p[1]), q[0] - p[0]), level: city.level });
    for (let n = 0; n < 240; ) world.step(1 / 60, (h: number) => {
      car.step({ gas: 0.6, brake: 0, steer: k % 2 ? 1 : -1, handbrake: false, reset: false }, h); n++;
      const s = car.pose(); worst = Math.min(worst, s.y - city.level(s.x, s.z));
    });
  }
  return worst;
}
