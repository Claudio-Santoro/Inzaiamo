// Per tests/smoke.spec.ts (ticket 26): a ≥ 60 km/h contro un lampione il palo cade, la salute resta 100 e resetProps lo rialza.
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { createCar } from '../src/car';
import { loadTerrain } from '../src/terrain';

export async function knockLamp() {
  const Jolt = await initJolt();
  const world: any = createJoltWorld(Jolt), scene = new THREE.Scene();
  const data = await (await fetch('/data/fardella.json')).json();
  const salita = new Uint8Array(await (await fetch('/data/salita.bin')).arrayBuffer());
  const city = buildCity(data, scene, world, await loadTerrain(), salita);
  // Sceglie un lampione in piano vicino a Via Fardella con corsia libera da alberi e auto in sosta lungo l'avvicinamento.
  const flat = city.debug.lamps.filter(([, , , y]) => y < 0.3)
    .sort((a, b) => Math.hypot(a[0] - city.x, a[1] - city.z) - Math.hypot(b[0] - city.x, b[1] - city.z));
  const lamp = flat.find(([lx, lz, la]) => {
    const rx = Math.cos(la), rz = -Math.sin(la), tx = Math.sin(la), tz = Math.cos(la);
    const sx = lx + rx * 4 + tx * 24, sz = lz + rz * 4 + tz * 24;
    return [...city.debug.trees, ...city.debug.parked, ...city.debug.vegSolid.map(([x, , z]) => [x, z])].every(([x, z]) => {
      const dx = lx - sx, dz = lz - sz, l2 = dx * dx + dz * dz;
      const k = Math.max(0, Math.min(1, ((x - sx) * dx + (z - sz) * dz) / l2));
      return Math.hypot(sx + dx * k - x, sz + dz * k - z) > 3;
    });
  }) ?? flat[0];
  const [lx, lz, la] = lamp;
  const rx = Math.cos(la), rz = -Math.sin(la), tx = Math.sin(la), tz = Math.cos(la);
  const sx = lx + rx * 4 + tx * 24, sz = lz + rz * 4 + tz * 24;
  const heading = Math.atan2(-(lz - sz), lx - sx);
  const car = createCar(Jolt, world, scene, { x: sx, z: sz, heading, level: city.level });
  car.addBoost(50);

  let hitKmh = 0, afterKmh = 0, hitTick = -1, healthBefore = 100, healthAfter = 100;
  for (let n = 0; n < 240 && (hitTick < 0 || n < hitTick + 5); ) {
    world.step(1 / 60, (h: number) => {
      car.step({ gas: hitTick < 0 ? 1 : 0, brake: hitTick < 0 ? 0 : 1, steer: 0, handbrake: false, reset: false, boost: hitTick < 0 }, h);
      const cp = car.pose(), [cvx, cvz] = car.vel();
      const knocked = city.stepProps(h, cp.x, cp.y, cp.z, cp.yaw, cvx, cvz);
      if (knocked) {
        if (hitTick < 0) { hitTick = n; hitKmh = Math.abs(car.speed()) * 3.6; healthBefore = car.health(); }
        car.knock(0.92 ** knocked);
        if (n === hitTick) afterKmh = Math.hypot(...car.vel()) * 3.6;
      }
      n++;
    });
  }
  healthAfter = car.health();
  const brokenBeforeReset = city.brokenProps();
  city.resetProps();
  const brokenAfterReset = city.brokenProps();
  return { hitTick, hitKmh, afterKmh, brokenBeforeReset, brokenAfterReset, healthBefore, health: healthAfter };
}
