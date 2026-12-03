// Guida scriptata per scripts/determinismo.mjs (ticket 11): gira nella pagina, servita e trasformata da Vite.
// Niente renderer né requestAnimationFrame: solo moduli veri del gioco a passo fisso.
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { createCar } from '../src/car';

export async function drive() {
  const Jolt = await initJolt();
  const world: any = createJoltWorld(Jolt), scene = new THREE.Scene();
  const data = await (await fetch('/data/fardella.json')).json();
  const car = createCar(Jolt, world, scene, buildCity(data, scene, world));
  // Copione: 0-4 s gas; 4-6 s gas + destra; 6-7 s freno a mano + sinistra; 7-12 s gas + sinistra a metà; 12-14 s freno; 14-20 s gas + destra.
  const at = (s: number): Record<string, number | boolean> => s < 4 ? { gas: 1, steer: 0 } : s < 6 ? { gas: 1, steer: 1 } : s < 7 ? { gas: 0, steer: -1, handbrake: true }
    : s < 12 ? { gas: 1, steer: -0.5 } : s < 14 ? { brake: 1, steer: 0 } : { gas: 1, steer: 1 };
  const pose: number[] = [], tick = { n: 0 };
  while (tick.n < 1200) {
    world.step(1 / 60, (h) => {
      const i = at(tick.n / 60);
      car.step({ gas: 0, brake: 0, steer: 0, handbrake: false, reset: false, ...i }, h);
      tick.n++;
    });
    if (tick.n % 60 === 0) { car.sync(1); const m = car.mesh; pose.push(m.position.x, m.position.y, m.position.z, m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w); }
  }
  // Impronta per secondo (i primi 8 byte di SHA-256 delle pose fino a quel secondo): la prima differenza dice QUANDO divergono.
  const marks: string[] = [];
  for (let s = 1; s <= pose.length / 7; s++) {
    const buf = new Float64Array(pose.slice(0, s * 7)).buffer;
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    marks.push([...d.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(''));
  }
  const m = car.mesh.position;
  return { marks, end: [m.x, m.y, m.z].map((v) => v.toFixed(3)), ua: navigator.userAgent };
}

