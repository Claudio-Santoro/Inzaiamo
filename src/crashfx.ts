// Effetti di guida e urti, solo grafica (fuori dal passo fisso, non tocca mai il determinismo della fisica):
// - urti: scintille, fumo, scossa camera e crash-cam in rallentatore;
// - guida: fumo gomme e tracce nere d'asfalto (skidmarks) in derapata/frenata, fiammata di scarico in boost,
//   scintille sui piccoli strusciamenti contro i muri. Tutto in InstancedMesh a ring buffer (4 draw call max).
import * as THREE from 'three/webgpu';

const SPARKS = 96, PUFFS = 48, SKIDS = 240;
// Punto d'urto per zona, nel riferimento dell'auto: muso, coda, fianco destro (+x), fianco sinistro.
const AT = [[0, 0, 2.1], [0, 0, -2.1], [0.95, 0, 0], [-0.95, 0, 0]];
const REAR_WHEELS: [number, number, number][] = [[-0.84, -0.68, -1.35], [0.84, -0.68, -1.35]];

export function createCrashFx(scene: THREE.Scene) {
  const spark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.045, 0.38),
    new THREE.MeshBasicMaterial({ color: '#ffb84d' }), SPARKS);
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({ color: '#c8cdd2', roughness: 1, transparent: true, opacity: 0.34, depthWrite: false }), PUFFS);
  const skid = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 1.35).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#141518', transparent: true, opacity: 0.48, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKIDS);
  for (const m of [spark, puff, skid]) { m.frustumCulled = false; m.count = 0; scene.add(m); }

  type P = { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; scale0: number };
  const sparks: P[] = [], puffs: P[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), wPos = new THREE.Vector3(), lastSkid = new THREE.Vector3(1e9, 0, 1e9);
  let trauma = 0, slow = 0, orbit = 0, skidHead = 0, skidCount = 0, smokeAcc = 0, boostAcc = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // niente scossa per chi la chiede

  return {
    /** Urto nella zona `zone` di intensità 0-1, auto con questa posa. */
    hit(zone: number, k: number, car: THREE.Object3D) {
      trauma = Math.min(1, trauma + 0.25 + k * 0.8);
      const at = new THREE.Vector3(...AT[zone]).applyQuaternion(car.quaternion).add(car.position);
      const out = new THREE.Vector3(...AT[zone]).normalize().applyQuaternion(car.quaternion);
      for (let i = 0; i < 12 + k * 42 && sparks.length < SPARKS; i++)
        sparks.push({ p: at.clone(), v: out.clone().multiplyScalar(3 + Math.random() * 6).add(tmp.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(7)), life: 0, max: 0.28 + Math.random() * 0.38, scale0: 1 });
      for (let i = 0; i < 2 + k * 6 && puffs.length < PUFFS; i++)
        puffs.push({ p: at.clone().add(tmp.set(Math.random() - 0.5, 0.2, Math.random() - 0.5)), v: tmp.set(Math.random() - 0.5, 1 + Math.random(), Math.random() - 0.5).clone(), life: 0, max: 1.1 + Math.random() * 0.7, scale0: 0.45 });
    },
    /** Effetti continui di guida (derapata, frenata, boost, strusciamenti leggeri). */
    drive(dt: number, car: THREE.Object3D, speed: number, slip: number, handbrake: boolean, brake: number, boosting: boolean, grounded: boolean, level: (x: number, z: number) => number) {
      const absV = Math.abs(speed);
      const drifting = grounded && absV > 6 && (slip > 3.0 || (handbrake && absV > 8));
      const hardBrake = grounded && absV > 12 && brake > 0.75;
      // Tracce gomme sull'asfalto (ring buffer da 240 segni)
      if (drifting || hardBrake) {
        if (car.position.distanceToSquared(lastSkid) > 0.75 * 0.75) {
          lastSkid.copy(car.position);
          const fwd = tmp.set(0, 0, 1).applyQuaternion(car.quaternion);
          const yaw = Math.atan2(fwd.x, fwd.z);
          q.setFromAxisAngle(up, yaw);
          for (const rw of REAR_WHEELS) {
            wPos.set(rw[0], rw[1], rw[2]).applyQuaternion(car.quaternion).add(car.position);
            wPos.y = level(wPos.x, wPos.z) + 0.035;
            skid.setMatrixAt(skidHead, m4.compose(wPos, q, s.set(1, 1, 1)));
            skidHead = (skidHead + 1) % SKIDS;
            if (skidCount < SKIDS) skidCount++;
          }
          skid.count = skidCount;
          skid.instanceMatrix.needsUpdate = true;
        }
      }
      // Fumo bianco gomme in derapata
      if (drifting) {
        smokeAcc += dt * (12 + Math.min(20, slip * 2));
        while (smokeAcc >= 1) {
          smokeAcc -= 1;
          if (puffs.length >= PUFFS) break;
          const rw = REAR_WHEELS[Math.random() < 0.5 ? 0 : 1];
          wPos.set(rw[0], rw[1] + 0.12, rw[2]).applyQuaternion(car.quaternion).add(car.position);
          puffs.push({
            p: wPos.clone(),
            v: new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4),
            life: 0, max: 0.65 + Math.random() * 0.45, scale0: 0.28,
          });
        }
      } else smokeAcc = 0;
      // Scintille/fiammata dallo scarico + micro-vibrazione camera in boost
      if (boosting && absV > 5) {
        if (!calm) trauma = Math.max(trauma, 0.16);
        boostAcc += dt * 36;
        const back = tmp.set(0, 0, -1).applyQuaternion(car.quaternion);
        while (boostAcc >= 1) {
          boostAcc -= 1;
          if (sparks.length >= SPARKS) break;
          wPos.set((Math.random() < 0.5 ? -0.35 : 0.35), -0.36, -2.15).applyQuaternion(car.quaternion).add(car.position);
          sparks.push({
            p: wPos.clone(),
            v: back.clone().multiplyScalar(8 + Math.random() * 7).add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6)),
            life: 0, max: 0.12 + Math.random() * 0.1, scale0: 1.3,
          });
        }
      } else boostAcc = 0;
    },
    /** Auto appena distrutta: rallentatore e camera in orbita. */
    wreck() { slow = 1.6; orbit = 0; trauma = 1; },
    /** Fattore del tempo di gioco (rallentatore): moltiplica il dt passato alla fisica. */
    timeScale: () => (slow > 0 ? 0.3 : 1),
    /** Ogni frame, dopo la camera d'inseguimento: particelle, scossa, orbita. dt reale. */
    frame(dt: number, camera: THREE.PerspectiveCamera, car: THREE.Object3D, wrecked: boolean) {
      const gdt = dt * (slow > 0 ? 0.3 : 1);
      slow = Math.max(0, slow - dt);
      let n = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]; p.life += gdt;
        if (p.life > p.max) { sparks.splice(i, 1); continue; }
        p.v.y -= 9.8 * gdt; p.p.addScaledVector(p.v, gdt);
        if (p.p.y < 0.02) { p.p.y = 0.02; p.v.y *= -0.3; p.v.multiplyScalar(0.7); }
        q.setFromUnitVectors(z, tmp.copy(p.v).normalize());
        spark.setMatrixAt(n++, m4.compose(p.p, q, s.setScalar((1 - p.life / p.max) * p.scale0)));
      }
      spark.count = n; spark.instanceMatrix.needsUpdate = true;
      n = 0;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.life += gdt;
        if (p.life > p.max) { puffs.splice(i, 1); continue; }
        p.p.addScaledVector(p.v, gdt); p.v.multiplyScalar(1 - gdt);
        const t = p.life / p.max;
        puff.setMatrixAt(n++, m4.compose(p.p, q.identity(), s.setScalar(p.scale0 + t * 2.1 * (1 - t * 0.45))));
      }
      puff.count = n; puff.instanceMatrix.needsUpdate = true;
      // Distrutta: la camera gira lenta attorno all'auto, più larga e più alta.
      if (wrecked) {
        orbit += dt * 0.6;
        camera.position.set(car.position.x + Math.sin(orbit) * 9, car.position.y + 3.5, car.position.z + Math.cos(orbit) * 9);
        camera.lookAt(car.position);
      }
      // Scossa: spostamento casuale ∝ trauma², che decade in ~0,6 s.
      if (trauma > 0 && !calm) {
        const a = trauma * trauma * 0.35;
        camera.position.add(tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(a));
        camera.rotateZ((Math.random() - 0.5) * a * 0.15);
        trauma = Math.max(0, trauma - dt * 1.6);
      }
    },
  };
}
