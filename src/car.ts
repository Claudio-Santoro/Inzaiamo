// L'auto: veicolo Jolt (kit jolt-driving in src/physics/, invariato) + aiuti arcade tarati per guidare
// come l'auto Rapier che preferiva l'utente (ticket wayfinder 01). Avanti = +Z locale, sterzo +1 = destra.
import * as THREE from 'three/webgpu';
import { WheeledVehicle } from './physics/jolt-vehicle.js';
import type { Input } from './input';
import { SEA_Y } from './city';

// Auto: 1200 kg, 4WD (con le gomme di Jolt la sola trazione posteriore pattina), ~62 m/s di punta.
// Velocità massima = maxRPM·2π/60 / (gearRatio·3.42) · wheelRadius. 0-100 in 3,6 s.
export const TUNE = {
  halfExtents: [0.95, 0.5, 2.1], bodyLift: 0.15, comDrop: 0.35, mass: 1200,
  wheelRadius: 0.36, wheelWidth: 0.26, halfTrack: 0.85, halfWheelbase: 1.35, mountY: 0, restHeight: 0.75,
  suspRest: 0.4, engineTorque: 2000, maxRPM: 7000, gearRatio: 1.25, reverseRatio: -2.5,
  maxBrakeTorque: 3500, differentials: [[0, 1, 0.5], [2, 3, 0.5]], topSpeed: 62,
  // Freno a mano che fa derapare invece di frenare (il kit di serie: 24000 Nm e 12 m/s² di decelerazione).
  maxHandBrakeTorque: 1500, handbrakeDecel: 1,
};

// Aiuti arcade, tarati misurando (vedi ticket 01): sterzata entro il 5% dalla vecchia auto Rapier,
// derapata col freno a mano a 60 km/h ≈ 47° di traverso, 88° di rotazione, esce a 39 km/h, niente testacoda.
//   yaw: quanto della differenza di rotazione si corregge a ogni passo (0 = spento)
//   aMax: tetto di accelerazione laterale (m/s²): quanto stringe la curva ad alta velocità
//   grip: quanto la velocità viene ruotata verso il muso a ogni passo (l'auto va dove punta)
//   drift / driftGrip / driftDecel: col freno a mano, rotazione (×), aderenza residua, velocità persa al massimo (m/s²)
//   steerLow / steerHigh / L: angolo di sterzo da fermo e a velocità massima (rad), passo (m)
export const ASSIST = { yaw: 0.25, aMax: 48, grip: 0.25, drift: 0.85, driftGrip: 0.03, driftDecel: 3, steerLow: 0.5, steerHigh: 0.16, L: 2.7 };

export function createCar(Jolt: any, world: any, scene: THREE.Scene, spawn: { x: number; z: number; heading: number }) {
  const heightAt = () => 0; // Trapani è piatta
  // heading della città: avanti = (cos h, -sin h) sul piano XZ; yaw di Jolt: 0 = +Z → atan2(dx, dz).
  const yaw = Math.atan2(Math.cos(spawn.heading), -Math.sin(spawn.heading));
  const car = new WheeledVehicle(world, { ...TUNE, spawn: { x: spawn.x, z: spawn.z }, yaw, heightAt });
  // Contatto delle ruote a raggio invece della sfera del kit: con la sfera, sugli spigoli del cordolo l'auto rollava
  // fino a 61°; col raggio 4-7°. Sul piano la guida misurata è identica (ticket 12).
  const up = new Jolt.Vec3(0, 1, 0);
  car.constraint.SetVehicleCollisionTester(new Jolt.VehicleCollisionTesterRay(world.layers.MOVING, up, (80 * Math.PI) / 180));
  Jolt.destroy(up);
  const env: any = { heightAt, surfaceAt: () => 'asphalt', groundContact: true, wetness: 0 };
  // Mare: sotto il livello della terraferma si è in acqua (il kit fa galleggiare e frena); dopo SPLASH passi si
  // riparte da dove si era in strada almeno un secondo prima, fermi e dritti. Tutto in passi fissi: deterministico.
  const SPLASH = 90, sea = () => SEA_Y;
  let wet = 0, tick = 0;
  const safe: { x: number; z: number; yaw: number }[] = [];
  const bi = world.bodyInterface, id = car.bodyId, sv = new Jolt.Vec3(0, 0, 0);
  let driftSpeed = 0; // velocità da mantenere durante la derapata (0 = non in derapata)

  function assist(i: Input, h: number) {
    const a = ASSIST, v = car.fwdSpeed as number;
    if (Math.abs(v) < 1 || car.airborne) return;
    const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
    const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1; // muso sul piano

    // Sterzata: la rotazione tende a quella "da binario" (v·tan δ / L), con un tetto di aderenza laterale.
    const k = Math.min(1, Math.abs(v) / TUNE.topSpeed);
    const delta = car._steer * (a.steerLow + (a.steerHigh - a.steerLow) * k);
    const cap = (a.aMax * (i.handbrake ? a.drift : 1)) / Math.abs(v);
    const w = Math.max(-cap, Math.min(cap, (v * Math.tan(delta)) / a.L));
    const av = bi.GetAngularVelocity(id), wy = av.GetY();
    sv.Set(av.GetX(), wy + (-w - wy) * a.yaw, av.GetZ()); // destra = rotazione oraria vista dall'alto = -Y
    bi.SetAngularVelocity(id, sv);

    // Aderenza: ruota la velocità verso il muso conservandone il modulo; in derapata quasi niente aderenza,
    // e la velocità cala al massimo di driftDecel m/s² (l'auto scivola invece di frenare sul fianco).
    const grip = i.handbrake ? a.driftGrip : a.grip;
    const lv = bi.GetLinearVelocity(id), vx = lv.GetX(), vz = lv.GetZ();
    const nx = fx / fl, nz = fz / fl, sp = Math.hypot(vx, vz), dir = Math.sign(vx * nx + vz * nz) || 1;
    const tx = vx + (dir * nx * sp - vx) * grip, tz = vz + (dir * nz * sp - vz) * grip, tl = Math.hypot(tx, tz) || 1;
    driftSpeed = i.handbrake ? Math.max(sp, (driftSpeed || sp) - a.driftDecel * h) : 0;
    const out = i.handbrake ? driftSpeed : sp;
    sv.Set((tx / tl) * out, lv.GetY(), (tz / tl) * out);
    bi.SetLinearVelocity(id, sv);
  }

  // Mesh segnaposto: scocca + abitacolo; le ruote stanno nella scena (il kit ne scrive la posa nel mondo).
  const mesh = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 4.2), new THREE.MeshStandardMaterial({ color: '#d4141c', metalness: 0.6, roughness: 0.3 }));
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 2.0), new THREE.MeshStandardMaterial({ color: '#16191f', metalness: 0.8, roughness: 0.15 }));
  cabin.position.set(0, 0.67, -0.3);
  mesh.add(shell, cabin);
  const wheelGeo = new THREE.CylinderGeometry(TUNE.wheelRadius, TUNE.wheelRadius, TUNE.wheelWidth, 20).rotateZ(Math.PI / 2); // asse lungo X
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.7 });
  const wheels = [0, 1, 2, 3].map(() => new THREE.Mesh(wheelGeo, wheelMat));
  scene.add(mesh, ...wheels);
  [mesh, ...wheels].forEach((o) => o.traverse((c) => (c.castShadow = true)));

  return {
    mesh,
    speed: () => car.fwdSpeed as number,
    /** Un passo di fisica (dentro world.step). */
    step(input: Input, h: number) {
      if (input.reset) car.flip();
      const p = car.body.GetPosition(), y = p.GetY();
      if (y < 0) wet ||= 1; // il centro dell'auto sotto il suolo: in acqua, e ci resta fino alla ripartenza
      env.waterLevelAt = wet ? sea : undefined;
      env.heightAt = wet ? () => -50 : heightAt; // niente rete del kit che la rimetterebbe sul pelo dell'acqua
      if (wet && ++wet > SPLASH) {
        const s = safe[0] ?? { x: p.GetX(), z: p.GetZ(), yaw: 0 };
        car.reset({ x: s.x, z: s.z }, s.yaw);
        wet = 0; driftSpeed = 0; safe.length = 0; env.waterLevelAt = undefined; env.heightAt = heightAt;
        return;
      }
      if (++tick % 60 === 0 && !wet && !car.airborne) { // un punto sicuro al secondo, gli ultimi due
        const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
        safe.push({ x: p.GetX(), z: p.GetZ(), yaw: Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy)) });
        if (safe.length > 2) safe.shift();
      }
      car.update(h, { throttle: input.gas, brake: input.brake, steer: input.steer, handbrake: input.handbrake }, env);
      assist(input, h);
    },
    /** Ogni frame: posa interpolata tra gli ultimi due passi (alpha da world.step). */
    sync(alpha: number) { car.applyPoseTo(mesh, wheels, alpha); },
  };
}
