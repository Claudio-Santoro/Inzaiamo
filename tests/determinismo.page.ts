// Guida scriptata per scripts/determinismo.mjs (ticket 11): gira nella pagina, servita e trasformata da Vite.
// Niente renderer né requestAnimationFrame: solo moduli veri del gioco a passo fisso.
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { buildCity } from '../src/city';
import { createCar } from '../src/car';
import { createTraffic } from '../src/traffic';
import { loadTerrain } from '../src/terrain';
import { createRace } from '../src/race';
import { buildRoute, ANELLO_LUNGOMARE } from '../src/route';

export async function drive() {
  const Jolt = await initJolt();
  const world: any = createJoltWorld(Jolt), scene = new THREE.Scene();
  const data = await (await fetch('/data/fardella.json')).json();
  const t0 = performance.now();
  const salita = new Uint8Array(await (await fetch('/data/salita.bin')).arrayBuffer());
  const city = buildCity(data, scene, world, await loadTerrain(), salita); // come in main.ts: rilievo, precalcolo, città, traffico
  // Partenza 40 m prima del portale della gara del Lungomare (ticket 28): al passaggio griglia e countdown (ticket 40).
  const route = buildRoute(data, ANELLO_LUNGOMARE), g = route.gates[0];
  const car = createCar(Jolt, world, scene, { x: g.p[0] - g.dir[0] * 40, z: g.p[1] - g.dir[1] * 40, heading: Math.atan2(-g.dir[1], g.dir[0]), level: city.level });
  const traffic = createTraffic(Jolt, world, scene, data, city.level); // come in main.ts: il traffico entra nella fisica
  const race = createRace(Jolt, world, scene, route, city.level, '', undefined);
  const within = (x: number, z: number) => ([a, b]: number[]) => (a - x) ** 2 + (b - z) ** 2 < 36;
  car.setNearCar((x, z) => (race.rivals().some(within(x, z)) ? 2 : traffic.positions().some(within(x, z)) ? 1 : 0));
  const t1 = performance.now();
  // Copione (dal portale al secondo ~2: griglia, 3 s di countdown frenati, poi via): 0-4 s gas; 4-6 s gas + destra; 6-7 s freno a mano + sinistra; 7-12 s gas + sinistra a metà; 12-14 s freno; 14-20 s gas + destra.
  const at = (s: number): Record<string, number | boolean> => s < 4 ? { gas: 1, steer: 0 } : s < 6 ? { gas: 1, steer: 1 } : s < 7 ? { gas: 0, steer: -1, handbrake: true }
    : s < 12 ? { gas: 1, steer: -0.5 } : s < 14 ? { brake: 1, steer: 0 } : { gas: 1, steer: 1 };
  const pose: number[] = [], tick = { n: 0 };
  while (tick.n < 1200) {
    world.step(1 / 60, (h) => {
      const i = at(tick.n / 60), counting = race.counting() > 0;
      // come main.ts (ticket 40): passato il portale si va in griglia e si resta frenati durante il countdown
      car.step({ gas: 0, brake: 0, steer: 0, handbrake: false, reset: false, ...i, ...(counting ? { gas: 0, brake: 0, steer: 0, handbrake: true } : {}) }, h);
      const cp = car.pose(), [cvx, cvz] = car.vel();
      const knocked = city.stepProps(h, cp.x, cp.y, cp.z, cp.yaw, cvx, cvz);
      if (knocked) car.knock(0.92 ** knocked);
      if (traffic.step(cp, car.speed())) car.addBoost(15);
      const b = race.step(cp, car.speed(), car.boosting(), traffic.moving());
      if (b) { car.addBoost(b); car.forgive(0.7); }
      const g = race.grid();
      if (g) car.place(g.x, g.z, g.yaw);
      tick.n++;
    });
    if (tick.n % 60 === 0) {
      car.sync(1); const m = car.mesh; pose.push(m.position.x, m.position.y, m.position.z, m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w);
      for (const r of race.debug().rivals) pose.push(r.x, r.z); // anche i rivali: 7 + 10 numeri al secondo
    }
  }
  const t2 = performance.now();
  // Impronta per secondo (hash a 64 bit dei byte delle pose fino a quel secondo): la prima differenza dice QUANDO divergono.
  // Niente crypto.subtle: sul telefono la pagina arriva in http dalla rete locale, dove non esiste.
  const marks: string[] = [];
  for (let s = 1; s <= pose.length / 17; s++) marks.push(hash64(new Uint8Array(new Float64Array(pose.slice(0, s * 17)).buffer)));
  const m = car.mesh.position;
  return { marks, end: [m.x, m.y, m.z].map((v) => v.toFixed(3)), rivals: race.debug().rivals.map((r) => `${r.s.toFixed(0)} m ${(r.v * 3.6).toFixed(0)} km/h`), racing: race.busy(), ua: navigator.userAgent, buildMs: t1 - t0, stepMs: (t2 - t1) / 1200 };
}

// FNV-1a su due corsie da 32 bit (offset diversi): basta a distinguere pose diverse, non è crittografico.
function hash64(b: Uint8Array) {
  let h1 = 0x811c9dc5, h2 = 0x050c5d1f;
  for (let i = 0; i < b.length; i++) { h1 = Math.imul(h1 ^ b[i], 0x01000193); h2 = Math.imul(h2 ^ b[i], 0x01000193) ^ (h1 >>> 15); }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

