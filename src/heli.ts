// Easter egg della Caserma Giannettino (ticket 48): un elicottero low poly originale (nessun marchio né insegna), che si
// pilota in guida libera con gli stessi comandi dell'auto, quindi già rimappabili e su touch:
// gas/freno = avanti/indietro, sterzo = virata, boost = sali, freno a mano = scendi.
// Volo arcade a passo fisso (dentro world.step), senza corpo Jolt: un raggio verso il basso trova tetti e terreno.
// ponytail: niente urti laterali coi palazzi (si passa attraverso); un raggio in avanti se l'utente lo chiede.
import * as THREE from 'three/webgpu';
import type { Input } from './input';

const VMAX = 42, CLIMB = 9, YAW_RATE = 1.3, CEIL = 950, SKID = 0.15;

function model() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardNodeMaterial({ color: '#4d5a3c', roughness: 0.6, metalness: 0.2, flatShading: true });
  const dark = new THREE.MeshStandardNodeMaterial({ color: '#23262a', roughness: 0.7, metalness: 0.3, flatShading: true });
  const glass = new THREE.MeshStandardNodeMaterial({ color: '#16222c', roughness: 0.1, metalness: 0.6 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o;
  };
  // fusoliera: capsula schiacciata, muso verso +z
  const cab = add(new THREE.SphereGeometry(1, 10, 8), body, 0, 1.55, 0.3); cab.scale.set(1.15, 1.05, 2.1);
  const win = add(new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), glass, 0, 1.7, 1.15);
  win.scale.set(1.0, 0.85, 1.2); win.rotation.x = Math.PI / 2.6;
  const boom = add(new THREE.CylinderGeometry(0.16, 0.32, 5.2, 6), body, 0, 1.9, -3.9); boom.rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(0.12, 1.3, 0.8), body, 0, 2.4, -6.3);                      // deriva
  add(new THREE.BoxGeometry(1.6, 0.08, 0.5), body, 0, 1.95, -5.6);                     // piano orizzontale
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 6), dark, 0, 2.75, 0.2);              // albero
  for (const s of [-1, 1]) {                                                            // pattini
    add(new THREE.BoxGeometry(0.1, 0.1, 3.6), dark, s * 1.05, SKID, 0.3);
    for (const z of [-0.5, 1.1]) { const l = add(new THREE.BoxGeometry(0.08, 0.75, 0.08), dark, s * 0.95, 0.5, z); l.rotation.z = s * 0.25; }
  }
  const rotor = new THREE.Group(); rotor.position.set(0, 3.0, 0.2); g.add(rotor);
  for (const a of [0, Math.PI / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.05, 0.32), dark); b.rotation.y = a; b.castShadow = true; rotor.add(b);
  }
  const tail = new THREE.Group(); tail.position.set(0.2, 2.4, -6.3); g.add(tail);
  tail.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.6, 0.18), dark));
  g.name = 'elicottero';
  return { g, rotor, tail };
}

export function createHeli(scene: THREE.Scene, world: any, level: (x: number, z: number) => number, pad: { x: number; z: number; yaw: number },
  bounds: { x0: number; x1: number; z0: number; z1: number }) {
  const { g: mesh, rotor, tail } = model();
  scene.add(mesh);
  let on = false, x = 0, y = 0, z = 0, yaw = 0, vf = 0, vy = 0, turn = 0, spin = 0;
  const prev = { x: 0, y: 0, z: 0, yaw: 0 };
  /** Suolo sotto (tetti compresi), dove poggiano i pattini. */
  const floor = (px: number, pz: number, py: number) => {
    const hit = world.castRay?.({ x: px, y: py + 1.5, z: pz }, { x: 0, y: -1, z: 0 }, Math.min(1000, py + 200));
    return Math.max(level(px, pz), hit ? hit.point.y : -1e9);
  };
  const park = () => { x = pad.x; z = pad.z; yaw = pad.yaw; y = level(x, z); vf = vy = turn = 0; Object.assign(prev, { x, y, z, yaw }); };
  park();
  const sync = (a: number) => {
    const ly = prev.yaw + Math.atan2(Math.sin(yaw - prev.yaw), Math.cos(yaw - prev.yaw)) * a;
    mesh.position.set(prev.x + (x - prev.x) * a, prev.y + (y - prev.y) * a, prev.z + (z - prev.z) * a);
    mesh.rotation.set(vf / VMAX * 0.22, ly, -turn * 0.28, 'YXZ'); // muso giù andando avanti, inclinato in virata
  };
  sync(1);
  return {
    mesh,
    on: () => on,
    board() { on = true; vf = vy = turn = 0; },
    /** Fine del volo: l'elicottero torna sulla piazzola della caserma. */
    leave() { on = false; park(); sync(1); },
    pose: () => ({ x, y, z, yaw }),
    speed: () => vf,
    step(inp: Input, h: number) {
      Object.assign(prev, { x, y, z, yaw });
      if (!on) return;
      const k = 1 - Math.exp(-h * 1.6);
      vf += ((inp.gas - inp.brake) * VMAX * (inp.gas ? 1 : 0.4) - vf) * k;
      vy += (((inp.boost ? 1 : 0) - (inp.handbrake ? 1 : 0)) * CLIMB - vy) * (1 - Math.exp(-h * 3));
      turn += (inp.steer - turn) * (1 - Math.exp(-h * 4));
      yaw -= turn * YAW_RATE * h;
      x = Math.min(bounds.x1, Math.max(bounds.x0, x + Math.sin(yaw) * vf * h));
      z = Math.min(bounds.z1, Math.max(bounds.z0, z + Math.cos(yaw) * vf * h));
      const f = floor(x, z, y);
      y = Math.min(CEIL, Math.max(f, y + vy * h));
      if (y <= f + 0.01 && vy < 0) vy = 0; // posato: pattini sul tetto o sul terreno
    },
    sync(a: number, dt: number) {
      sync(a);
      spin += dt * (on ? 28 : 0);
      rotor.rotation.y = spin; tail.rotation.x = spin * 1.7;
    },
  };
}
