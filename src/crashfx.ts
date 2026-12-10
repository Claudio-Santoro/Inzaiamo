// Effetti di guida e danni (ticket 05), solo grafica (fuori dal passo fisso, non tocca mai il determinismo):
// - urti: scintille, fumo a colori per istanza (gomme bianco, motore danneggiato grigio, salute critica/schianto nero);
// - pezzi staccabili: paraurti, cofano, specchietti e pannelli in 1 solo InstancedMesh (rimbalzano e spariscono in ~5 s);
// - rallentatore schianto: replay delle pose registrate degli ultimi ~1,6 s mentre la fisica continua (compatibile multiplayer);
// - guida: tracce nere d'asfalto (skidmarks), fumo gomme e fiammata boost. Tutto in 4 InstancedMesh max.
import * as THREE from 'three/webgpu';

const SPARKS = 96, PUFFS = 64, SKIDS = 240, DEBRIS = 24, SHARDS = 72;
const POSE_CAP = 110; // ~1,8 s di pose registrate per il replay al rallentatore
// Punto d'urto per zona, nel riferimento dell'auto: muso, coda, fianco destro (+x), fianco sinistro, tetto.
const AT: [number, number, number][] = [[0, 0, 2.1], [0, 0, -2.1], [0.95, 0, 0], [-0.95, 0, 0], [0, 0.72, -0.1]];
const REAR_WHEELS: [number, number, number][] = [[-0.84, -0.68, -1.35], [0.84, -0.68, -1.35]];

// Dimensioni dei pezzi staccabili (m): [sx, sy, sz] + offset locale [x, y, z] + usa vernice auto?
type PartSpec = { scale: [number, number, number]; off: [number, number, number]; painted: boolean };
const ZONE_PARTS: PartSpec[][] = [
  [ // muso: paraurti anteriore, cofano, frammento mascherina
    { scale: [1.56, 0.22, 0.24], off: [0, -0.26, 2.08], painted: false },
    { scale: [1.32, 0.07, 1.05], off: [0, 0.28, 1.35], painted: true },
    { scale: [0.58, 0.14, 0.12], off: [0.25, -0.05, 2.12], painted: false },
  ],
  [ // coda: paraurti posteriore, portellone
    { scale: [1.54, 0.22, 0.24], off: [0, -0.24, -2.08], painted: false },
    { scale: [1.18, 0.08, 0.72], off: [0, 0.22, -1.85], painted: true },
  ],
  [ // fianco destro: specchietto, modanatura/pannello
    { scale: [0.22, 0.13, 0.16], off: [0.98, 0.36, 0.55], painted: true },
    { scale: [0.09, 0.32, 0.92], off: [0.94, -0.06, 0.05], painted: true },
  ],
  [ // fianco sinistro: specchietto, modanatura/pannello
    { scale: [0.22, 0.13, 0.16], off: [-0.98, 0.36, 0.55], painted: true },
    { scale: [0.09, 0.32, 0.92], off: [-0.94, -0.06, 0.05], painted: true },
  ],
  [ // tetto: frammento pannello
    { scale: [0.75, 0.06, 0.65], off: [0, 0.75, -0.15], painted: true },
  ],
];

/** Ticket 39: altre pose da rivedere nel replay dello schianto (traffico, rivali, auto in sosta), registrate insieme
 *  all'auto: senza, al rallentatore l'auto tornava indietro di mezzo secondo e le auto urtate erano già altrove. */
export type ReplayTrack = { size: number; read(out: Float32Array): void; write(a: Float32Array, b: Float32Array, k: number): void; end?(): void };
/** Le matrici di un'InstancedMesh (il suo sync le riscrive a ogni frame, quindi niente `end`). */
export function instancedTrack(im: THREE.InstancedMesh): ReplayTrack {
  const arr = im.instanceMatrix.array as Float32Array;
  return {
    size: arr.length,
    read: (o) => o.set(arr),
    write(a, b, k) { for (let i = 0; i < arr.length; i++) arr[i] = a[i] + (b[i] - a[i]) * k; im.instanceMatrix.needsUpdate = true; },
  };
}
type PoseSnap = {
  o: Float32Array[]; // una per ReplayTrack
  t: number;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  wp: THREE.Vector3[];
  wq: THREE.Quaternion[];
};

export function createCrashFx(scene: THREE.Scene) {
  const spark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.045, 0.38),
    new THREE.MeshBasicMaterial({ color: '#ffb84d' }), SPARKS);
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.42, depthWrite: false }), PUFFS);
  const skid = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 1.35).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#141518', transparent: true, opacity: 0.48, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKIDS);
  const debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.35 }), DEBRIS);
  const shardGeo = new THREE.OctahedronGeometry(0.055, 0);
  shardGeo.scale(1.65, 0.24, 1.15); // schegge sottili e appuntite di vetro temperato
  const shardMesh = new THREE.InstancedMesh(shardGeo,
    new THREE.MeshStandardMaterial({ color: '#e2f5ff', roughness: 0.08, metalness: 0.72, transparent: true, opacity: 0.84 }), SHARDS);
  for (const m of [spark, puff, skid, debrisMesh, shardMesh]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  debrisMesh.castShadow = true;

  type P = { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; scale0: number; col: number };
  type Deb = {
    p: THREE.Vector3; v: THREE.Vector3;
    q: THREE.Quaternion; w: THREE.Vector3;
    sc: THREE.Vector3; col: number;
    life: number; max: number;
  };
  type Shard = { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; sc: number; life: number; max: number };
  const sparks: P[] = [], puffs: P[] = [], debris: Deb[] = [], shards: Shard[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), s = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), wPos = new THREE.Vector3();
  const lastSkid = new THREE.Vector3(1e9, 0, 1e9), col = new THREE.Color();

  // Ring buffer pose per il replay rallentatore (Q5: la fisica continua, si rivedono le pose registrate).
  const tracks: ReplayTrack[] = [];
  const ring: PoseSnap[] = Array.from({ length: POSE_CAP }, () => ({
    o: [], t: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(),
    wp: [0, 1, 2, 3].map(() => new THREE.Vector3()),
    wq: [0, 1, 2, 3].map(() => new THREE.Quaternion()),
  }));
  let ringHead = 0, ringCount = 0, clock = 0;
  let replayOn = false, replayT = 0, replayEndT = 0;

  let trauma = 0, orbit = 0, skidHead = 0, skidCount = 0, smokeAcc = 0, boostAcc = 0, engSmokeAcc = 0;
  let partCursor = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // niente scossa per chi la chiede

  const spawnDebris = (worldPos: THREE.Vector3, worldQuat: THREE.Quaternion, vel: THREE.Vector3, scale: [number, number, number], hex: number) => {
    if (debris.length >= DEBRIS) debris.shift();
    debris.push({
      p: worldPos.clone(),
      v: vel.clone(),
      q: worldQuat.clone(),
      w: new THREE.Vector3((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11),
      sc: new THREE.Vector3(scale[0], scale[1], scale[2]),
      col: hex,
      life: 0,
      max: 4.2 + Math.random() * 1.4,
    });
  };

  const shedFromCar = (zone: number, k: number, car: THREE.Object3D, paintHex: string, carVel?: [number, number]) => {
    const list = ZONE_PARTS[zone] ?? ZONE_PARTS[0];
    const spec = list[partCursor++ % list.length];
    const p = new THREE.Vector3(...spec.off).applyQuaternion(car.quaternion).add(car.position);
    const out = new THREE.Vector3(...(AT[zone] ?? AT[0])).normalize().applyQuaternion(car.quaternion);
    const v = out.multiplyScalar(3.5 + k * 7.5 + Math.random() * 3.5);
    v.y += 2.6 + k * 4.0 + Math.random() * 2.2;
    if (carVel) { v.x += carVel[0] * 0.55; v.z += carVel[1] * 0.55; }
    v.x += (Math.random() - 0.5) * 3.5; v.z += (Math.random() - 0.5) * 3.5;
    const hex = spec.painted ? new THREE.Color(paintHex).getHex() : 0x22252b;
    spawnDebris(p, car.quaternion, v, spec.scale, hex);
  };

  return {
    /** Registra la posa visiva corrente (auto + 4 ruote) per il replay al rallentatore in caso di schianto. */
    recordPose(car: THREE.Object3D, wheels: THREE.Object3D[], dt: number) {
      if (dt <= 0) return;
      clock += dt;
      const slot = ring[ringHead];
      slot.t = clock;
      slot.p.copy(car.position);
      slot.q.copy(car.quaternion);
      for (let i = 0; i < 4 && i < wheels.length; i++) {
        slot.wp[i].copy(wheels[i].position);
        slot.wq[i].copy(wheels[i].quaternion);
      }
      tracks.forEach((tr, j) => tr.read(slot.o[j]));
      ringHead = (ringHead + 1) % POSE_CAP;
      if (ringCount < POSE_CAP) ringCount++;
    },
    /** Registra anche queste pose e le rimette durante il replay. */
    addTrack(tr: ReplayTrack) { tracks.push(tr); for (const s of ring) s.o.push(new Float32Array(tr.size)); },

    /** Urto nella zona `zone` (0..4) di intensità 0-1, auto con questa posa. */
    hit(zone: number, k: number, car: THREE.Object3D, paintHex = '#4ab89a', carVel?: [number, number]) {
      trauma = Math.min(1, trauma + 0.25 + k * 0.8);
      const zAt = AT[zone] ?? AT[0];
      const at = new THREE.Vector3(...zAt).applyQuaternion(car.quaternion).add(car.position);
      const out = new THREE.Vector3(...zAt).normalize().applyQuaternion(car.quaternion);
      for (let i = 0; i < 12 + k * 42 && sparks.length < SPARKS; i++)
        sparks.push({ p: at.clone(), v: out.clone().multiplyScalar(3 + Math.random() * 6).add(tmp.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(7)), life: 0, max: 0.28 + Math.random() * 0.38, scale0: 1, col: 0xffb84d });
      const smokeCol = k > 0.55 ? 0x454950 : 0xaeb4bc;
      for (let i = 0; i < 2 + k * 6 && puffs.length < PUFFS; i++)
        puffs.push({ p: at.clone().add(tmp.set(Math.random() - 0.5, 0.2, Math.random() - 0.5)), v: tmp.set(Math.random() - 0.5, 1 + Math.random(), Math.random() - 0.5).clone(), life: 0, max: 1.1 + Math.random() * 0.7, scale0: 0.45, col: smokeCol });
      // Pezzi che si staccano su colpi significativi (ticket 05 Q2)
      if (k >= 0.22) shedFromCar(zone, k, car, paintHex, carVel);
      if (k >= 0.62) shedFromCar(zone, k, car, paintHex, carVel);
    },

    /** Scintille, fumo scuro e pezzi staccati su un rivale o un'auto del traffico colpiti. */
    burst(x: number, y: number, zPos: number, vx: number, vz: number, paintHex: string, parts = 2) {
      const at = new THREE.Vector3(x, y + 0.25, zPos);
      const pHex = new THREE.Color(paintHex).getHex();
      for (let i = 0; i < 26 && sparks.length < SPARKS; i++)
        sparks.push({ p: at.clone(), v: new THREE.Vector3(vx * 0.35 + (Math.random() - 0.5) * 10, 2 + Math.random() * 5.5, vz * 0.35 + (Math.random() - 0.5) * 10), life: 0, max: 0.35 + Math.random() * 0.35, scale0: 1.1, col: 0xffb84d });
      for (let i = 0; i < 6 && puffs.length < PUFFS; i++)
        puffs.push({ p: at.clone().add(tmp.set(Math.random() - 0.5, 0.3, Math.random() - 0.5)), v: new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.3 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6), life: 0, max: 1.4 + Math.random() * 0.7, scale0: 0.55, col: 0x26292f });
      for (let i = 0; i < parts; i++) {
        const spec = ZONE_PARTS[i % 3][0];
        const vel = new THREE.Vector3(vx * 0.55 + (Math.random() - 0.5) * 8, 3.8 + Math.random() * 4.5, vz * 0.55 + (Math.random() - 0.5) * 8);
        spawnDebris(at, q.identity(), vel, spec.scale, spec.painted ? pHex : 0x22252b);
      }
    },

    /** Schegge di vetro temperato che esplodono dal parabrezza, lunotto o finestrini incrinati/sfondati. */
    shatterGlass(localPos: [number, number, number], localOut: [number, number, number], shattered: boolean, car: THREE.Object3D, carVel?: [number, number]) {
      const origin = new THREE.Vector3(...localPos).applyQuaternion(car.quaternion).add(car.position);
      const out = new THREE.Vector3(...localOut).normalize().applyQuaternion(car.quaternion);
      const count = shattered ? 24 : 7;
      for (let i = 0; i < count; i++) {
        if (shards.length >= SHARDS) shards.shift();
        const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.75, (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.75).applyQuaternion(car.quaternion);
        const vel = out.clone().multiplyScalar((shattered ? 3.2 : 1.8) + Math.random() * (shattered ? 6.5 : 3.2));
        vel.y += 1.4 + Math.random() * (shattered ? 3.8 : 2.0);
        vel.x += (Math.random() - 0.5) * 4.5; vel.z += (Math.random() - 0.5) * 4.5;
        if (carVel) { vel.x += carVel[0] * 0.65; vel.z += carVel[1] * 0.65; }
        shards.push({
          p: origin.clone().add(jitter),
          v: vel,
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
          w: new THREE.Vector3((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24),
          sc: shattered ? (0.65 + Math.random() * 1.25) : (0.45 + Math.random() * 0.65),
          life: 0,
          max: (shattered ? 3.2 : 1.8) + Math.random() * 1.4,
        });
      }
    },

    /** Effetti continui di guida (derapata, frenata, boost, fumo motore se auto danneggiata). */
    drive(dt: number, car: THREE.Object3D, speed: number, slip: number, handbrake: boolean, brake: number, boosting: boolean, grounded: boolean, level: (x: number, z: number) => number, health = 100) {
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
            life: 0, max: 0.65 + Math.random() * 0.45, scale0: 0.28, col: 0xdce0e6,
          });
        }
      } else smokeAcc = 0;
      // Fumo dal cofano quando l'auto è danneggiata (grigio <= 50%, nero denso <= 25% o distrutta; ticket 05 Q6)
      if (health <= 50) {
        const severe = health <= 25;
        engSmokeAcc += dt * (severe ? 14 : 6);
        while (engSmokeAcc >= 1) {
          engSmokeAcc -= 1;
          if (puffs.length >= PUFFS) break;
          wPos.set((Math.random() - 0.5) * 0.6, 0.34, 1.45).applyQuaternion(car.quaternion).add(car.position);
          puffs.push({
            p: wPos.clone(),
            v: new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.5 + Math.random() * 1.4, (Math.random() - 0.5) * 1.1),
            life: 0, max: severe ? 1.35 + Math.random() * 0.6 : 0.9 + Math.random() * 0.45,
            scale0: severe ? 0.42 : 0.26, col: severe ? 0x1b1e24 : 0x7d848d,
          });
        }
      } else engSmokeAcc = 0;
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
            life: 0, max: 0.12 + Math.random() * 0.1, scale0: 1.3, col: 0xffb84d,
          });
        }
      } else boostAcc = 0;
    },

    /** Auto appena distrutta (ticket 05 Q5/Q6): replay rallentatore delle pose, 3 pezzi in più e fumo nero (niente esplosione). */
    wreck(car: THREE.Object3D, paintHex = '#4ab89a', carVel?: [number, number]) {
      orbit = 0;
      trauma = 1;
      // Riparti nel replay da ~0,55 s prima dello schianto, riprodotto a 0,35× mentre la fisica continua.
      replayOn = ringCount >= 4;
      replayEndT = clock;
      replayT = Math.max(ring[(ringHead - ringCount + POSE_CAP) % POSE_CAP].t, clock - 0.55);
      // Pezzi in più che volano via al ko (cofano, paraurti, specchietto) + sbuffo di fumo nero dal cofano.
      shedFromCar(0, 1, car, paintHex, carVel);
      shedFromCar(0, 0.9, car, paintHex, carVel);
      shedFromCar(2, 0.85, car, paintHex, carVel);
      const hood = new THREE.Vector3(0, 0.36, 1.4).applyQuaternion(car.quaternion).add(car.position);
      for (let i = 0; i < 12 && puffs.length < PUFFS; i++)
        puffs.push({
          p: hood.clone().add(tmp.set(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5)),
          v: new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.6 + Math.random() * 2.1, (Math.random() - 0.5) * 2.2),
          life: 0, max: 1.8 + Math.random() * 0.8, scale0: 0.58, col: 0x16181d,
        });
    },

    /** Q5: la fisica NON si rallenta mai (replay puramente visivo delle pose registrate, compatibile col multiplayer). */
    timeScale: () => 1,

    /** Durante lo schianto sovrascrive visivamente la posa di auto e ruote col replay al rallentatore (0,35×). */
    applyReplay(dt: number, car: THREE.Object3D, wheels: THREE.Object3D[], wrecked: boolean) {
      if (!wrecked) { if (replayOn) for (const tr of tracks) tr.end?.(); replayOn = false; return; }
      if (!replayOn || ringCount < 2) return;
      replayT = Math.min(replayEndT, replayT + dt * 0.35);
      const startIdx = (ringHead - ringCount + POSE_CAP) % POSE_CAP;
      let a = ring[startIdx], b = a;
      for (let i = 1; i < ringCount; i++) {
        const cur = ring[(startIdx + i) % POSE_CAP];
        if (cur.t >= replayT) { b = cur; break; }
        a = cur; b = cur;
      }
      const span = b.t - a.t;
      const k = span > 1e-4 ? Math.max(0, Math.min(1, (replayT - a.t) / span)) : 0;
      car.position.lerpVectors(a.p, b.p, k);
      car.quaternion.slerpQuaternions(a.q, b.q, k);
      for (let i = 0; i < 4 && i < wheels.length; i++) {
        wheels[i].position.lerpVectors(a.wp[i], b.wp[i], k);
        wheels[i].quaternion.slerpQuaternions(a.wq[i], b.wq[i], k);
      }
      tracks.forEach((tr, j) => tr.write(a.o[j], b.o[j], k));
    },

    /** Ogni frame, dopo la camera d'inseguimento: particelle, pezzi staccati, scossa e orbita schianto. */
    frame(dt: number, camera: THREE.PerspectiveCamera, car: THREE.Object3D, wrecked: boolean, level: (x: number, z: number) => number = () => 0) {
      const gdt = dt * (wrecked && replayOn ? 0.38 : 1);
      let n = 0;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]; p.life += gdt;
        if (p.life > p.max) { sparks.splice(i, 1); continue; }
        p.v.y -= 9.8 * gdt; p.p.addScaledVector(p.v, gdt);
        const gy = level(p.p.x, p.p.z) + 0.02;
        if (p.p.y < gy) { p.p.y = gy; p.v.y *= -0.3; p.v.multiplyScalar(0.7); }
        q.setFromUnitVectors(z, tmp.copy(p.v).normalize());
        spark.setMatrixAt(n++, m4.compose(p.p, q, s.setScalar((1 - p.life / p.max) * p.scale0)));
      }
      if (n || spark.count) spark.instanceMatrix.needsUpdate = true; // vuoto prima e dopo: niente da caricare
      spark.count = n;

      n = 0;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.life += gdt;
        if (p.life > p.max) { puffs.splice(i, 1); continue; }
        p.p.addScaledVector(p.v, gdt); p.v.multiplyScalar(Math.max(0, 1 - gdt));
        const t = p.life / p.max;
        puff.setMatrixAt(n, m4.compose(p.p, q.identity(), s.setScalar(p.scale0 + t * 2.1 * (1 - t * 0.45))));
        puff.setColorAt(n, col.setHex(p.col));
        n++;
      }
      if (n || puff.count) { puff.instanceMatrix.needsUpdate = true; if (puff.instanceColor) puff.instanceColor.needsUpdate = true; }
      puff.count = n;

      n = 0;
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i]; d.life += gdt;
        if (d.life > d.max) { debris.splice(i, 1); continue; }
        d.v.y -= 13.5 * gdt;
        d.p.addScaledVector(d.v, gdt);
        const gy = level(d.p.x, d.p.z) + Math.min(d.sc.x, d.sc.y, d.sc.z) * 0.5 + 0.02;
        if (d.p.y < gy) {
          d.p.y = gy;
          if (Math.abs(d.v.y) > 0.8) d.v.y = -d.v.y * 0.34;
          else d.v.y = 0;
          d.v.x *= Math.max(0, 1 - gdt * 3.8);
          d.v.z *= Math.max(0, 1 - gdt * 3.8);
          d.w.multiplyScalar(Math.max(0, 1 - gdt * 4.5));
        }
        const wl = d.w.length();
        if (wl > 0.01) {
          dq.setFromAxisAngle(tmp2.copy(d.w).divideScalar(wl), wl * gdt);
          d.q.premultiply(dq).normalize();
        }
        const fade = d.life > d.max - 0.8 ? Math.max(0, (d.max - d.life) / 0.8) : 1;
        debrisMesh.setMatrixAt(n, m4.compose(d.p, d.q, s.copy(d.sc).multiplyScalar(fade)));
        debrisMesh.setColorAt(n, col.setHex(d.col));
        n++;
      }
      if (n || debrisMesh.count) { debrisMesh.instanceMatrix.needsUpdate = true; if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true; }
      debrisMesh.count = n;

      n = 0;
      for (let i = shards.length - 1; i >= 0; i--) {
        const sh = shards[i]; sh.life += gdt;
        if (sh.life > sh.max) { shards.splice(i, 1); continue; }
        sh.v.y -= 12.0 * gdt;
        sh.p.addScaledVector(sh.v, gdt);
        const gy = level(sh.p.x, sh.p.z) + 0.025;
        if (sh.p.y < gy) {
          sh.p.y = gy;
          if (Math.abs(sh.v.y) > 0.6) sh.v.y = -sh.v.y * 0.42;
          else sh.v.y = 0;
          sh.v.x *= Math.max(0, 1 - gdt * 4.5);
          sh.v.z *= Math.max(0, 1 - gdt * 4.5);
          sh.w.multiplyScalar(Math.max(0, 1 - gdt * 5.0));
        }
        const wl = sh.w.length();
        if (wl > 0.01) {
          dq.setFromAxisAngle(tmp2.copy(sh.w).divideScalar(wl), wl * gdt);
          sh.q.premultiply(dq).normalize();
        }
        const fade = sh.life > sh.max - 0.6 ? Math.max(0, (sh.max - sh.life) / 0.6) : 1;
        shardMesh.setMatrixAt(n++, m4.compose(sh.p, sh.q, s.setScalar(sh.sc * fade)));
      }
      if (n || shardMesh.count) shardMesh.instanceMatrix.needsUpdate = true;
      shardMesh.count = n;

      // Distrutta: la camera gira lenta attorno all'auto (posa di replay), più larga e mai sotto il suolo.
      if (wrecked) {
        orbit += dt * 0.65;
        const cx = car.position.x + Math.sin(orbit) * 8.5, cz = car.position.z + Math.cos(orbit) * 8.5;
        const cy = Math.max(car.position.y + 3.2, level(cx, cz) + 1.4);
        camera.position.set(cx, cy, cz);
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
