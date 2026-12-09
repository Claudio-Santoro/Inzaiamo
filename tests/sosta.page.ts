// Per tests/smoke.spec.ts (ticket 45): a ~50 km/h contro un'auto in sosta questa si sposta, il giocatore perde meno
// salute e velocità che contro un muro, e resetProps la rimette al suo posto.
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { createCar } from '../src/car';
import { loadTerrain } from '../src/terrain';

export async function pushParked() {
  const Jolt = await initJolt();
  const world: any = createJoltWorld(Jolt), scene = new THREE.Scene();
  const data = await (await fetch('/data/fardella.json')).json();
  const salita = new Uint8Array(await (await fetch('/data/salita.bin')).arrayBuffer());
  const city = buildCity(data, scene, world, await loadTerrain(), salita);
  // Un'auto in sosta in piano vicino al centro, presa da dietro lungo il suo asse con 30 m liberi da alberi e altre auto.
  const others = [...city.debug.trees, ...city.debug.vegSolid.map(([x, , z]) => [x, z]), ...city.debug.lamps];
  const back = ([x, z, a]: number[], d: number) => [x - Math.sin(a) * d, z - Math.cos(a) * d];
  const target = city.debug.parked.filter(([, , , y]) => y < 0.3)
    .sort((a, b) => Math.hypot(a[0] - city.x, a[1] - city.z) - Math.hypot(b[0] - city.x, b[1] - city.z))
    .find((c) => {
      const [sx, sz] = back(c, 30), [ex, ez] = back(c, 3);
      return [...others, ...city.debug.parked.filter((o) => o !== c)].every(([x, z]) => {
        const dx = ex - sx, dz = ez - sz, k = Math.max(0, Math.min(1, ((x - sx) * dx + (z - sz) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(sx + dx * k - x, sz + dz * k - z) > 2.5;
      }) && city.level(sx, sz) < 0.3;
    })!;
  const [px, pz, pa] = target, [sx, sz] = back(target, 30);
  const car = createCar(Jolt, world, scene, { x: sx, z: sz, heading: Math.atan2(-Math.cos(pa), Math.sin(pa)), level: city.level });

  let hitKmh = 0, afterKmh = 0, hit = -1, maxDv = 0, moved = 0;
  for (let n = 0; n < 400 && (hit < 0 || n < hit + 120); ) {
    world.step(1 / 60, (h: number) => {
      const kmh = Math.abs(car.speed()) * 3.6;
      car.step({ gas: hit < 0 && kmh < 50 ? 1 : 0, brake: 0, steer: 0, handbrake: false, reset: false }, h);
      const cp = car.pose(), [cvx, cvz] = car.vel();
      city.stepProps(h, cp.x, cp.y, cp.z, cp.yaw, cvx, cvz);
      if (car.impact() > 2 && hit < 0) { hit = n; hitKmh = kmh; }
      if (hit >= 0) maxDv = Math.max(maxDv, car.impact());
      if (n === hit + 3) afterKmh = Math.hypot(...car.vel()) * 3.6;
      n++;
    });
  }
  const health = car.health(), movedCars = city.movedCars();
  // quanto si è spostata l'auto colpita: la sua istanza segue il corpo
  const bm = scene.getObjectByName('auto-sosta') as THREE.BatchedMesh, mm = new THREE.Matrix4(), v = new THREE.Vector3();
  for (let i = 0; i < bm.instanceCount; i++) {
    bm.getMatrixAt(i, mm); v.setFromMatrixPosition(mm);
    if (Math.hypot(v.x - px, v.z - pz) < 0.5) continue; // ancora al posto
    if (Math.hypot(v.x - px, v.z - pz) < 15) moved = Math.max(moved, Math.hypot(v.x - px, v.z - pz));
  }
  city.resetProps();
  let back0 = 0;
  for (let i = 0; i < bm.instanceCount; i++) { bm.getMatrixAt(i, mm); v.setFromMatrixPosition(mm); if (Math.hypot(v.x - px, v.z - pz) < 0.05) back0++; }
  return { hit, hitKmh, afterKmh, maxDv, health, movedCars, moved, movedAfterReset: city.movedCars(), backInPlace: back0 };
}
