// Landmark modellati in Blender (ticket 18): GLB con colori nei vertici, un materiale con grana pietra/tufo TSL,
// orientati come il gioco (x est, z sud) e posati sulle impronte OSM (solo grafica: le collisioni restano quelle
// degli edifici OSM in city.ts, così la fisica non cambia). Include la Funivia Trapani–Erice con piloni, funi e
// 16 cabine animate in 1 InstancedMesh (fuori dal passo fisso).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vertexColor, positionWorld, cameraPosition, distance, smoothstep, mix, float, mx_noise_float, color } from 'three/tsl';
import lignyUrl from './models/ligny.glb?url';
import castelloUrl from './models/castello-venere.glb?url';
import balioUrl from './models/torri-balio.glb?url';
import duomoUrl from './models/duomo-erice.glb?url';
import portaUrl from './models/porta-trapani.glb?url';
import cattedraleUrl from './models/cattedrale-trapani.glb?url';
import gesuitiUrl from './models/gesuiti-trapani.glb?url';
import funiviaUrl from './models/funivia-stazione.glb?url';

export type LandmarkSpec = {
  name: string;
  url: string;
  x: number;
  z: number;
  yaw?: number;
  /** Se > 0, nasconde dalla grafica di city.ts gli edifici OSM entro questo raggio (mantenendo le collisioni). */
  hideRadius?: number;
  /** Tinta correttiva moltiplicativa (es. pietra più grigia per la Torre di Ligny). */
  tint?: string;
};

// Stazioni della Funivia Trapani–Erice (Casa Santa → piazzale Porta Trapani, 2,80 km in linea retta, libere dalle carreggiate).
const FUNIVIA_VALLE: [number, number] = [2503.8, -807.1];
const FUNIVIA_MONTE: [number, number] = [5042.0, -1950.0];
const FUNIVIA_YAW = Math.atan2(FUNIVIA_MONTE[0] - FUNIVIA_VALLE[0], FUNIVIA_MONTE[1] - FUNIVIA_VALLE[1]);

/** Tutti i landmark GLB di Trapani ed Erice (coordinate di gioco, m). */
export const LANDMARKS: LandmarkSpec[] = [
  { name: 'Torre di Ligny', url: lignyUrl, x: -2460.3, z: -34.78, yaw: 0, hideRadius: 30, tint: '#d6d4cc' },
  { name: 'Cattedrale di San Lorenzo', url: cattedraleUrl, x: -1555.1, z: 376.8, yaw: -0.19, hideRadius: 28 },
  { name: 'Collegio dei Gesuiti', url: gesuitiUrl, x: -1682.5, z: 387.6, yaw: -0.22, hideRadius: 20 },
  { name: 'Porta Trapani', url: portaUrl, x: 5144.9, z: -1886.0, yaw: -1.141 },
  { name: 'Real Duomo di Erice', url: duomoUrl, x: 5178.0, z: -1984.0, yaw: -0.78, hideRadius: 24 },
  { name: 'Torri del Balio', url: balioUrl, x: 5681.5, z: -1880.0, yaw: -0.22, hideRadius: 22 },
  { name: 'Castello di Venere', url: castelloUrl, x: 5786.1, z: -1813.5, yaw: -0.71, hideRadius: 55 },
  { name: 'Funivia Valle', url: funiviaUrl, x: FUNIVIA_VALLE[0], z: FUNIVIA_VALLE[1], yaw: FUNIVIA_YAW + Math.PI },
  { name: 'Funivia Monte', url: funiviaUrl, x: FUNIVIA_MONTE[0], z: FUNIVIA_MONTE[1], yaw: FUNIVIA_YAW },
];

/** Ritorna true se l'edificio OSM centrato in (cx, cz) va nascosto dalla grafica perché sostituito da un landmark GLB. */
export function isReplacedByLandmark(cx: number, cz: number) {
  for (const l of LANDMARKS) if (l.hideRadius && Math.hypot(cx - l.x, cz - l.z) < l.hideRadius) return true;
  return false;
}

/** Materiale TSL condiviso per i landmark: colori nei vertici + grana pietra/tufo siciliano + roughness viva. */
function stoneLandmarkMaterial(tintHex?: string) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0.04, flatShading: true });
  const distFade = float(1).sub(smoothstep(90, 550, distance(positionWorld, cameraPosition)));
  const g1 = mx_noise_float(positionWorld.mul(0.32));
  const g2 = mx_noise_float(positionWorld.mul(1.85));
  const grain = g1.mul(0.55).add(g2.mul(0.45));
  let col: any = vertexColor();
  if (tintHex) col = col.mul(color(tintHex));
  m.colorNode = col.mul(float(1).add(grain.mul(0.14).mul(distFade)));
  m.roughnessNode = float(0.86).add(grain.mul(0.08)).clamp(0.76, 0.96);
  return m;
}

/** Carica i landmark GLB e costruisce piloni, funi e cabine animate della Funivia Trapani–Erice. */
export function addLandmarks(scene: THREE.Scene, level: (x: number, z: number) => number = () => 0) {
  const loader = new GLTFLoader();
  const baseMat = stoneLandmarkMaterial();
  const matCache = new Map<string, THREE.Material>();

  for (const l of LANDMARKS) {
    const mat = l.tint ? (matCache.get(l.tint) ?? matCache.set(l.tint, stoneLandmarkMaterial(l.tint)).get(l.tint)!) : baseMat;
    loader.load(l.url, (g) => {
      const y = l.x < 1500 ? 0 : level(l.x, l.z);
      g.scene.position.set(l.x, y, l.z);
      if (l.yaw) g.scene.rotation.y = l.yaw;
      g.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      });
      scene.add(g.scene);
    });
  }

  // Funivia Trapani–Erice: 10 piloni + 2 funi portanti in 1 mesh e 16 cabine rosse/argento animate in 1 InstancedMesh.
  const funivia = buildCableway(scene, level);
  return {
    update(dt: number) { funivia.update(dt); },
  };
}

function buildCableway(scene: THREE.Scene, level: (x: number, z: number) => number) {
  const [x0, z0] = FUNIVIA_VALLE, [x1, z1] = FUNIVIA_MONTE;
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L;
  const rx = -uz, rz = ux; // perpendicolare alla linea (corsia salita / discesa)
  const yaw = Math.atan2(dx, dz);

  // Campiona i nodi dei piloni lungo la retta della funivia (stazione valle + 10 piloni + stazione monte)
  const PYLONS = 10;
  const nodes: { x: number; z: number; yGround: number; yCable: number; t: number }[] = [];
  for (let i = 0; i <= PYLONS + 1; i++) {
    const t = i / (PYLONS + 1);
    const x = x0 + dx * t, z = z0 + dz * t;
    const yg = level(x, z);
    const pylonH = i === 0 || i === PYLONS + 1 ? 5.2 : 20 + Math.sin(t * Math.PI) * 10;
    nodes.push({ x, z, yGround: yg, yCable: yg + pylonH, t });
  }
  // Rendi monotona/morbida la quota della fune così non scende mai sotto il profilo del monte tra un pilone e l'altro
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < nodes.length - 1; i++) {
      const avg = (nodes[i - 1].yCable + nodes[i + 1].yCable) * 0.5;
      if (nodes[i].yCable < avg) nodes[i].yCable = avg;
    }
  }

  // 1) Piloni a traliccio + 2 funi portanti uniti in UNA SOLA mesh (+1 draw call lungo la salita)
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const ni = g.index ? g.toNonIndexed() : g;
    if (ni !== g) g.dispose();
    const c = new THREE.Color(hex), n = ni.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    ni.deleteAttribute('uv');
    ni.computeVertexNormals();
    return ni;
  };

  for (let i = 1; i <= PYLONS; i++) {
    const n = nodes[i], h = Math.max(8, n.yCable - n.yGround);
    const mast = new THREE.CylinderGeometry(0.45, 0.95, h + 2, 5).translate(n.x, n.yGround + h * 0.5 - 1, n.z);
    const arm = new THREE.BoxGeometry(7.2, 0.7, 0.8).rotateY(yaw).translate(n.x, n.yCable, n.z);
    parts.push(paint(mast, '#6e767d'), paint(arm, '#5a6268'));
  }

  // Due funi portanti (nastri triangolati sottili, leggibili contro il cielo, 0 draw call extra)
  const cablePos: number[] = [], cableCol: number[] = [];
  const cc = new THREE.Color('#252a30');
  for (const side of [-3.0, 3.0]) {
    for (let i = 0; i + 1 < nodes.length; i++) {
      const a = nodes[i], b = nodes[i + 1];
      const ax = a.x + rx * side, az = a.z + rz * side, ay = a.yCable;
      const bx = b.x + rx * side, bz = b.z + rz * side, by = b.yCable;
      const w = 0.09;
      cablePos.push(
        ax - rx * w, ay, az - rz * w, bx - rx * w, by, bz - rz * w, bx + rx * w, by, bz + rz * w,
        ax - rx * w, ay, az - rz * w, bx + rx * w, by, bz + rz * w, ax + rx * w, ay, az + rz * w,
      );
      for (let k = 0; k < 6; k++) cableCol.push(cc.r, cc.g, cc.b);
    }
  }
  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePos, 3));
  cableGeo.setAttribute('color', new THREE.Float32BufferAttribute(cableCol, 3));
  cableGeo.computeVertexNormals();
  parts.push(cableGeo);

  const infraMesh = new THREE.Mesh(
    mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide }),
  );
  parts.forEach((p) => p.dispose());
  scene.add(infraMesh);

  // 2) 16 cabine rosse/argento animate in 1 solo InstancedMesh (+1 draw call)
  const hanger = paint(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 4).translate(0, -1.1, 0), '#3b4248');
  const body = paint(new THREE.BoxGeometry(2.1, 1.5, 2.5).translate(0, -2.9, 0), '#d6362c');
  const glass = paint(new THREE.BoxGeometry(2.18, 0.72, 2.1).translate(0, -2.65, 0), '#254254');
  const roof = paint(new THREE.BoxGeometry(2.2, 0.25, 2.6).translate(0, -2.05, 0), '#e8e4da');
  const cabinGeo = mergeGeometries([hanger, body, glass, roof])!;
  [hanger, body, glass, roof].forEach((g) => g.dispose());

  const CABINS = 16;
  const cabins = new THREE.InstancedMesh(
    cabinGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 }),
    CABINS,
  );
  cabins.frustumCulled = false;
  scene.add(cabins);

  const sampleCable = (t: number) => {
    const f = Math.max(0, Math.min(0.9999, t)) * (nodes.length - 1);
    const i = Math.floor(f), u = f - i;
    const a = nodes[i], b = nodes[i + 1];
    // Leggera freccia di catenaria (2,4 m al centro della campata)
    const sag = 4 * u * (1 - u) * 2.4;
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.yCable + (b.yCable - a.yCable) * u - sag };
  };

  let phase = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

  const update = (dt: number) => {
    phase = (phase + dt * 0.008) % 1; // ~2 min per salire tutta la linea (~6 m/s reali)
    const half = CABINS / 2;
    for (let i = 0; i < CABINS; i++) {
      const up = i < half;
      const baseT = ((i % half) / half + phase) % 1;
      const t = up ? baseT : 1 - baseT;
      const side = up ? -3.0 : 3.0;
      const pt = sampleCable(t);
      p3.set(pt.x + rx * side, pt.y, pt.z + rz * side);
      cabins.setMatrixAt(i, m4.compose(p3, q, one));
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { update };
}
