// Auto: la Fuat del giocatore (GLB) e, per il traffico, una berlinetta procedurale di disegno originale (nessun marchio). Profilo laterale estruso e smussato,
// cupola di vetro più stretta, tetto in tinta, fari, fanali, paraurti e cerchi. Origine al centro della scocca come la
// vecchia scatola 1,9 × 0,8 × 4,2 (le ruote le posa il kit), muso verso +z.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import fuatUrl from './models/fuat.glb?url';
import porcedesUrl from './models/porcedes.glb?url';
import masukiUrl from './models/masuki.glb?url';

export type CarId = 'fuat' | 'porcedes' | 'masuki';
export const CARS: { id: CarId; name: string; armor: number; paint: string }[] = [
  { id: 'fuat', name: 'Fuat', armor: 1.0, paint: '#4ab89a' },
  { id: 'porcedes', name: 'Porcedes', armor: 1.12, paint: '#d43630' },
  { id: 'masuki', name: 'Masuki', armor: 0.80, paint: '#54734d' },
];

const W = 1.84; // larghezza della scocca

// Estrude un profilo (x = lunghezza, y = altezza) largo `w`, centrato, con la lunghezza lungo z.
// Profilo infittito (un punto ogni 25 cm) e diviso in larghezza: servono vertici perché le ammaccature si vedano.
function profile(pts: [number, number][], w: number, bevel: number, densify = true) {
  const dense: THREE.Vector2[] = [];
  pts.forEach(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(nx - x, ny - y) / 0.25));
    for (let k = 0; k < (densify ? n : 1); k++) dense.push(new THREE.Vector2(x + ((nx - x) * k) / n, y + ((ny - y) * k) / n));
  });
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(dense),
    { depth: w - bevel * 2, steps: densify ? 6 : 1, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: densify ? 2 : 1, curveSegments: 4 });
  return g.translate(0, 0, -(w - bevel * 2) / 2).rotateY(-Math.PI / 2);
}

// Fuat (ticket 23): utilitaria verde acqua da GLB (scocca + passaruota + ruota in lega separata, ottimizzata in Blender
// per mobile). Caricata una volta all'avvio (top-level await) e copiata: chi la usa resta sincrono.
// Masuki (4x4 off-road): caricata su richiesta la prima volta che il giocatore la sceglie, così non pesa all'avvio.
type CarAsset = { body: THREE.Group; wheel: THREE.Object3D | null };
const cache: Partial<Record<CarId, Promise<CarAsset>>> = {};

async function loadGlb(url: string, wheelName: string): Promise<CarAsset> {
  const scene = (await new GLTFLoader().loadAsync(url)).scene;
  const wheel = scene.getObjectByName(wheelName) ?? null;
  if (wheel) wheel.removeFromParent();
  return { body: scene, wheel };
}

const fuatAsset = await loadGlb(fuatUrl, 'FuatWheel');
cache.fuat = Promise.resolve(fuatAsset);

function cloneBody(src: THREE.Group) {
  const mesh = src.clone(true);
  mesh.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.noDent) return;
    if (/wheelwell/i.test(o.name)) { o.userData.noDent = true; return; }
    o.geometry = o.geometry.clone(); // dentCar sposta i vertici: ogni auto i suoi
    o.material = (o.material as THREE.MeshStandardMaterial).clone();
    o.castShadow = true;
  });
  return mesh;
}

function cloneWheel(src: THREE.Object3D | null, right: boolean) {
  if (!src) return buildWheel(0.36, 0.26);
  const g = new THREE.Group();
  const w = src.clone(true);
  if (right) w.rotation.y = Math.PI;
  w.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  g.add(w);
  return g;
}

export function buildCarMesh(_paint?: string) {
  return cloneBody(fuatAsset.body);
}

/** Ruota in lega della Fuat (estratta dal GLB): asse lungo x, cerchio verso l'esterno (+x a sinistra, -x a destra). */
export function buildFuatWheel(right: boolean) {
  return cloneWheel(fuatAsset.wheel, right);
}

const CAR_ASSETS: Record<CarId, { url: string; wheel: string }> = {
  fuat: { url: fuatUrl, wheel: 'FuatWheel' },
  porcedes: { url: porcedesUrl, wheel: 'PorcedesWheel' },
  masuki: { url: masukiUrl, wheel: 'MasukiWheel' },
};

/** Carica (una sola volta, lazy per Porcedes e Masuki) e clona scocca + generatore delle 4 ruote sterzanti per l'auto scelta. */
export async function loadCarModel(id: CarId) {
  const spec = CAR_ASSETS[id];
  const asset = await (cache[id] ??= loadGlb(spec.url, spec.wheel));
  return {
    body: cloneBody(asset.body),
    wheel: (right: boolean) => cloneWheel(asset.wheel, right),
  };
}

/** Berlinetta procedurale di prima: resta per il traffico (versione leggera, una draw call per tutte). */
function buildSedan(paint: string, dense = true) {
  const body = profile([[-2.08, -0.32], [2.02, -0.32], [2.12, -0.12], [2.06, 0.1], [1.75, 0.22], [0.75, 0.34], [-1.6, 0.4], [-2.02, 0.34], [-2.12, 0.05]], W, 0.07, dense);
  const glass = profile([[0.72, 0.33], [0.12, 0.74], [-0.9, 0.76], [-1.62, 0.39]], W - 0.24, 0.05, dense);
  const roof = profile([[0.1, 0.74], [0.18, 0.79], [-0.88, 0.81], [-0.95, 0.76]], W - 0.3, 0.03, dense);
  const bumpers = mergeGeometries([
    new THREE.BoxGeometry(W - 0.1, 0.16, 0.18).translate(0, -0.26, 2.05).toNonIndexed(),
    new THREE.BoxGeometry(W - 0.1, 0.16, 0.18).translate(0, -0.26, -2.06).toNonIndexed(),
    new THREE.BoxGeometry(W + 0.02, 0.1, 2.5).translate(0, -0.3, 0).toNonIndexed(), // minigonne
    new THREE.BoxGeometry(0.8, 0.12, 0.05).translate(0, -0.06, 2.12).toNonIndexed(), // mascherina
    new THREE.BoxGeometry(W - 0.2, 0.2, 0.05).translate(0, 0.2, -2.13).toNonIndexed(), // fascia scura dei fanali
  ])!;
  const lamps = (z: number, y: number) => [-1, 1].map((s) => new THREE.BoxGeometry(0.42, 0.11, 0.06).translate(s * 0.62, y, z).toNonIndexed());

  const mesh = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = true; mesh.add(o); return o; };
  const paintMat = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.55, roughness: 0.28 });
  add(body, paintMat);
  add(roof, paintMat);
  add(glass, new THREE.MeshStandardMaterial({ color: '#141a22', metalness: 0.2, roughness: 0.06 }));
  add(bumpers, new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.7 }));
  add(mergeGeometries(lamps(2.13, 0.06))!, new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff3cc', emissiveIntensity: 1.2 }));
  add(mergeGeometries(lamps(-2.16, 0.2))!, new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff1a10', emissiveIntensity: 2 }));
  return mesh;
}

/** Ruota: gomma + cerchio a cinque razze, asse lungo x (come la ruota del kit). */
export function buildWheel(radius: number, width: number, sides = 20) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, sides).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.85 }));
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.8, roughness: 0.25 });
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width + 0.02, Math.min(16, sides)).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.5, roughness: 0.4 }));
  const spokes = new THREE.Mesh(mergeGeometries([0, 1, 2, 3, 4].map((k) =>
    new THREE.BoxGeometry(width + 0.05, radius * 1.22, 0.08).translate(0, radius * 0.0, 0).rotateX((k * Math.PI * 2) / 5).toNonIndexed()))!, rimMat);
  tyre.castShadow = true;
  g.add(tyre, dish, spokes);
  return g;
}

// Ammaccature procedurali (ticket 05): 5 zone (muso, coda, fianco dx, fianco sx, tetto) che spingono verso l'interno i
// vertici vicini al punto d'urto, con una grinza deterministica basata sulla posizione originale.
const ZONES: { at: THREE.Vector3; dir: THREE.Vector3; r: number }[] = [
  { at: new THREE.Vector3(0, 0, 2.2), dir: new THREE.Vector3(0, -0.15, -1), r: 1.7 }, // muso
  { at: new THREE.Vector3(0, 0.1, -2.2), dir: new THREE.Vector3(0, -0.1, 1), r: 1.6 }, // coda
  { at: new THREE.Vector3(1, 0.1, 0), dir: new THREE.Vector3(-1, 0, 0), r: 1.5 }, // fianco destro
  { at: new THREE.Vector3(-1, 0.1, 0), dir: new THREE.Vector3(1, 0, 0), r: 1.5 }, // fianco sinistro
  { at: new THREE.Vector3(0, 0.95, -0.1), dir: new THREE.Vector3(0, -1, 0), r: 1.35 }, // tetto
];
const DEPTH = 0.5; // m di rientro a danno pieno

export function dentCar(mesh: THREE.Object3D, zones: number[]) {
  const v = new THREE.Vector3();
  const znCount = Math.min(ZONES.length, zones.length);
  mesh.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.noDent) return;
    const pos = o.geometry.getAttribute('position') as THREE.BufferAttribute;
    const orig: Float32Array = (o.userData.orig ??= (pos.array as Float32Array).slice());
    for (let i = 0; i < pos.count; i++) {
      const x = orig[i * 3], y = orig[i * 3 + 1], z = orig[i * 3 + 2];
      let ox = 0, oy = 0, oz = 0;
      for (let k = 0; k < znCount; k++) {
        if (!zones[k]) continue;
        const zn = ZONES[k], w = 1 - v.set(x, y, z).distanceTo(zn.at) / zn.r;
        if (w <= 0) continue;
        const d = zones[k] * DEPTH * w * w * (0.75 + 0.5 * Math.sin(x * 9.1 + y * 13.7 + z * 7.3)); // grinze
        ox += zn.dir.x * d; oy += zn.dir.y * d; oz += zn.dir.z * d;
      }
      pos.setXYZ(i, x + ox, y + oy, z + oz);
    }
    pos.needsUpdate = true;
    o.geometry.computeVertexNormals();
  });
}

/** Texture procedurale ragnatela di crepe per parabrezza (ticket 05, 0 KB di asset esterni). */
export function buildCrackOverlay() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  const drawWeb = (cx: number, cy: number, rad: number, rays: number) => {
    g.strokeStyle = 'rgba(235, 244, 255, 0.92)';
    g.lineCap = 'round';
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + Math.sin(i * 3.7) * 0.16;
      g.lineWidth = i % 3 === 0 ? 2.2 : 1.2;
      g.beginPath();
      g.moveTo(cx, cy);
      let px = cx, py = cy;
      for (let s = 1; s <= 4; s++) {
        const rr = (rad * s) / 4;
        const jitter = Math.sin(i * 5.3 + s * 2.9) * 0.12;
        px = cx + Math.cos(a + jitter) * rr;
        py = cy + Math.sin(a + jitter) * rr;
        g.lineTo(px, py);
      }
      g.stroke();
    }
    for (const ring of [0.22, 0.48, 0.76]) {
      g.lineWidth = 1.1;
      g.beginPath();
      for (let i = 0; i <= rays; i++) {
        const a = (i / rays) * Math.PI * 2 + Math.sin(i * 3.7) * 0.16;
        const rr = rad * ring * (0.9 + 0.18 * Math.cos(i * 2.3));
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    }
  };
  drawWeb(96, 132, 86, 11);
  drawWeb(176, 108, 62, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.62), mat);
  mesh.position.set(0, 0.48, 0.62);
  mesh.rotation.x = -0.92;
  mesh.userData.noDent = true;
  mesh.visible = false;
  return {
    mesh,
    setAmount(k: number) {
      const a = Math.max(0, Math.min(1, (k - 0.35) / 0.65));
      mat.opacity = a * 0.82;
      mesh.visible = a > 0.02;
    },
  };
}

/** Auto intera (scocca + ruote ferme) cotta in una geometria con colori ai vertici: per il traffico in InstancedMesh,
 *  una chiamata di disegno per tutte. Scocca bianca: la vernice la dà il colore d'istanza. */
export function bakeCar(): THREE.BufferGeometry {
  // Versione leggera: profilo non infittito (le ammaccature qui non servono) e ruote a 8 lati, ~1/4 dei triangoli.
  const car = buildSedan('#ffffff', false);
  for (const [x, z] of [[-0.82, 1.35], [0.82, 1.35], [-0.82, -1.3], [0.82, -1.3]]) { const w = buildWheel(0.34, 0.24, 8); w.position.set(x, -0.26, z); car.add(w); }
  car.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  car.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial, src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.getAttribute('position')); g.setAttribute('normal', src.getAttribute('normal'));
    g.applyMatrix4(o.matrixWorld);
    const c = m.color.clone().add(m.emissive.clone().multiplyScalar(m.emissiveIntensity * 0.5)), n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(g);
  });
  return mergeGeometries(parts)!;
}
