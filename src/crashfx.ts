// Effetti degli urti, solo grafica (fuori dal passo fisso, il caso qui non tocca la fisica): scintille e fumo nel punto
// colpito, scossa della camera proporzionale al colpo e, quando l'auto è distrutta, rallentatore con la camera che le
// gira attorno (la "crash cam" del genere).
import * as THREE from 'three/webgpu';

const SPARKS = 80, PUFFS = 24;
// Punto d'urto per zona, nel riferimento dell'auto: muso, coda, fianco destro (+x), fianco sinistro.
const AT = [[0, 0, 2.1], [0, 0, -2.1], [0.95, 0, 0], [-0.95, 0, 0]];

export function createCrashFx(scene: THREE.Scene) {
  const spark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.04, 0.35),
    new THREE.MeshBasicMaterial({ color: '#ffb347' }), SPARKS);
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 0),
    new THREE.MeshStandardMaterial({ color: '#8a8a8a', roughness: 1, transparent: true, opacity: 0.35, depthWrite: false }), PUFFS);
  for (const m of [spark, puff]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  type P = { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number };
  const sparks: P[] = [], puffs: P[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), tmp = new THREE.Vector3();
  let trauma = 0, slow = 0, orbit = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // niente scossa per chi la chiede

  return {
    /** Urto nella zona `zone` di intensità 0-1, auto con questa posa. */
    hit(zone: number, k: number, car: THREE.Object3D) {
      trauma = Math.min(1, trauma + 0.25 + k * 0.8);
      const at = new THREE.Vector3(...AT[zone]).applyQuaternion(car.quaternion).add(car.position);
      const out = new THREE.Vector3(...AT[zone]).normalize().applyQuaternion(car.quaternion);
      for (let i = 0; i < 12 + k * 40 && sparks.length < SPARKS; i++)
        sparks.push({ p: at.clone(), v: out.clone().multiplyScalar(3 + Math.random() * 6).add(tmp.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(7)), life: 0, max: 0.3 + Math.random() * 0.4 });
      for (let i = 0; i < 2 + k * 6 && puffs.length < PUFFS; i++)
        puffs.push({ p: at.clone().add(tmp.set(Math.random() - 0.5, 0.2, Math.random() - 0.5)), v: tmp.set(Math.random() - 0.5, 1 + Math.random(), Math.random() - 0.5).clone(), life: 0, max: 1.2 + Math.random() * 0.8 });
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
        spark.setMatrixAt(n++, m4.compose(p.p, q, s.setScalar(1 - p.life / p.max)));
      }
      spark.count = n; spark.instanceMatrix.needsUpdate = true;
      n = 0;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.life += gdt;
        if (p.life > p.max) { puffs.splice(i, 1); continue; }
        p.p.addScaledVector(p.v, gdt); p.v.multiplyScalar(1 - gdt);
        const t = p.life / p.max;
        puff.setMatrixAt(n++, m4.compose(p.p, q.identity(), s.setScalar(0.3 + t * 2.4 * (1 - t * 0.5))));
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
