// Per tests/smoke.spec.ts: l'auto lanciata di traverso alla strada di partenza deve fermarsi contro i palazzi.
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { createCar } from '../src/car';
import { loadTerrain } from '../src/terrain';

export async function crash() {
  const Jolt = await initJolt();
  const world: any = createJoltWorld(Jolt), scene = new THREE.Scene();
  const sp = buildCity(await (await fetch('/data/fardella.json')).json(), scene, world, await loadTerrain());
  const car = createCar(Jolt, world, scene, { ...sp, heading: sp.heading + Math.PI / 2 });
  for (let n = 0; n < 300; ) world.step(1 / 60, (h: number) => { car.step({ gas: 1, brake: 0, steer: 0, handbrake: false, reset: false }, h); n++; });
  car.sync(1);
  return { dist: Math.hypot(car.mesh.position.x - sp.x, car.mesh.position.z - sp.z), speed: Math.abs(car.speed()) };
}
