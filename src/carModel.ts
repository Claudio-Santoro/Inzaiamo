// Auto: la Fuat del giocatore (GLB) e, per il traffico, una berlinetta procedurale di disegno originale (nessun marchio). Profilo laterale estruso e smussato,
// cupola di vetro più stretta, tetto in tinta, fari, fanali, paraurti e cerchi. Origine al centro della scocca come la
// vecchia scatola 1,9 × 0,8 × 4,2 (le ruote le posa il kit), muso verso +z.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { texture, uniform, vec3, vec4, float, dot, normalize, length, max, min, mix, smoothstep } from 'three/tsl';
import fuatUrl from './models/fuat.glb?url';
import porcedesUrl from './models/porcedes.glb?url';
import masukiUrl from './models/masuki.glb?url';
import tankyUrl from './models/tanky.glb?url';
import { reflectSky } from './sky';

export type CarId = 'fuat' | 'porcedes' | 'masuki' | 'tanky';
// paint: vernice di serie (anche colore dei detriti); paints: tinte del garage (null = di serie), nomi in i18n `paintNames`.
export type PaintId = 'stock' | 'red' | 'yellow' | 'sand' | 'white' | 'blue' | 'black' | 'night' | 'olive' | 'silver' | 'grey' | 'wine';
export const PAINT_HEX: Record<Exclude<PaintId, 'stock'>, string> = {
  red: '#b3221c', yellow: '#e0b21c', sand: '#c4ab80', white: '#e9e8e3', blue: '#1f4f9e', black: '#17181b',
  night: '#1c2a52', olive: '#56653a', silver: '#a9acb2', grey: '#5a5e64', wine: '#6a1a20',
};
// scale (ticket 42): i GLB sono modellati sul veicolo fisico (passo 2,7 m); Fuat (3,38 m) e Masuki
// (3,65 m con la ruota di scorta) sono riportate alla lunghezza vera: ×0,77 e ×0,79.
// wheelX: mezza carreggiata delle ruote visive nel modello (la fisica resta a TUNE.halfTrack 0,85): faccia esterna della
// ruota 2-3 cm dentro il parafango all'altezza del mozzo (misurato sui GLB), altrimenti il battistrada sporge.
export const CARS: { id: CarId; name: string; armor: number; paint: string; paints: PaintId[]; scale: number; wheelX: number }[] = [
  { id: 'fuat', name: 'Fuat', armor: 1.0, scale: 0.77, wheelX: 0.79, paint: '#4ab89a', paints: ['stock', 'red', 'yellow', 'sand', 'white', 'blue'] },
  { id: 'porcedes', scale: 1, wheelX: 0.76, name: 'Porcedes', armor: 1.12, paint: '#b9babd', paints: ['stock', 'black', 'red', 'night', 'grey', 'yellow'] },
  { id: 'masuki', scale: 0.79, wheelX: 0.85, name: 'Masuki', armor: 0.80, paint: '#ecebe6', paints: ['stock', 'olive', 'sand', 'yellow', 'black', 'red'] },
  { id: 'tanky', scale: 1, wheelX: 0.76, name: 'Tanky', armor: 0.85, paint: '#24497a', paints: ['stock', 'black', 'silver', 'grey', 'white', 'wine'] },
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
type GlassPaneData = {
  geo: THREE.BufferGeometry;
  origUv: THREE.BufferAttribute;
  paneUv: THREE.BufferAttribute;
  center: [number, number, number];
  out: [number, number, number];
};
type CarAsset = {
  body: THREE.Group;
  wheel: THREE.Object3D | null;
  glassPanes: (GlassPaneData | null)[];
  glassOrigMat: THREE.Material | null;
  cabinBox: { center: [number, number, number]; size: [number, number, number] };
};
const cache: Partial<Record<CarId, Promise<CarAsset>>> = {};

// Fasce verticali/longitudinali dei vetri reali nei 3 GLB (misurate dai vertici, per separare vetro e lamiera).
// Il cabinBox è incassato all'interno dell'abitacolo (sotto il tetto e dietro il parabrezza) così non sporge mai fuori.
const GLASS_BOUNDS: Record<CarId, { beltY: number; roofY: number; frontZ: number; rearZ: number; maxX: number; rearMinY: number; rearMinZ: number; cabin: { center: [number, number, number]; size: [number, number, number] } }> = {
  fuat: { beltY: 0.49, roofY: 1.04, frontZ: 1.05, rearZ: -2.08, maxX: 0.91, rearMinY: 0.56, rearMinZ: -2.08, cabin: { center: [0, 0.56, -0.56], size: [1.18, 0.46, 1.38] } },
  porcedes: { beltY: 0.35, roofY: 0.73, frontZ: 0.86, rearZ: -1.90, maxX: 0.85, rearMinY: 0.40, rearMinZ: -1.90, cabin: { center: [0, 0.36, -0.56], size: [1.02, 0.34, 1.24] } },
  masuki: { beltY: 0.53, roofY: 1.19, frontZ: 0.66, rearZ: -1.94, maxX: 0.90, rearMinY: 0.76, rearMinZ: -1.92, cabin: { center: [0, 0.68, -0.68], size: [1.18, 0.52, 1.32] } },
  tanky: { beltY: 0.22, roofY: 0.74, frontZ: 0.92, rearZ: -1.88, maxX: 0.86, rearMinY: 0.30, rearMinZ: -1.88, cabin: { center: [0, 0.40, -0.50], size: [1.10, 0.40, 1.30] } },
};

/** Estrae i triangoli reali di parabrezza (0), lunotto (1) e finestrini dx/sx (2, 3) dalla mesh GLB dell'auto.
 *  Così i vetri non si piegano mai come lamiera in dentCar e si crepano/sfondano esattamente lungo la loro forma 3D. */
function splitRealGlass(scene: THREE.Group, id: CarId): { glassPanes: (GlassPaneData | null)[]; glassOrigMat: THREE.Material | null } {
  const b = GLASS_BOUNDS[id] ?? GLASS_BOUNDS.fuat;
  let bodyMesh: THREE.Mesh | null = null;
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh && !/wheel/i.test(o.name)) {
      if (!bodyMesh || o.geometry.attributes.position.count > bodyMesh.geometry.attributes.position.count) bodyMesh = o;
    }
  });
  if (!bodyMesh) return { glassPanes: [null, null, null, null], glassOrigMat: null };
  const mesh = bodyMesh as THREE.Mesh;
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const img = (mat.map as any)?.image;
  if (!img || typeof document === 'undefined') return { glassPanes: [null, null, null, null], glassOrigMat: mat };

  // Campiona la texture baseColor in 128×128 (0,4 ms): i vetri sono scuri e neutri (lum < 0,44, sat < 0,14).
  const SZ = 128;
  const c = document.createElement('canvas'); c.width = c.height = SZ;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, SZ, SZ);
  const px = ctx.getImageData(0, 0, SZ, SZ).data;
  const flipY = !!mat.map?.flipY;
  const isDarkGlass = (u: number, v: number) => {
    const ux = ((u % 1) + 1) % 1, vy = ((v % 1) + 1) % 1;
    const x = Math.min(SZ - 1, Math.floor(ux * SZ));
    const y = Math.min(SZ - 1, Math.floor((flipY ? 1 - vy : vy) * SZ));
    const o = (y * SZ + x) * 4;
    const r = px[o] / 255, g = px[o + 1] / 255, bl = px[o + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * bl;
    const sat = Math.max(r, g, bl) - Math.min(r, g, bl);
    return lum < 0.44 && sat < 0.14;
  };

  const geom = mesh.geometry;
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const norm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
  const idx = geom.index;
  if (!pos || !uv) return { glassPanes: [null, null, null, null], glassOrigMat: mat };

  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const bodyIdx: number[] = [];
  const paneTris: [number, number, number][][] = [[], [], [], []];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
    const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
    const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);
    const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3, cz = (z0 + z1 + z2) / 3;

    let pane = -1;
    if (cy > b.beltY && cy < b.roofY && cz > b.rearZ && cz < b.frontZ && Math.abs(cx) < b.maxX) {
      const cu = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
      const cv = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
      if (isDarkGlass(cu, cv)) {
        e1.set(x1 - x0, y1 - y0, z1 - z0); e2.set(x2 - x0, y2 - y0, z2 - z0);
        fn.crossVectors(e1, e2).normalize();
        if (Math.abs(fn.y) < 0.91) {
          if (fn.z > 0.24 && cz > 0.02) pane = 0; // parabrezza (anche molto inclinato come sulla Porcedes)
          else if (fn.z < -0.28 && cz < -1.05 && cy > b.rearMinY && cz > b.rearMinZ) pane = 1; // lunotto
          else if (fn.x > 0.48 && cx > 0.42) pane = 2; // finestrini destri
          else if (fn.x < -0.48 && cx < -0.42) pane = 3; // finestrini sinistri
        }
      }
    }
    if (pane >= 0) paneTris[pane].push([i0, i1, i2]);
    else bodyIdx.push(i0, i1, i2);
  }

  // Riscrive l'index buffer della carrozzeria SENZA i triangoli vetro (così dentCar non piega mai i vetri!).
  if (paneTris.some((a) => a.length > 0)) {
    geom.setIndex(bodyIdx);
  }

  const glassPanes: (GlassPaneData | null)[] = paneTris.map((tris, pIdx) => {
    if (!tris.length) return null;
    const nVerts = tris.length * 3;
    const pArr = new Float32Array(nVerts * 3);
    const nArr = new Float32Array(nVerts * 3);
    const uOrig = new Float32Array(nVerts * 2);
    let minA = Infinity, maxA = -Infinity, minY = Infinity, maxY = -Infinity;
    let sx = 0, sy = 0, sz = 0, nxSum = 0, nySum = 0, nzSum = 0;
    const isSide = pIdx >= 2;

    for (let t = 0; t < tris.length; t++) {
      const [i0, i1, i2] = tris[t];
      const verts = [i0, i1, i2];
      e1.set(pos.getX(i1) - pos.getX(i0), pos.getY(i1) - pos.getY(i0), pos.getZ(i1) - pos.getZ(i0));
      e2.set(pos.getX(i2) - pos.getX(i0), pos.getY(i2) - pos.getY(i0), pos.getZ(i2) - pos.getZ(i0));
      fn.crossVectors(e1, e2).normalize();
      nxSum += fn.x; nySum += fn.y; nzSum += fn.z;
      for (let k = 0; k < 3; k++) {
        const vi = verts[k], o = t * 3 + k;
        const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        pArr[o * 3] = x; pArr[o * 3 + 1] = y; pArr[o * 3 + 2] = z;
        if (norm) { nArr[o * 3] = norm.getX(vi); nArr[o * 3 + 1] = norm.getY(vi); nArr[o * 3 + 2] = norm.getZ(vi); }
        else { nArr[o * 3] = fn.x; nArr[o * 3 + 1] = fn.y; nArr[o * 3 + 2] = fn.z; }
        uOrig[o * 2] = uv.getX(vi); uOrig[o * 2 + 1] = uv.getY(vi);
        const a = isSide ? z : x;
        if (a < minA) minA = a; if (a > maxA) maxA = a;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        sx += x; sy += y; sz += z;
      }
    }
    // UV planari [0..1] puliti lungo la forma reale del vetro per crepe e bordi sfondati.
    const uPane = new Float32Array(nVerts * 2);
    const spanA = Math.max(0.05, maxA - minA), spanY = Math.max(0.05, maxY - minY);
    for (let i = 0; i < nVerts; i++) {
      const a = isSide ? pArr[i * 3 + 2] : pArr[i * 3];
      uPane[i * 2] = (a - minA) / spanA;
      uPane[i * 2 + 1] = (pArr[i * 3 + 1] - minY) / spanY;
    }
    const g = new THREE.BufferGeometry();
    const origUvAttr = new THREE.BufferAttribute(uOrig, 2);
    const paneUvAttr = new THREE.BufferAttribute(uPane, 2);
    g.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
    g.setAttribute('uv', origUvAttr);
    const nl = Math.hypot(nxSum, nySum, nzSum) || 1;
    return {
      geo: g, origUv: origUvAttr, paneUv: paneUvAttr,
      center: [sx / nVerts, sy / nVerts, sz / nVerts],
      out: [nxSum / nl, nySum / nl, nzSum / nl],
    };
  });
  return { glassPanes, glassOrigMat: mat };
}

async function loadGlb(url: string, wheelName: string, id: CarId): Promise<CarAsset> {
  const scene = (await new GLTFLoader().loadAsync(url)).scene;
  const wheel = scene.getObjectByName(wheelName) ?? null;
  if (wheel) wheel.removeFromParent();
  const { glassPanes, glassOrigMat } = splitRealGlass(scene, id);
  return { body: scene, wheel, glassPanes, glassOrigMat, cabinBox: (GLASS_BOUNDS[id] ?? GLASS_BOUNDS.fuat).cabin };
}

const fuatAsset = await loadGlb(fuatUrl, 'FuatWheel', 'fuat');
cache.fuat = Promise.resolve(fuatAsset);

// Vernice del garage: la tinta sta nella texture baseColor, quindi si tingono solo i suoi pixel di carrozzeria.
// Maschera misurata sulle texture (lineari): Fuat e Tanky per tinta (verde acqua, blu), Porcedes e Masuki (argento,
// bianco) per luminosità con saturazione bassa. La nuova tinta conserva l'ombreggiatura: tinta × L / L tipica.
// ponytail: fari e cromature chiari di Porcedes e Masuki si tingono un poco; una maschera dipinta a mano se stona.
const PAINT_MASK: Record<CarId, { ref?: [number, number, number]; light?: number; lref: number }> = {
  fuat: { ref: [0.017, 0.640, 0.422], lref: 0.58 },
  porcedes: { light: 0.2, lref: 0.45 },
  masuki: { light: 0.3, lref: 0.95 },
  tanky: { ref: [0.018, 0.078, 0.184], lref: 0.075 },
};
function paintableMaterial(src: THREE.MeshStandardMaterial, id: CarId) {
  const k = PAINT_MASK[id], tint = uniform(new THREE.Color()), on = uniform(0);
  const m = new THREE.MeshStandardNodeMaterial({
    map: src.map, normalMap: src.normalMap, normalScale: src.normalScale, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap,
    roughness: src.roughness, metalness: src.metalness, side: src.side,
  });
  m.name = src.name;
  const tex = texture(src.map!), rgb = tex.rgb, L = dot(rgb, vec3(0.2126, 0.7152, 0.0722)), chroma = rgb.sub(L);
  let mask;
  if (k.ref) {
    const r = new THREE.Vector3(...k.ref), rl = 0.2126 * r.x + 0.7152 * r.y + 0.0722 * r.z;
    const dir = r.subScalar(rl).normalize();
    const sim = dot(normalize(chroma.add(vec3(1e-4, 0, 0))), vec3(dir.x, dir.y, dir.z));
    mask = smoothstep(0.7, 0.88, sim).mul(smoothstep(0.08, 0.2, length(chroma).div(max(L, 0.01))));
  } else {
    const sat = max(rgb.r, max(rgb.g, rgb.b)).sub(min(rgb.r, min(rgb.g, rgb.b))).div(max(L, 0.01));
    mask = smoothstep(k.light! * 0.7, k.light!, L).mul(smoothstep(0.16, 0.08, sat));
  }
  const tinted = min(tint.mul(L.div(k.lref)), float(1.25));
  m.colorNode = vec4(mix(rgb, tinted, mask.mul(on)), tex.a);
  return { m, paint: { tint, on } };
}

function cloneBody(src: THREE.Group, id: CarId = 'fuat') {
  const mesh = src.clone(true);
  mesh.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.noDent) return;
    if (/wheelwell/i.test(o.name)) { o.userData.noDent = true; return; }
    o.geometry = o.geometry.clone(); // dentCar sposta i vertici: ogni auto i suoi
    const src = o.material as THREE.MeshStandardMaterial;
    if (src.map) { const { m, paint } = paintableMaterial(src, id); o.material = m; mesh.userData.paint = paint; }
    else o.material = src.clone();
    o.castShadow = true;
  });
  return mesh;
}

/** Vernice del garage su una scocca clonata o su un gruppo che la contiene: un colore (#rrggbb) o null per quella di serie. */
export function paintCar(root: THREE.Object3D, hex: string | null) {
  root.traverse((o) => {
    const p = o.userData.paint as { tint: { value: THREE.Color }; on: { value: number } } | undefined;
    if (!p) return;
    if (hex) p.tint.value.set(hex);
    p.on.value = hex ? 1 : 0;
  });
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

/** Costruisce il sistema vetri 3D conformi della Fuat (pronto in sincrono all'avvio). */
export function buildFuatGlass() {
  return buildCarGlassFromAsset(fuatAsset);
}

const CAR_ASSETS: Record<CarId, { url: string; wheel: string }> = {
  fuat: { url: fuatUrl, wheel: 'FuatWheel' },
  porcedes: { url: porcedesUrl, wheel: 'PorcedesWheel' },
  masuki: { url: masukiUrl, wheel: 'MasukiWheel' },
  tanky: { url: tankyUrl, wheel: 'TankyWheel' },
};

/** Carica (una sola volta, lazy per Porcedes, Masuki e Tanky) e clona scocca, vetri 3D separati e generatore ruote. */
export async function loadCarModel(id: CarId) {
  const spec = CAR_ASSETS[id];
  const asset = await (cache[id] ??= loadGlb(spec.url, spec.wheel, id));
  return {
    body: cloneBody(asset.body, id),
    wheel: (right: boolean) => cloneWheel(asset.wheel, right),
    glass: buildCarGlassFromAsset(asset),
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

// Ammaccature procedurali (ticket 05): 5 zone (muso, coda, fianco dx, fianco sx, tetto) sulla sola carrozzeria
// metallica (i vetri reali sono estratti in mesh separate da splitRealGlass, quindi non si piegano mai come lamiera!).
const ZONES: { at: THREE.Vector3; dir: THREE.Vector3; r: number }[] = [
  { at: new THREE.Vector3(0, 0, 2.2), dir: new THREE.Vector3(0, -0.15, -1), r: 1.7 }, // muso
  { at: new THREE.Vector3(0, 0.1, -2.2), dir: new THREE.Vector3(0, -0.1, 1), r: 1.6 }, // coda
  { at: new THREE.Vector3(1, 0.1, 0), dir: new THREE.Vector3(-1, 0, 0), r: 1.5 }, // fianco destro
  { at: new THREE.Vector3(-1, 0.1, 0), dir: new THREE.Vector3(1, 0, 0), r: 1.5 }, // fianco sinistro
  { at: new THREE.Vector3(0, 0.95, -0.1), dir: new THREE.Vector3(0, -1, 0), r: 1.35 }, // tetto
];
const DEPTH = 0.5; // m di rientro a danno pieno

export function dentCar(mesh: THREE.Object3D, zones: number[], carId: CarId = 'fuat') {
  const v = new THREE.Vector3();
  const znCount = Math.min(ZONES.length, zones.length);
  const gl = GLASS_BOUNDS[carId] ?? GLASS_BOUNDS.fuat;
  mesh.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.noDent) return;
    const pos = o.geometry.getAttribute('position') as THREE.BufferAttribute;
    const orig: Float32Array = (o.userData.orig ??= (pos.array as Float32Array).slice());
    for (let i = 0; i < pos.count; i++) {
      const x = orig[i * 3], y = orig[i * 3 + 1], z = orig[i * 3 + 2];
      // Anche i montanti nella fascia vetri restano molto più rigidi della lamiera bassa di parafanghi/cofano.
      let stiff = 1;
      if (y > gl.beltY && y < gl.roofY && z > gl.rearZ && z < gl.frontZ) {
        const edgeY = Math.min(y - gl.beltY, gl.roofY - y);
        stiff = Math.max(0.18, 1 - Math.min(1, edgeY / 0.10) * 0.82);
      }
      let ox = 0, oy = 0, oz = 0;
      for (let k = 0; k < znCount; k++) {
        if (!zones[k]) continue;
        const zn = ZONES[k], w = 1 - v.set(x, y, z).distanceTo(zn.at) / zn.r;
        if (w <= 0) continue;
        const d = zones[k] * DEPTH * stiff * w * w * (0.75 + 0.5 * Math.sin(x * 9.1 + y * 13.7 + z * 7.3)); // grinze
        ox += zn.dir.x * d; oy += zn.dir.y * d; oz += zn.dir.z * d;
      }
      pos.setXYZ(i, x + ox, y + oy, z + oz);
    }
    pos.needsUpdate = true;
    o.geometry.computeVertexNormals();
  });
}

export type GlassBreakEvent = { pane: number; shattered: boolean; pos: [number, number, number]; out: [number, number, number] };
export type CarGlass = {
  group: THREE.Group;
  update(zones: number[], wrecked: boolean): GlassBreakEvent[];
  reset(): void;
};

let sharedGlassMats: { crack: THREE.MeshStandardMaterial; shatter: THREE.MeshStandardMaterial } | null = null;
function getGlassMaterials() {
  if (sharedGlassMats) return sharedGlassMats;
  // 1) Vetro incrinato: vetro scuro lucido con ragnatele bianche/azzurre di frattura temperata.
  const c1 = document.createElement('canvas'); c1.width = c1.height = 256;
  const g1 = c1.getContext('2d')!;
  g1.fillStyle = '#18222c';
  g1.fillRect(0, 0, 256, 256);
  const drawWeb = (g: CanvasRenderingContext2D, cx: number, cy: number, rad: number, rays: number, alpha = 0.95) => {
    const gr = g.createRadialGradient(cx, cy, 1, cx, cy, rad * 0.25);
    gr.addColorStop(0, `rgba(236, 247, 255, ${alpha * 0.9})`);
    gr.addColorStop(1, 'rgba(210, 232, 248, 0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(cx, cy, rad * 0.25, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(235, 247, 255, ${alpha})`;
    g.lineCap = 'round';
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + Math.sin(i * 3.7) * 0.16;
      g.lineWidth = i % 3 === 0 ? 2.5 : 1.3;
      g.beginPath(); g.moveTo(cx, cy);
      for (let s = 1; s <= 5; s++) {
        const rr = (rad * s) / 5;
        const jit = Math.sin(i * 5.3 + s * 2.9) * 0.14;
        g.lineTo(cx + Math.cos(a + jit) * rr, cy + Math.sin(a + jit) * rr);
      }
      g.stroke();
    }
    for (const ring of [0.18, 0.40, 0.65, 0.88]) {
      g.lineWidth = 1.25;
      g.beginPath();
      for (let i = 0; i <= rays; i++) {
        const a = (i / rays) * Math.PI * 2 + Math.sin(i * 3.7) * 0.16;
        const rr = rad * ring * (0.88 + 0.2 * Math.cos(i * 2.3 + ring * 7));
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    }
  };
  drawWeb(g1, 92, 132, 102, 14);
  drawWeb(g1, 182, 108, 76, 10, 0.85);
  const crackTex = new THREE.CanvasTexture(c1);
  crackTex.colorSpace = THREE.SRGBColorSpace;
  const crack = new THREE.MeshStandardMaterial({ map: crackTex, roughness: 0.14, metalness: 0.42 });

  // 2) Vetro sfondato: centro completamente trasparente (si vede l'abitacolo buio aperto!) + soli denti frastagliati di vetro lungo il bordo.
  const c2 = document.createElement('canvas'); c2.width = c2.height = 256;
  const g2 = c2.getContext('2d')!;
  g2.clearRect(0, 0, 256, 256);
  const edgePts: [number, number][] = [];
  const N = 16;
  for (let i = 0; i <= N; i++) edgePts.push([(i / N) * 256, 12 + ((i * 37) % 28)]);
  for (let i = 1; i <= N; i++) edgePts.push([244 - ((i * 29) % 24), (i / N) * 256]);
  for (let i = 1; i <= N; i++) edgePts.push([256 - (i / N) * 256, 244 - ((i * 41) % 28)]);
  for (let i = 1; i < N; i++) edgePts.push([12 + ((i * 31) % 24), 256 - (i / N) * 256]);
  g2.save();
  g2.beginPath();
  g2.rect(0, 0, 256, 256);
  edgePts.forEach(([x, y], i) => (i ? g2.lineTo(x, y) : g2.moveTo(x, y)));
  g2.closePath();
  g2.fillStyle = 'rgba(205, 232, 248, 0.78)';
  g2.fill('evenodd');
  g2.beginPath();
  edgePts.forEach(([x, y], i) => (i ? g2.lineTo(x, y) : g2.moveTo(x, y)));
  g2.closePath();
  g2.strokeStyle = 'rgba(250, 254, 255, 0.96)';
  g2.lineWidth = 2.8;
  g2.stroke();
  drawWeb(g2, 18, 18, 44, 7, 0.8);
  drawWeb(g2, 238, 238, 44, 7, 0.8);
  drawWeb(g2, 238, 18, 40, 6, 0.75);
  drawWeb(g2, 18, 238, 40, 6, 0.75);
  g2.restore();
  const shatterTex = new THREE.CanvasTexture(c2);
  shatterTex.colorSpace = THREE.SRGBColorSpace;
  const shatter = new THREE.MeshStandardMaterial({
    map: shatterTex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, roughness: 0.16, metalness: 0.55,
  });

  reflectSky(crack); reflectSky(shatter); // ticket 32: riflettono il cielo come la carrozzeria
  sharedGlassMats = { crack, shatter };
  return sharedGlassMats;
}

/** Costruisce le 4 mesh reali 3D dei vetri (parabrezza, lunotto, finestrini dx/sx) + abitacolo interno scuro per quando si sfondano. */
function buildCarGlassFromAsset(asset: CarAsset): CarGlass {
  const { crack, shatter } = getGlassMaterials();
  const group = new THREE.Group();
  group.userData.noDent = true;
  const origMat = asset.glassOrigMat ? asset.glassOrigMat.clone() : new THREE.MeshStandardMaterial({ color: '#182028', roughness: 0.12, metalness: 0.5 });

  // Interno abitacolo opaco scuro (visibile solo quando almeno un vetro è sfondato, +0 draw call a vetri integri).
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(...asset.cabinBox.size),
    new THREE.MeshStandardMaterial({ color: '#0c0e13', roughness: 0.96, metalness: 0.05 }),
  );
  cabin.position.set(...asset.cabinBox.center);
  cabin.userData.noDent = true;
  cabin.visible = false;
  group.add(cabin);

  const states = [0, 0, 0, 0];
  const paneObjs = asset.glassPanes.map((data) => {
    if (!data) return null;
    const geo = data.geo.clone();
    const m = new THREE.Mesh(geo, origMat);
    m.userData.noDent = true;
    m.castShadow = false;
    group.add(m);
    return { m, geo, origUv: data.origUv, paneUv: data.paneUv, center: data.center, out: data.out };
  });

  const setPaneState = (i: number, st: number) => {
    const p = paneObjs[i];
    if (!p) return;
    if (st === 0) {
      p.geo.setAttribute('uv', p.origUv);
      p.m.material = origMat;
    } else if (st === 1) {
      p.geo.setAttribute('uv', p.paneUv);
      p.m.material = crack;
    } else {
      p.geo.setAttribute('uv', p.paneUv);
      p.m.material = shatter;
    }
    p.m.visible = true;
  };

  return {
    group,
    update(zones: number[], wrecked: boolean): GlassBreakEvent[] {
      const events: GlassBreakEvent[] = [];
      const roof = zones[4] ?? 0;
      const dmg = [
        Math.max(zones[0] ?? 0, roof * 0.9), // 0: parabrezza
        Math.max(zones[1] ?? 0, roof * 0.9), // 1: lunotto
        Math.max(zones[2] ?? 0, roof * 0.8), // 2: finestrini dx
        Math.max(zones[3] ?? 0, roof * 0.8), // 3: finestrini sx
      ];
      let anyShattered = false;
      for (let i = 0; i < 4; i++) {
        const d = dmg[i];
        const next = d < 0.05 && !wrecked ? 0 : (wrecked || d >= 0.62) ? 2 : d >= 0.20 ? 1 : 0;
        if (next === 2) anyShattered = true;
        if (next !== states[i]) {
          setPaneState(i, next);
          const p = paneObjs[i];
          if (next > states[i] && p) {
            events.push({ pane: i, shattered: next === 2, pos: p.center, out: p.out });
          }
          states[i] = next;
        }
      }
      cabin.visible = anyShattered;
      return events;
    },
    reset() {
      cabin.visible = false;
      for (let i = 0; i < 4; i++) {
        if (states[i] !== 0) { states[i] = 0; setPaneState(i, 0); }
      }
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
