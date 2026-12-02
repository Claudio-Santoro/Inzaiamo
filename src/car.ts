// L'auto: veicolo raycast di Rapier + forze arcade stile Burnout. Tutta la fisica dell'auto vive SOLO qui
// (se il prototipo Jolt vince, si riscrive questo file e basta). Avanti = +X locale, destra = +Z locale.
import * as THREE from 'three/webgpu';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import type { Input } from './input';

// Manopole di guida: tutte qui, da tarare a mano (skill game-feel).
export const TUNE = {
  mass: 1200, engine: 5200, brake: 45, reverse: 2400, topSpeed: 62, // m/s ≈ 223 km/h
  steerLow: 0.55, steerHigh: 0.16, steerRate: 7, // rad a bassa e alta velocità, prontezza dello sterzo
  grip: 6, gripHandbrake: 1.1, downforce: 1.6, // frictionSlip normale / ruote dietro col freno a mano
};

const WHEELS: [number, number][] = [[1.35, -0.85], [1.35, 0.85], [-1.3, -0.85], [-1.3, 0.85]]; // [avanti, lato]; 0,1 = davanti
const RADIUS = 0.36, REST = 0.32;

export function createCar(world: RAPIER_T.World, R: typeof RAPIER_T, scene: THREE.Scene, spawn: { x: number; z: number; heading: number }) {
  const q0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spawn.heading);
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(spawn.x, 0.85, spawn.z).setRotation(q0)
    .setLinearDamping(0.05).setAngularDamping(0.8).setCanSleep(false));
  // Baricentro basso = l'auto non si ribalta a ogni curva (arcade, non simulazione).
  const m = TUNE.mass, [hx, hy, hz] = [2.1, 0.4, 0.95];
  world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setMassProperties(m, { x: 0, y: -0.45, z: 0 },
    { x: (m / 3) * (hy * hy + hz * hz), y: (m / 3) * (hx * hx + hz * hz), z: (m / 3) * (hx * hx + hy * hy) },
    { x: 0, y: 0, z: 0, w: 1 }).setFriction(0.3).setRestitution(0.1), body);

  const v = world.createVehicleController(body);
  WHEELS.forEach(([fx, sz]) => {
    v.addWheel({ x: fx, y: -0.15, z: sz }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, REST, RADIUS);
    const i = v.numWheels() - 1;
    v.setWheelSuspensionStiffness(i, 28);
    v.setWheelSuspensionCompression(i, 2.4);
    v.setWheelSuspensionRelaxation(i, 3.2);
    v.setWheelMaxSuspensionTravel(i, 0.25);
    v.setWheelFrictionSlip(i, TUNE.grip);
  });

  // Mesh segnaposto: scocca + abitacolo + 4 ruote (i modelli veri sono un ticket della mappa).
  const mesh = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: '#d4141c', metalness: 0.6, roughness: 0.3 });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), paint);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 1.7), new THREE.MeshStandardMaterial({ color: '#16191f', metalness: 0.8, roughness: 0.15 }));
  cabin.position.set(-0.3, hy + 0.27, 0);
  mesh.add(shell, cabin);
  const wheelGeo = new THREE.CylinderGeometry(RADIUS, RADIUS, 0.3, 20).rotateX(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.7 });
  const wheels = WHEELS.map(() => mesh.add(new THREE.Mesh(wheelGeo, wheelMat)) && mesh.children.at(-1)!);
  mesh.traverse((o) => (o.castShadow = true));
  scene.add(mesh);

  // Stato per l'interpolazione: la fisica va a 60 Hz fissi, il rendering alla frequenza dello schermo.
  const prevP = new THREE.Vector3(), curP = new THREE.Vector3(), prevQ = new THREE.Quaternion(), curQ = new THREE.Quaternion();
  const snap = () => { prevP.copy(curP); prevQ.copy(curQ); curP.copy(body.translation() as THREE.Vector3Like); curQ.copy(body.rotation() as THREE.QuaternionLike); };
  snap(); snap();
  let steer = 0;
  const up = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

  return {
    mesh,
    speed: () => v.currentVehicleSpeed(),
    /** Un tick di fisica: chiamare PRIMA di world.step(). */
    step(input: Input, dt: number) {
      if (input.reset) {
        const t = body.translation();
        const yaw = new THREE.Euler().setFromQuaternion(curQ, 'YXZ').y;
        body.setTranslation({ x: t.x, y: 1.2, z: t.z }, true);
        body.setRotation(tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      const speed = v.currentVehicleSpeed();
      const k = Math.min(1, Math.abs(speed) / TUNE.topSpeed);
      const target = -input.steer * THREE.MathUtils.lerp(TUNE.steerLow, TUNE.steerHigh, k); // Rapier: angolo + = sinistra
      steer += (target - steer) * Math.min(1, dt * TUNE.steerRate);
      v.setWheelSteering(0, steer);
      v.setWheelSteering(1, steer);

      const reversing = input.brake > 0 && speed < 1;
      const force = reversing ? -TUNE.reverse * input.brake : speed < TUNE.topSpeed ? TUNE.engine * input.gas : 0;
      const brake = reversing ? 0 : TUNE.brake * input.brake;
      for (let i = 0; i < 4; i++) {
        v.setWheelEngineForce(i, i >= 2 ? force : 0); // trazione posteriore: derapate facili
        v.setWheelBrake(i, brake + (i >= 2 && input.handbrake ? TUNE.brake * 0.6 : 0));
        v.setWheelFrictionSlip(i, i >= 2 && input.handbrake ? TUNE.gripHandbrake : TUNE.grip);
      }
      v.updateVehicle(dt);
      // Deportanza arcade: più vai veloce, più l'auto sta incollata a terra.
      up.set(0, 1, 0).applyQuaternion(curQ);
      body.applyImpulse({ x: -up.x * TUNE.downforce * speed * speed * dt, y: -up.y * TUNE.downforce * speed * speed * dt, z: -up.z * TUNE.downforce * speed * speed * dt }, true);
    },
    /** Dopo world.step(): salva lo stato fisico. */
    afterStep: snap,
    /** Ogni frame: posa interpolata tra gli ultimi due tick (alpha 0..1). */
    sync(alpha: number) {
      mesh.position.lerpVectors(prevP, curP, alpha);
      mesh.quaternion.slerpQuaternions(prevQ, curQ, alpha);
      wheels.forEach((w, i) => {
        const [fx, sz] = WHEELS[i];
        w.position.set(fx, -0.15 - (v.wheelSuspensionLength(i) ?? REST), sz);
        w.rotation.set(0, v.wheelSteering(i) ?? 0, -(v.wheelRotation(i) ?? 0), 'YXZ');
      });
    },
  };
}
