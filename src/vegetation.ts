// Vegetazione mediterranea sui versanti di Monte Erice e Martogna (ticket 19):
// pini domestici/marittimi (Pineta di Martogna), cipressi, ulivi, macchia mediterranea e agavi lungo la SP31.
// Posizionamento deterministico guidato da ESA WorldCover (terrain.wcAt), quota, pendenza ed esclusioni da strade,
// scarpate ed edifici. Due soli BatchedMesh (+2 draw call su WebGL2, +≤7 su WebGPU):
//   1. `nearBatch`: 5 geometrie 3D scolpite (entro ~460 m, ombre portate entro il frustum del sole);
//   2. `farBatch`:  2 impostor opachi leggerissimi (8-14 tri, nessuna alphaTest, fino alla foschia ~2 km).
// Solo grafica: la fisica e il determinismo (ticket 11) restano invariati.
import * as THREE from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Terrain } from './terrain';
import { cullCells, type CullCell } from './graphics';
import { sunDirection, sunLight } from './sky';
import {
  attribute, positionLocal, positionWorld, normalWorld, cameraPosition, time, sin, vec3, vec4, mix, step, max, dot, pow,
  normalize, mx_noise_float, diffuseColor, smoothstep,
} from 'three/tsl';

type Seg = [number, number, number, number, number, number, number]; // ax, ay, az, bx, by, bz, halfW
type Building = { pts: [number, number][] };

export type Vegetation = {
  update(cam: THREE.Vector3, cullScale?: number, frustum?: THREE.Frustum): void;
  stats: { near: number; far: number; byKind: Record<Species, number>; lawnTri: number };
  /** Piante nuove in città (filari, parchi, aiuole): [x, y, z, mezza larghezza, mezza altezza] per le collisioni. */
  solid: [number, number, number, number, number][];
};

export type Species = 'pine' | 'cypress' | 'palm' | 'ficus' | 'broad' | 'plane' | 'olive' | 'oleander' | 'macchia' | 'opuntia' | 'agave' | 'hedge';

/** Verde urbano (Milestone 4): alberi OSM con specie, aree verdi, viali a mare per i filari e test terraferma. */
export type UrbanGreen = {
  trees: [number, number, Species][];
  greens: { k: string; pts: [number, number][] }[];
  promenades: { pts: [number, number][]; w: number }[];
  /** Spartitraffico dei viali alberati, un punto ogni ~5 m (streets.ts); terzo valore 1 = ficus (Via Fardella), 0 = palma. */
  medians: [number, number, number][];
  /** Platani sul marciapiede, uno ogni ~10 m (streets.ts). */
  planes: [number, number][];
  /** Siepi potate lungo il cordolo: [x, z, yaw, lunghezza] (streets.ts). */
  hedges: [number, number, number, number][];
  /** Villa Regina Margherita e Villa Pepoli (ticket 66): alberatura fitta di ficus e palme fuori dai viali e dalla fontana. */
  villas?: { n: string; pts: [number, number][]; paths: [number, number][][] }[];
  /** Campetti sportivi OSM (ticket 66): nessun albero generato dentro i campi. */
  pitches?: { pts: [number, number][] }[];
  onLand: (x: number, z: number) => boolean;
};

// Ordine delle istanze nei batch (contigue per geometria): prima le specie con impostor albero, poi quelle con impostor cespuglio.
const SPECIES_LIST: readonly Species[] = ['pine', 'cypress', 'palm', 'ficus', 'broad', 'plane', 'olive', 'oleander', 'macchia', 'opuntia', 'agave', 'hedge'];
const TREE_IMPOSTOR = new Set<Species>(['pine', 'cypress', 'palm', 'ficus', 'broad', 'plane']);
const CELL = 240; // riquadri di culling LOD (m)
const NEAR_DIST = 360; // passaggio 3D → impostor (m, scalato dal preset grafico)
const FAR_DIST = 2000; // spegnimento oltre la foschia (m, scalato dal preset grafico)

// --- Geometrie (Milestone 4) ---------------------------------------------------------------------------------------
// Ogni specie ha posizione, normale, colore e `leaf` (peso del vento: 0 legno rigido, 1 punta della chioma). Le chiome
// sono ammassi di sfere deformate con normali "sferiche" (dal centro della chioma): luce morbida da fogliame, non sfaccettata.
type G = { pos: number[]; nor: number[]; col: number[]; leaf: number[] };
const newG = (): G => ({ pos: [], nor: [], col: [], leaf: [] });
const cA = new THREE.Color(), cB = new THREE.Color(), v3 = new THREE.Vector3(), n3 = new THREE.Vector3();
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Ammasso di fogliame: icosaedro deformato (deterministico sulla posizione: nessuna crepa), centro `c`, semiassi r·s. */
function blob(g: G, r: number, s: [number, number, number], c: [number, number, number], ctr: [number, number, number],
  bot: string, top: string, y0: number, y1: number, seed: number, detail = 1, leaf = 1) {
  const src = detail < 0 ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, detail), p = src.getAttribute('position'); // -1: ottaedro (fiori, frutti)
  cA.set(bot); cB.set(top);
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    const k = 1 + 0.16 * Math.sin(ux * 3.1 + seed) * Math.sin(uy * 2.7 + seed * 1.3) * Math.sin(uz * 3.7 + seed * 0.7) + 0.07 * Math.sin(ux * 7.3 + uz * 5.1 + seed);
    const x = c[0] + ux * k * r * s[0], y = c[1] + uy * k * r * s[1], z = c[2] + uz * k * r * s[2];
    n3.set(ux / s[0], uy / s[1], uz / s[2]).normalize().multiplyScalar(0.3);
    n3.add(v3.set(x - ctr[0], y - ctr[1], z - ctr[2]).normalize().multiplyScalar(0.7)).normalize();
    const t = clamp01((y - y0) / (y1 - y0)), ao = 0.74 + 0.26 * (n3.y * 0.5 + 0.5);
    g.pos.push(x, y, z); g.nor.push(n3.x, n3.y, n3.z);
    g.col.push((cA.r + (cB.r - cA.r) * t) * ao, (cA.g + (cB.g - cA.g) * t) * ao, (cA.b + (cB.b - cA.b) * t) * ao);
    g.leaf.push(leaf * (0.35 + 0.65 * t));
  }
  src.dispose();
}

/** Chioma a ciuffi (ticket 32): `n` ammassi piccoli (icosaedro suddiviso una volta) sparsi sulla superficie dell'ellissoide di
 *  semiassi `R` attorno a `ctr`, più fitti in alto. Il profilo diventa frastagliato come una chioma vera invece di pochi poliedri. */
function crown(g: G, n: number, r: number, R: [number, number, number], ctr: [number, number, number], bot: string, top: string, y0: number, y1: number, seed: number) {
  for (let k = 0; k < n; k++) {
    const y = 1 - 1.55 * (k + 0.5) / n, s = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996 + seed; // spirale aurea, y da 1 a -0.55
    const rk = r * (0.8 + 0.4 * ((k * 0.618 + seed * 0.1) % 1));
    blob(g, rk, [1, 0.85, 1], [ctr[0] + Math.cos(a) * s * R[0], ctr[1] + y * R[1], ctr[2] + Math.sin(a) * s * R[2]], ctr, bot, top, y0, y1, seed + k);
  }
}

/** Legno (tronchi, rami) o foglie sottili: geometria già in posizione, gradiente verticale, peso del vento costante. */
function solid(g: G, geo: THREE.BufferGeometry, bot: string, top: string, y0: number, y1: number, leaf = 0) {
  const s = geo.index ? geo.toNonIndexed() : geo;
  if (!s.getAttribute('normal')) s.computeVertexNormals();
  const p = s.getAttribute('position'), n = s.getAttribute('normal');
  cA.set(bot); cB.set(top);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = clamp01((y - y0) / (y1 - y0));
    g.pos.push(p.getX(i), y, p.getZ(i)); g.nor.push(n.getX(i), n.getY(i), n.getZ(i));
    g.col.push(cA.r + (cB.r - cA.r) * t, cA.g + (cB.g - cA.g) * t, cA.b + (cB.b - cA.b) * t);
    g.leaf.push(leaf * t);
  }
  if (s !== geo) s.dispose();
  geo.dispose();
}

/** Fronda di palma: nervatura piegata a V in 3 tratti che si incurva verso il basso, su entrambe le facce. */
function frond(g: G, len: number, w: number, yaw: number, pitch: number, base: [number, number, number], droop: number, c0: string, c1: string) {
  const N = 3, st: [number, number, number][][] = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N, z = len * f, y = Math.sin(pitch) * z - droop * f * f * len, wi = w * (1 - 0.8 * f), fold = wi * 0.35;
    st.push([[-wi, y - fold, z * Math.cos(pitch)], [0, y, z * Math.cos(pitch)], [wi, y - fold, z * Math.cos(pitch)]]);
  }
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const put = ([x, y, z]: [number, number, number], f: number) => {
    const wx = base[0] + x * cy + z * sy, wz = base[2] - x * sy + z * cy, wy = base[1] + y;
    n3.set(wx - base[0], 0.6, wz - base[2]).normalize(); // normale "a ombrello" dal centro della chioma, poco verso il cielo: le fronde viste da sotto non si accendono (ticket 35)
    cA.set(c0).lerp(cB.set(c1), f);
    g.pos.push(wx, wy, wz); g.nor.push(n3.x, n3.y, n3.z); g.col.push(cA.r, cA.g, cA.b); g.leaf.push(0.4 + 0.6 * f);
  };
  for (let i = 0; i < N; i++) for (const [a, b] of [[0, 1], [1, 2]]) {
    const f0 = i / N, f1 = (i + 1) / N, q = [[st[i][a], f0], [st[i + 1][a], f1], [st[i + 1][b], f1], [st[i][b], f0]] as const;
    for (const [P, f] of [q[0], q[1], q[2], q[0], q[2], q[3], q[0], q[2], q[1], q[0], q[3], q[2]]) put(P as [number, number, number], f as number);
  }
}

function toGeo(g: G) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3));
  geo.setAttribute('leaf', new THREE.Float32BufferAttribute(g.leaf, 1));
  geo.computeBoundingSphere();
  return geo;
}
const cyl = (r0: number, r1: number, h: number, seg = 6) => new THREE.CylinderGeometry(r0, r1, h, seg);

/** Pino domestico / marittimo (Pineta di Martogna, Balio): fusto inclinato, tre rami e chioma a ombrello in 7 ammassi. */
function buildPineGeo() {
  const g = newG(), C: [number, number, number] = [0.3, 6.6, 0];
  solid(g, cyl(0.2, 0.4, 6.4).rotateZ(-0.06).translate(0.1, 2.6, 0), '#472f1f', '#7a5236', -0.6, 5.8);
  for (const [rz, ry] of [[0.6, -0.4], [-0.55, 2.5], [0.5, 1.3]]) solid(g, cyl(0.07, 0.14, 2.2, 4).translate(0, 1.1, 0).rotateZ(rz).rotateY(ry).translate(0.25, 4.4, 0), '#523624', '#6d4830', 4.3, 6.2, 0.15);
  blob(g, 2.5, [1.35, 0.42, 1.3], [0.3, 6.9, 0], C, '#1b3517', '#3d6a2c', 5.6, 7.9, 1);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.047 + 0.3, d = 2.2 + (k % 2) * 0.5;
    blob(g, 1.7, [1.2, 0.42, 1.1], [0.3 + Math.cos(a) * d, 6.3 + (k % 3) * 0.25, Math.sin(a) * d], C, '#1a3116', '#355d27', 5.4, 7.4, k + 2, 0);
  }
  return toGeo(g);
}

/** Cipresso mediterraneo: colonna a fiamma in 5 ammassi sovrapposti, verde cupo. */
function buildCypressGeo() {
  const g = newG(), C: [number, number, number] = [0, 4.2, 0];
  solid(g, cyl(0.13, 0.22, 1.8, 5).translate(0, 0.4, 0), '#4a3627', '#664a35', -0.5, 1.3);
  for (let k = 0; k < 5; k++) blob(g, 1, [0.95 - k * 0.14, 1.35, 0.95 - k * 0.14], [0, 1.7 + k * 1.55, 0], C, '#16301a', '#3a6232', 0.8, 9, k + 11, k < 2 ? 1 : 0);
  return toGeo(g);
}

/** Palma (delle Canarie / Washingtonia, Lungomare e piazze): fusto ad anelli, gonna di fronde secche e 12 fronde arcuate. */
function buildPalmGeo() {
  const g = newG();
  solid(g, cyl(0.3, 0.42, 7.2, 8).translate(0, 3.6, 0), '#5e5244', '#8a7a62', 0, 7.2);
  // gonna di fronde secche lunga e bruna, come le Washingtonia di Via Fardella (ticket 35)
  solid(g, new THREE.ConeGeometry(0.8, 2.4, 8, 1, true).rotateX(Math.PI).translate(0, 6.4, 0), '#3e3428', '#66563f', 5.2, 7.6, 0.1);
  for (let k = 0; k < 12; k++) {
    const up = k % 2 === 0;
    frond(g, up ? 4.0 : 4.5, 0.82, k * 0.5236 + (up ? 0 : 0.26), up ? 0.8 : 0.3, [0, 7.45, 0], up ? 0.5 : 0.65, '#1f3819', up ? '#46662b' : '#3e5c27');
  }
  return toGeo(g);
}

/** Ficus monumentale (Villa Margherita): tronco a contrafforti, quattro grosse branche e cupola larga e scura. */
function buildFicusGeo() {
  const g = newG(), C: [number, number, number] = [0, 5.2, 0];
  solid(g, cyl(0.6, 1.05, 3.4, 8).translate(0, 1.5, 0), '#5d574c', '#7f786b', -0.3, 3.2);
  for (let k = 0; k < 2; k++) solid(g, cyl(0.2, 0.38, 3.6, 5).translate(0, 1.8, 0).rotateZ(0.75).rotateY(k * 3.14 + 0.4).translate(0, 2.9, 0), '#5d574c', '#7f786b', 2.6, 5.4, 0.1);
  blob(g, 3.6, [1.25, 0.55, 1.25], [0, 6.0, 0], C, '#1d3a1b', '#41702f', 3.6, 8.0, 21);
  // 6 ciuffi più grandi invece di 12 (ticket 71: coi ficus su tutto lo spartitraffico di Via Fardella i triangoli a Fardella
  // passavano da 643k a 708k, oltre il budget di 688k)
  crown(g, 6, 2.25, [4.3, 1.9, 4.1], [0, 5.6, 0], '#1a3318', '#3f6c2d', 3.4, 7.8, 22);
  return toGeo(g);
}

/** Albero da viale (latifoglia: platani, melie, lecci): tronco, due branche e chioma tondeggiante: un nucleo e 9 ciuffi. */
function buildBroadGeo() {
  const g = newG(), C: [number, number, number] = [0, 4.6, 0];
  solid(g, cyl(0.15, 0.25, 3.4).translate(0, 1.5, 0), '#5a4634', '#7c6450', -0.2, 3.2);
  for (const ry of [0.3, 2.4]) solid(g, cyl(0.06, 0.12, 1.8, 4).translate(0, 0.9, 0).rotateZ(0.6).rotateY(ry).translate(0, 2.9, 0), '#5a4634', '#7c6450', 2.8, 4.4, 0.15);
  blob(g, 1.75, [1.05, 0.85, 1.05], [0, 4.9, 0], C, '#2b4c21', '#5a843c', 3.0, 6.6, 31);
  crown(g, 9, 0.95, [1.9, 1.45, 1.85], [0, 4.85, 0], '#27451d', '#5f8a3e', 3.2, 6.6, 32);
  return toGeo(g);
}

/** Platano da viale (Corso Mattarella, ticket 35): fusto alto chiaro a chiazze, chioma larga già ingiallita a dicembre. */
function buildPlaneGeo() {
  const g = newG(), C: [number, number, number] = [0, 6.2, 0];
  solid(g, cyl(0.16, 0.27, 4.6).translate(0, 2.1, 0), '#8c8670', '#bdb596', -0.2, 4.4);
  for (const ry of [0.4, 2.5, 4.4]) solid(g, cyl(0.07, 0.13, 2.2, 4).translate(0, 1.1, 0).rotateZ(0.55).rotateY(ry).translate(0, 4.1, 0), '#9a937a', '#b8b092', 4, 6, 0.15);
  blob(g, 2.1, [1.1, 0.8, 1.1], [0, 6.6, 0], C, '#3d4a22', '#7d7a36', 4.2, 8.6, 33);
  crown(g, 10, 1.1, [2.4, 1.6, 2.3], [0, 6.5, 0], '#3a4420', '#8f8239', 4.4, 8.6, 34);
  return toGeo(g);
}

/** Siepe potata in aiuola (Via Manzoni): blocco lungo 1 (scalato con l'istanza lungo x), alto 0,9, largo 0,8. */
function buildHedgeGeo() {
  const g = newG(), box = new THREE.BoxGeometry(1, 0.9, 0.8, 16, 3, 3).translate(0, 0.45, 0), p = box.getAttribute('position');
  for (let i = 0; i < p.count; i++) { // cima e fianchi a cuscini: niente spigoli da cartone (stessa forma sugli spigoli condivisi)
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.06 * Math.sin(x * 31 + z * 9) * Math.sin(y * 13 + x * 17) + 0.04 * Math.sin(x * 57);
    p.setXYZ(i, x, y > 0.85 ? y + k : y, Math.abs(z) > 0.35 && y > 0.05 ? z + Math.sign(z) * k : z);
  }
  solid(g, box, '#14281a', '#2c4a22', 0, 0.95);
  return toGeo(g);
}

/** Ulivo siciliano: tronco nodoso basso e chioma ampia verde-argento. */
function buildOliveGeo() {
  const g = newG(), C: [number, number, number] = [0.1, 2.9, 0];
  solid(g, cyl(0.17, 0.34, 2.2, 6).rotateZ(0.12).translate(-0.1, 0.6, 0), '#4c4338', '#736757', -0.5, 1.7);
  solid(g, cyl(0.11, 0.19, 1.6, 5).rotateZ(-0.35).translate(0.35, 1.45, 0.15), '#554b3f', '#766b5b', 0.7, 2.2, 0.1);
  blob(g, 1.5, [1.15, 0.66, 1.1], [-0.55, 2.85, 0.25], C, '#55664a', '#8fa078', 1.8, 3.9, 41);
  blob(g, 1.35, [1.1, 0.62, 1.05], [0.85, 2.65, -0.35], C, '#526345', '#8a9a72', 1.7, 3.6, 42, 0);
  blob(g, 1.1, [1.0, 0.62, 1.0], [0.1, 3.45, -0.05], C, '#5e6f50', '#98a882', 2.7, 4.2, 43, 0);
  return toGeo(g);
}

/** Macchia mediterranea (lentisco, ginepro, mirto): cuscini bassi che abbracciano il pendio. */
function buildMacchiaGeo() {
  const g = newG(), C: [number, number, number] = [0, 0, 0];
  blob(g, 1.4, [1.35, 0.62, 1.18], [0, 0.36, 0], C, '#263b1b', '#4f6a2e', -0.4, 1.25, 51, 0);
  blob(g, 1.05, [1.18, 0.56, 1.05], [1.05, 0.24, 0.5], C, '#2d4220', '#566d33', -0.35, 0.9, 52, 0);
  blob(g, 0.92, [1.08, 0.6, 1.0], [-0.88, 0.2, -0.58], C, '#223617', '#455d29', -0.35, 0.8, 53, 0);
  return toGeo(g);
}

/** Oleandro fiorito (lungomare, aiuole, spartitraffico): cespuglio fitto con grappoli rosa e bianchi in cima. */
function buildOleanderGeo() {
  const g = newG(), C: [number, number, number] = [0, 0.8, 0];
  blob(g, 1.1, [1.0, 0.95, 1.0], [0, 1.05, 0], C, '#24431f', '#4c7638', 0, 2.1, 61, 0, 0.8);
  blob(g, 0.85, [1.0, 1.0, 1.0], [0.75, 0.85, 0.35], C, '#22401d', '#467034', 0, 1.8, 62, 0, 0.8);
  blob(g, 0.85, [1.0, 1.0, 1.0], [-0.7, 0.8, -0.4], C, '#22401d', '#467034', 0, 1.8, 63, 0, 0.8);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4, d = 0.35 + (k % 4) * 0.28, col = k % 3 === 2 ? '#f3eee8' : k % 3 ? '#e0789f' : '#cf4f7d';
    blob(g, 0.2, [1, 0.8, 1], [Math.cos(a) * d, 1.65 + (k % 3) * 0.18 - d * 0.25, Math.sin(a) * d], C, col, col, 0, 1, k + 64, -1, 1);
  }
  return toGeo(g);
}

/** Fico d'India (scarpate SP31, versante sud): pale ovali a catena con fichi arancio sui bordi. */
function buildOpuntiaGeo() {
  const g = newG(), C: [number, number, number] = [0, 1.1, 0];
  const pads: [number, number, number, number, number][] = [ // x, y, z, yaw, tilt
    [0, 0.45, 0, 0, 0], [0.35, 1.15, 0.05, 0.4, -0.35], [-0.35, 1.1, -0.05, -0.3, 0.4], [0.05, 1.35, 0.3, 1.6, 0.1],
    [0.65, 1.8, 0.1, 0.9, -0.5], [-0.6, 1.75, -0.1, -0.6, 0.55], [0.1, 2.0, 0.45, 1.9, 0.25], [-0.15, 2.05, -0.35, 1.2, -0.2],
  ];
  for (const [x, y, z, yaw, tilt] of pads) {
    const src = new THREE.IcosahedronGeometry(1, 0).scale(0.3, 0.4, 0.07).rotateZ(tilt).rotateY(yaw).translate(x, y, z);
    solid(g, src, '#4f6d3c', '#7e9c58', 0, 2.4, 0.25);
  }
  for (let k = 0; k < 6; k++) {
    const [x, y, z] = pads[2 + (k % 6)];
    blob(g, 0.07, [1, 1.3, 1], [x + 0.08 * Math.cos(k), y + 0.38, z + 0.08 * Math.sin(k)], C, '#c8562f', '#e08a3a', y, y + 0.5, k + 71, -1, 0.25);
  }
  return toGeo(g);
}

/** Agave siciliana: rosetta di 9 foglie carnose verde-azzurro lungo le scarpate della SP31. */
function buildAgaveGeo() {
  const g = newG();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.18;
    const pitch = i % 3 === 0 ? 0.42 : i % 3 === 1 ? 0.72 : 1.02; // corone interne più erette
    const len = i % 3 === 0 ? 1.3 : i % 3 === 1 ? 1.15 : 0.92, w = 0.17;
    // Foglia a 2 segmenti che si assottiglia verso la punta, su due facce (leggibile dal basso sui tornanti)
    const p = [
      -w, -0.15, 0, w, -0.15, 0, w * 0.62, 0.12, len * 0.52,
      -w, -0.15, 0, w * 0.62, 0.12, len * 0.52, -w * 0.62, 0.12, len * 0.52,
      -w * 0.62, 0.12, len * 0.52, w * 0.62, 0.12, len * 0.52, 0, 0.04, len,
      w, -0.15, 0, -w, -0.15, 0, -w * 0.62, 0.12, len * 0.52,
      w, -0.15, 0, -w * 0.62, 0.12, len * 0.52, w * 0.62, 0.12, len * 0.52,
      w * 0.62, 0.12, len * 0.52, -w * 0.62, 0.12, len * 0.52, 0, 0.04, len,
    ];
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    b.rotateX(-pitch).rotateY(a);
    b.computeVertexNormals();
    solid(g, b, '#3b6156', '#6c988a', -0.2, 1.05, 0.2);
  }
  return toGeo(g);
}

/** Colora ogni vertice di `g` con gradiente verticale tra `bot` (y <= y0) e `top` (y >= y1): AO cotta gratuita. */
function shadeY(g: THREE.BufferGeometry, bot: string, top: string, y0: number, y1: number) {
  const nonIdx = g.index ? g.toNonIndexed() : g;
  const pos = nonIdx.getAttribute('position');
  const c0 = new THREE.Color(bot), c1 = new THREE.Color(top), c = new THREE.Color();
  const cols = new Float32Array(pos.count * 3);
  const span = Math.max(1e-3, y1 - y0);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - y0) / span));
    c.copy(c0).lerp(c1, t);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  nonIdx.deleteAttribute('uv');
  return nonIdx;
}

/** Impostor lontano per alberi (12 tri, opaco, zero alphaTest): fusto + chioma modulabile per specie via scala/tinta. */
function buildFarTreeGeo() {
  const trunk = shadeY(new THREE.ConeGeometry(0.36, 5.2, 3).translate(0, 2.2, 0), '#462f1f', '#65442e', -0.4, 4.8);
  const crown = shadeY(new THREE.OctahedronGeometry(3.2, 0).scale(1.25, 0.54, 1.25).translate(0, 6.0, 0), '#1f3a1b', '#3b612d', 4.3, 7.6);
  const geo = mergeGeometries([trunk, crown])!;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Impostor lontano per macchia/ulivi bassi (8 tri, opaco): cupola bassa con AO cotta. */
function buildFarBushGeo() {
  const mound = shadeY(new THREE.OctahedronGeometry(1.85, 0).scale(1.32, 0.55, 1.32).translate(0, 0.4, 0), '#2b401e', '#506630', -0.4, 1.3);
  mound.computeVertexNormals();
  mound.computeBoundingSphere();
  return mound;
}

/** Materiale delle chiome: vento in TSL (raffiche + fremito, nulla sul legno), venatura a rumore e controluce del sole. */
function foliageMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.86 });
  const leaf = attribute('leaf', 'float'), p = positionLocal; // dopo il batch positionLocal è già nel mondo
  const ph = p.x.mul(0.045).add(p.z.mul(0.037));
  const gust = sin(time.mul(1.15).add(ph)).mul(0.6).add(sin(time.mul(2.7).add(ph.mul(1.9))).mul(0.25)).add(0.35);
  const flutter = sin(time.mul(6.5).add(p.y.mul(2.3)).add(p.x.mul(1.7))).mul(0.03);
  // maestrale da nord-ovest: la chioma si piega verso sud-est, la punta più del colletto
  m.positionNode = p.add(vec3(gust.mul(0.16).add(flutter), flutter.mul(0.6), gust.mul(0.11).sub(flutter)).mul(leaf.mul(leaf)));
  const isLeaf = step(0.02, leaf);
  const n = mx_noise_float(positionWorld.mul(mix(vec3(3.5, 0.45, 3.5), vec3(1.9), isLeaf)));
  m.colorNode = vec4(vec3(n.mul(0.15).add(0.95)), 1);
  // controluce: guardando verso il sole le foglie si accendono del loro colore (più sui lati in ombra)
  const back = pow(max(dot(normalize(positionWorld.sub(cameraPosition)), sunDirection), 0), 3);
  const wrap = max(dot(normalWorld, sunDirection).negate(), 0).mul(0.5).add(0.5);
  m.emissiveNode = diffuseColor.rgb.mul(sunLight).mul(back.mul(wrap).mul(isLeaf).mul(0.3));
  return m;
}

// Hash deterministico (0..1) da coordinate intere: stessa vegetazione su ogni dispositivo e tra build.
function hash(ix: number, iz: number, salt = 0): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function segDist2D(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * k, z - az - dz * k);
}

/** Costruisce la vegetazione mediterranea sui versanti di Monte Erice e la aggancia alla scena (+2 draw call su WebGL2). */
export function buildVegetation(
  scene: THREE.Scene,
  terrain: Terrain,
  segs: readonly Seg[],
  buildings: readonly Building[],
  onHardRoad: (x: number, z: number) => boolean,
  level: (x: number, z: number) => number = terrain.H,
  urban?: UrbanGreen,
): Vegetation {
  // In Node (verifica-rete.mjs / terrain piatto) `wcAt` torna [0,0,0] e il terreno è piatto: niente versanti, solo città.
  const b = terrain.bounds;
  const slopes = !!b && b.sx >= 100;

  // Griglia spaziale 2D per le strade (celle 30 m): distanza esatta dal bordo della carreggiata.
  const RG = 30;
  const roadGrid = new Map<number, Seg[]>();
  const rKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (const s of segs) {
    const pad = s[6] + 10;
    const x0 = Math.floor((Math.min(s[0], s[3]) - pad) / RG), x1 = Math.floor((Math.max(s[0], s[3]) + pad) / RG);
    const z0 = Math.floor((Math.min(s[2], s[5]) - pad) / RG), z1 = Math.floor((Math.max(s[2], s[5]) + pad) / RG);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const k = rKey(cx, cz);
      (roadGrid.get(k) ?? roadGrid.set(k, []).get(k)!).push(s);
    }
  }
  const roadClearance = (x: number, z: number): number => {
    const list = roadGrid.get(rKey(Math.floor(x / RG), Math.floor(z / RG)));
    if (!list) return Infinity;
    let best = Infinity;
    for (const s of list) {
      const d = segDist2D(x, z, s[0], s[2], s[3], s[5]) - s[6];
      if (d < best) best = d;
    }
    return best;
  };

  // Griglia spaziale 2D per gli edifici (AABB estesa di 4,5 m): nessun albero dentro o attaccato a una casa.
  const BG = 30;
  type BBox = [number, number, number, number];
  const bldGrid = new Map<number, BBox[]>();
  for (const bld of buildings) {
    if (bld.pts.length < 3) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [px, pz] of bld.pts) {
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
    }
    const box: BBox = [x0, x1, z0, z1];
    const c0x = Math.floor((x0 - 5) / BG), c1x = Math.floor((x1 + 5) / BG);
    const c0z = Math.floor((z0 - 5) / BG), c1z = Math.floor((z1 + 5) / BG);
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      const k = rKey(cx, cz);
      (bldGrid.get(k) ?? bldGrid.set(k, []).get(k)!).push(box);
    }
  }
  const nearBuilding = (x: number, z: number, pad: number): boolean => {
    const list = bldGrid.get(rKey(Math.floor(x / BG), Math.floor(z / BG)));
    if (!list) return false;
    for (const [x0, x1, z0, z1] of list) if (x >= x0 - pad && x <= x1 + pad && z >= z0 - pad && z <= z1 + pad) return true;
    return false;
  };

  type Item = { x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number; kind: Species; r: number; g: number; b: number; far: boolean };
  const items: Item[] = [];
  const byKind = Object.fromEntries(SPECIES_LIST.map((k) => [k, 0])) as Record<Species, number>;
  const solidOut: Vegetation['solid'] = [];

  const slopeAt = (x: number, z: number) => {
    const dx = (terrain.H(x + 6, z) - terrain.H(x - 6, z)) / 12;
    const dz = (terrain.H(x, z + 6) - terrain.H(x, z - 6)) / 12;
    return Math.hypot(dx, dz);
  };
  const s2Col = new THREE.Color();
  // Indice di verde Sentinel-2 (0..1): cattura le macchie e i rimboschimenti 2025 che WorldCover 2021 vedeva come prato.
  const greenness = (x: number, z: number) => {
    terrain.colorAt(x, z, s2Col);
    const luma = s2Col.r * 0.2126 + s2Col.g * 0.7152 + s2Col.b * 0.0722;
    const gExcess = s2Col.g - s2Col.r * 0.92;
    return luma < 0.22 && gExcess > 0 ? Math.min(1, gExcess * 18 + (0.22 - luma) * 2.5) : 0;
  };
  // Raggruppamento organico a macchie (~85 m): boschetti e cespugli naturali invece di punti uniformi.
  const clump = (x: number, z: number) => {
    const a = Math.sin(x * 0.032 + Math.cos(z * 0.027) * 1.4) * Math.cos(z * 0.031 - Math.sin(x * 0.023) * 1.2);
    return 0.5 + 0.5 * a; // 0..1
  };

  const inside = ([x, z]: [number, number], P: [number, number][]) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, zi] = P[i], [xj, zj] = P[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const box = (P: [number, number][]) => P.reduce(([a, b, c, d], [x, z]) => [Math.min(a, x), Math.max(b, x), Math.min(c, z), Math.max(d, z)], [Infinity, -Infinity, Infinity, -Infinity]);

  const pitchPolys = (urban?.pitches ?? []).map((p) => ({ pts: p.pts, b: box(p.pts) }));
  const inPitch = (x: number, z: number) => pitchPolys.some((p) => x >= p.b[0] - 1 && x <= p.b[1] + 1 && z >= p.b[2] - 1 && z <= p.b[3] + 1 && inside([x, z], p.pts));
  const tryPlace = (x: number, z: number, kind: Species, r1: number, r2: number, r3: number) => {
    const yH = terrain.H(x, z);
    if (yH < 1.2) return; // pianura piatta di Trapani e mare: restano gli alberi/palme OSM
    if (inPitch(x, z)) return; // con LIFT 4 m (ticket 68) anche i campi sul pendio: niente macchia sul prato (ticket 67)
    const tall = kind === 'pine' || kind === 'cypress' || kind === 'olive';
    if (onHardRoad(x, z)) return; // mai su asfalto, incroci o marciapiedi
    const rd = roadClearance(x, z);
    if (rd < (tall ? 5.8 : 2.8)) return;
    if (nearBuilding(x, z, tall ? 4.8 : 2.6)) return;
    const y = level(x, z);
    const sl = slopeAt(x, z);
    if (sl > (tall ? 0.95 : kind === 'agave' ? 1.25 : 1.1)) return;
    // Sugli scavi profondi delle scarpate vicino alla strada: solo macchia bassa e agavi, niente alberi alti.
    if (tall && terrain.Hn(x, z) - yH > 1.2) return;

    // Scala e variazione naturale: pini maestosi in pineta, cespugli più ampi sui versanti aperti.
    const base = kind === 'pine' ? 0.9 + r1 * 0.62
      : kind === 'cypress' ? 0.85 + r1 * 0.52
      : kind === 'olive' ? 0.85 + r1 * 0.48
      : kind === 'macchia' ? 0.85 + r1 * 0.85
      : kind === 'opuntia' ? 0.8 + r1 * 0.5
      : 0.85 + r1 * 0.6;
    const sx = base * (0.9 + r2 * 0.22);
    const sy = base * (0.88 + r3 * 0.28);
    const sz = base * (0.9 + ((r1 + r2) % 1) * 0.22);
    const sink = (tall ? 0.45 : 0.38) + sl * (tall ? 0.7 : 0.95);
    const lum = 0.82 + r2 * 0.26;
    const warm = (r3 - 0.5) * 0.12;
    const far = tall || (kind === 'macchia' && base > 0.95);
    items.push({ x, y: y - sink, z, yaw: r1 * Math.PI * 2, sx, sy, sz, kind, r: lum + warm, g: lum, b: lum - warm * 0.6, far });
    byKind[kind]++;
  };

  // Passo 1 — Copertura dei versanti su tutto Monte Erice / Martogna / Casa Santa (griglia 18 m con jitter ±7 m).
  if (slopes) {
  const STEP = 18;
  const X0 = Math.max(b.x0 + 80, 1000), X1 = Math.min(b.x0 + b.sx - 80, 7600);
  const Z0 = Math.max(b.z0 + 80, -4800), Z1 = Math.min(b.z0 + b.sz - 80, 1200);
  for (let gx = Math.floor(X0 / STEP); gx <= Math.floor(X1 / STEP); gx++) {
    for (let gz = Math.floor(Z0 / STEP); gz <= Math.floor(Z1 / STEP); gz++) {
      const r0 = hash(gx, gz, 1), r1 = hash(gx, gz, 2), r2 = hash(gx, gz, 3), r3 = hash(gx, gz, 4);
      const x = gx * STEP + (r0 - 0.5) * 14;
      const z = gz * STEP + (r1 - 0.5) * 14;
      const y = terrain.H(x, z);
      if (y < 1.2) continue;
      const [wood, rock, crop] = terrain.wcAt(x, z);
      const gr = greenness(x, z);
      const cl = clump(x, z);
      const forest = Math.max(wood, gr * 0.65);
      const ericeHigh = x > 3700 && y > 380;

      if (forest >= 0.40) {
        // Pineta di Martogna e boschi di Erice: pini fitti, cipressi in quota, macchia nel sottobosco.
        if (r2 > 0.62 + cl * 0.24) continue;
        const p = hash(gx, gz, 5);
        const kind: Species = p < (ericeHigh ? 0.58 : 0.70) ? 'pine' : p < (ericeHigh ? 0.78 : 0.80) ? 'cypress' : 'macchia';
        tryPlace(x, z, kind, r0, r2, r3);
      } else if (forest >= 0.16) {
        // Macchia mediterranea e margine boschivo (versanti verdi della SP31).
        if (r2 > 0.36 + cl * 0.34) continue;
        const p = hash(gx, gz, 5);
        const kind: Species = p < 0.52 ? 'macchia' : p < 0.78 ? 'pine' : p < 0.90 && y < 440 ? 'olive' : p < 0.95 ? 'cypress' : 'agave';
        tryPlace(x, z, kind, r0, r2, r3);
      } else if (crop >= 0.30 && rock < 0.45) {
        // Fascia collinare e versanti di Erice: macchie organiche di macchia, uliveti e pini sparsi.
        if (r2 > 0.18 + cl * 0.36) continue;
        const p = hash(gx, gz, 5);
        const kind: Species = p < 0.44 ? 'macchia' : p < 0.74 && y < 480 ? 'olive' : p < 0.88 ? 'pine' : p < 0.94 ? 'cypress' : 'agave';
        tryPlace(x, z, kind, r0, r2, r3);
      } else if (rock >= 0.18 || y > 30) {
        // Versanti aperti / calcarei: cespugli a chiazze e agavi resistenti.
        if (r2 > 0.12 + cl * 0.22) continue;
        const p = hash(gx, gz, 5);
        // fichi d'India sui versanti bassi e soleggiati (sud e ovest), agavi più in alto
        const kind: Species = p < 0.62 ? 'macchia' : p < 0.8 && y < 320 ? 'opuntia' : 'agave';
        tryPlace(x, z, kind, r0, r2, r3);
      }
    }
  }

  // Passo 2 — Dettaglio fine lungo i bordi delle strade in salita (SP31 / tornanti / Erice):
  // aggiunge macchia, agavi e alberi nei 42 m attorno alle strade (anche sulle scarpate esterne, fuori dalla carreggiata).
  const RSTEP = 11;
  const roadNearCells = new Set<number>();
  for (const s of segs) {
    if (Math.max(s[1], s[4]) < 2) continue; // solo strade con rilievo
    const x0 = Math.floor((Math.min(s[0], s[3]) - 42) / RSTEP), x1 = Math.floor((Math.max(s[0], s[3]) + 42) / RSTEP);
    const z0 = Math.floor((Math.min(s[2], s[5]) - 42) / RSTEP), z1 = Math.floor((Math.max(s[2], s[5]) + 42) / RSTEP);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) roadNearCells.add(rKey(cx, cz));
  }
  for (const k of roadNearCells) {
    const cx = Math.floor(k / 8192) - 4096, cz = (k % 8192) - 4096;
    const r0 = hash(cx, cz, 11), r1 = hash(cx, cz, 12), r2 = hash(cx, cz, 13), r3 = hash(cx, cz, 14);
    const x = cx * RSTEP + (r0 - 0.5) * 8, z = cz * RSTEP + (r1 - 0.5) * 8;
    const rd = roadClearance(x, z);
    if (rd < 2.8 || rd > 40) continue;
    const cl = clump(x, z);
    if (r2 > 0.34 + cl * 0.32) continue;
    const [wood, , crop] = terrain.wcAt(x, z);
    const gr = greenness(x, z);
    const y = terrain.H(x, z);
    if (y < 2) continue;
    const p = hash(cx, cz, 15);
    const kind: Species = rd < 7.5
      ? (p < 0.26 ? 'agave' : p < 0.46 && y < 380 ? 'opuntia' : 'macchia') // bordo dei tornanti: agavi, fichi d'India e macchia bassa
      : Math.max(wood, gr * 0.65) >= 0.32
        ? (p < 0.48 ? 'pine' : p < 0.62 ? 'cypress' : 'macchia')
        : crop >= 0.28 && y < 440
          ? (p < 0.32 ? 'olive' : p < 0.7 ? 'macchia' : p < 0.82 ? 'opuntia' : p < 0.92 ? 'agave' : 'pine')
          : (p < 0.60 ? 'macchia' : p < 0.85 ? 'agave' : 'cypress');
    tryPlace(x, z, kind, r0, r2, r3);
  }
  }

  // --- Verde urbano (Milestone 4) ----------------------------------------------------------------------------------
  // Alberi OSM con la loro specie (i tronchi solidi restano quelli di city.ts), filari di palme e oleandri sui viali a mare,
  // alberi nei parchi e oleandri nelle aiuole (solidi: `solidOut`), prati che seguono il terreno. Restituisce i triangoli dei prati.
  function buildUrban(u: UrbanGreen) {
    const occ = new Map<number, [number, number][]>(), OG = 6;
    const free = (x: number, z: number, d: number) => {
      const cx = Math.floor(x / OG), cz = Math.floor(z / OG);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [ox, oz] of occ.get(rKey(cx + i, cz + j)) ?? []) if ((ox - x) ** 2 + (oz - z) ** 2 < d * d) return false;
      return true;
    };
    const mark = (x: number, z: number) => { const k = rKey(Math.floor(x / OG), Math.floor(z / OG)); (occ.get(k) ?? occ.set(k, []).get(k)!).push([x, z]); };
    const SC: Partial<Record<Species, [number, number]>> = { palm: [0.9, 0.45], ficus: [0.95, 0.4], broad: [0.82, 0.45], oleander: [0.8, 0.45], pine: [0.85, 0.5], cypress: [0.85, 0.4], olive: [0.85, 0.4] };
    // k: scala in più (i ficus da viale sono più piccoli dei ficus monumentali delle ville)
    const put = (x: number, z: number, kind: Species, salt: number, solidBox?: [number, number], k = 1) => {
      const r1 = hash(Math.round(x * 4), Math.round(z * 4), salt), r2 = hash(Math.round(x * 4), Math.round(z * 4), salt + 1);
      const [s0, sr] = SC[kind] ?? [0.85, 0.4], base = (s0 + r1 * sr) * k, sy = base * (kind === 'palm' ? 0.85 + r2 * 0.6 : 0.92 + r2 * 0.18);
      const lum = 0.86 + r2 * 0.22, warm = (r1 - 0.5) * 0.14; // esemplari più giallini o più bluastri
      const y = level(x, z);
      items.push({ x, y: y - 0.05, z, yaw: r1 * Math.PI * 2, sx: base, sy, sz: base, kind, r: lum + warm, g: lum, b: lum - warm * 0.6, far: kind !== 'oleander' });
      byKind[kind]++;
      mark(x, z);
      if (solidBox) solidOut.push([x, y + solidBox[1], z, solidBox[0], solidBox[1]]);
    };
    const VIALE = 0.75; // ficus da viale (Via Fardella, foto Commons): chioma di ~6 m, non i ficus monumentali delle ville
    for (const [x, z, kind] of u.trees) put(x, z, kind, 101, undefined, kind === 'ficus' ? VIALE : 1);

    const SOLID_TREE: [number, number] = [0.25, 1.5], SOLID_BUSH: [number, number] = [0.55, 0.7];
    const okAt = (x: number, z: number, road: number, bld: number) => u.onLand(x, z) && !onHardRoad(x, z) && roadClearance(x, z) > road && !nearBuilding(x, z, bld);

    // Filari sul Lungomare e Viale Regina Elena: palma ogni 11 m e oleandro in mezzo, appena fuori dal marciapiede.
    for (const r of u.promenades) {
      let along = 0;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], len = Math.hypot(bx - ax, bz - az);
        if (len < 1) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len;
        for (let d = (5.5 - (along % 5.5)) % 5.5; d < len; d += 5.5) {
          const palm = Math.round((along + d) / 5.5) % 2 === 0;
          for (const side of [1, -1]) for (const off of [2.6, 4.5, 7]) {
            const o = r.w / 2 + 2 + off, x = ax + ux * d - uz * o * side, z = az + uz * d + ux * o * side;
            if (!okAt(x, z, 1.2, 2.5) || !free(x, z, 4.5)) continue;
            put(x, z, palm ? 'palm' : 'oleander', 111, palm ? SOLID_TREE : SOLID_BUSH);
            break;
          }
        }
        along += len;
      }
    }

    // Spartitraffico dei viali alberati dove OSM non ha alberi: Washingtonia fitte (Corso Mattarella), ficus a chioma
    // tonda ogni ~7 m (Via Fardella, foto Commons e OSM, ticket 71).
    for (const [x, z, f] of u.medians) if (free(x, z, f ? 7 : 3.6)) put(x, z, f ? 'ficus' : 'palm', 141, SOLID_TREE, f ? VIALE : 1);
    // Platani sul marciapiede nord di Corso Mattarella e siepi lungo il cordolo di Via Manzoni (video dell'utente, ticket 35).
    for (const [x, z] of u.planes) if (free(x, z, 5)) put(x, z, 'plane', 151, SOLID_TREE);
    for (const [x, z, yaw, len] of u.hedges) {
      if (len < 2) continue;
      const y = level(x, z);
      items.push({ x, y: y + 0.1, z, yaw, sx: len, sy: 1, sz: 1, kind: 'hedge', r: 1, g: 1, b: 1, far: false });
      byKind.hedge++;
      // collisioni: cubetti da 0,8 m lungo la siepe (il compound accetta solo prismi a base quadrata)
      for (let d = -len / 2 + 0.4; d < len / 2; d += 0.8) solidOut.push([x + Math.cos(yaw) * d, y + 0.55, z - Math.sin(yaw) * d, 0.4, 0.45]);
    }

    const polyArea = (P: [number, number][]) => Math.abs(P.reduce((s, [x, z], i) => { const [x2, z2] = P[(i + 1) % P.length]; return s + x * z2 - x2 * z; }, 0)) / 2;
    const nearPath = (x: number, z: number, paths: [number, number][][], r: number) => {
      for (const path of paths) for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return true;
      }
      return false;
    };

    // Parchi e giardini (Villa Margherita, Villa Pepoli, Giardino del Balio): alberi dove OSM non ne ha; aiuole: oleandri.
    const villaData = (u.villas ?? []).map((v) => {
      const b = box(v.pts);
      return { ...v, b, cx: (b[0] + b[1]) / 2, cz: (b[2] + b[3]) / 2, plazaR: v.n === 'm' ? 13 : 10 };
    });
    const parks = u.greens.filter((g) => (g.k === 'p' || g.k === 'g') && polyArea(g.pts) < 60000);
    for (const [gi, g] of parks.entries()) {
      const A = polyArea(g.pts), [x0, x1, z0, z1] = box(g.pts), bed = g.k === 'g' && A < 800;
      const gcx = (x0 + x1) / 2, gcz = (z0 + z1) / 2;
      const villa = villaData.find((v) => inside([gcx, gcz], v.pts));
      const STEP = bed ? 4.5 : villa ? 7.5 : 13;
      for (let gx = Math.floor(x0 / STEP); gx <= Math.floor(x1 / STEP); gx++) for (let gz = Math.floor(z0 / STEP); gz <= Math.floor(z1 / STEP); gz++) {
        const r0 = hash(gx, gz, 120 + gi), r1 = hash(gx, gz, 121), r2 = hash(gx, gz, 122);
        if (r2 > (bed ? 0.6 : villa ? 0.72 : g.k === 'p' ? 0.5 : 0.22)) continue;
        const x = (gx + 0.2 + r0 * 0.6) * STEP, z = (gz + 0.2 + r1 * 0.6) * STEP;
        if (!inside([x, z], g.pts) || inPitch(x, z) || !okAt(x, z, bed ? 1 : 2.5, bed ? 1 : 3.5) || !free(x, z, bed ? 3 : villa ? 5.2 : 7)) continue;
        if (villa && (Math.hypot(x - villa.cx, z - villa.cz) < villa.plazaR || nearPath(x, z, villa.paths, 3.0))) continue;
        const high = terrain.H(x, z) > 200, p = hash(gx, gz, 123);
        const kind: Species = bed ? 'oleander' : villa ? (p < 0.45 ? 'ficus' : p < 0.75 ? 'palm' : p < 0.88 ? 'broad' : 'oleander')
          : high ? (p < 0.45 ? 'pine' : p < 0.72 ? 'cypress' : 'broad') : p < 0.14 ? 'palm' : p < 0.22 ? 'ficus' : p < 0.34 ? 'oleander' : 'broad';
        put(x, z, kind, 131, kind === 'oleander' ? SOLID_BUSH : SOLID_TREE);
      }
    }

    // Prati: pianura con il poligono OSM esatto 2 cm sopra il suolo (sotto asfalto e marciapiedi); in collina griglia da 4 m
    // che segue il terreno, senza le celle sulle strade.
    const pos: number[] = [], col: number[] = [], c = new THREE.Color();
    for (const g of u.greens) {
      if ((g.k !== 'p' && g.k !== 'g') || polyArea(g.pts) >= 30000) continue;
      c.set(g.k === 'p' ? '#516d33' : '#5b783a');
      const flat = g.pts.every(([x, z]) => terrain.H(x, z) === 0);
      const vtx = (x: number, z: number) => { pos.push(x, flat ? 0.02 : level(x, z) + 0.06, z); col.push(c.r, c.g, c.b); };
      if (flat) {
        const P = g.pts.map(([x, z]) => new THREE.Vector2(x, z));
        for (const [a, b2, c2] of THREE.ShapeUtils.triangulateShape(P, [])) {
          // faccia verso l'alto: in (x, z) il prodotto vettoriale deve essere negativo
          const cr = (P[b2].x - P[a].x) * (P[c2].y - P[a].y) - (P[b2].y - P[a].y) * (P[c2].x - P[a].x);
          for (const k of cr < 0 ? [a, b2, c2] : [a, c2, b2]) vtx(P[k].x, P[k].y);
        }
      } else {
        const S = 4, [x0, x1, z0, z1] = box(g.pts);
        for (let x = Math.floor(x0 / S) * S; x < x1; x += S) for (let z = Math.floor(z0 / S) * S; z < z1; z += S) {
          const mx = x + S / 2, mz = z + S / 2;
          if (!inside([mx, mz], g.pts) || onHardRoad(mx, mz) || nearBuilding(mx, mz, 0.3)) continue;
          for (const [qx, qz] of [[x, z], [x, z + S], [x + S, z + S], [x, z], [x + S, z + S], [x + S, z]]) vtx(qx, qz);
        }
      }
    }
    if (!pos.length) return 0;
    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    raw.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const lawnGeo = mergeVertices(raw); // vertici condivisi: normali lisce sui pendii (niente sfaccettature)
    raw.dispose();
    lawnGeo.computeVertexNormals();
    const lawnMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95 });
    const xz = positionWorld.xz, fine = mx_noise_float(xz.mul(0.35)), patch = mx_noise_float(xz.mul(0.045).add(17.3));
    // erba a ciuffi e chiazze secche giallastre (estate siciliana)
    lawnMat.colorNode = vec4(mix(vec3(1), vec3(1.4, 1.22, 0.72), smoothstep(0.2, 0.75, patch)).mul(fine.mul(0.12).add(0.95)), 1);
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.receiveShadow = true;
    scene.add(lawn);
    return pos.length / 9;
  }

  const lawnTri = urban ? buildUrban(urban) : 0;
  if (!items.length) return { update() {}, stats: { near: 0, far: 0, byKind, lawnTri }, solid: solidOut };

  // Costruzione dei 2 BatchedMesh: vicino (5 geometrie 3D) e lontano (2 impostor opachi).
  const nearGeos: Record<Species, THREE.BufferGeometry> = {
    pine: buildPineGeo(), cypress: buildCypressGeo(), palm: buildPalmGeo(), ficus: buildFicusGeo(), broad: buildBroadGeo(), plane: buildPlaneGeo(),
    olive: buildOliveGeo(), oleander: buildOleanderGeo(), macchia: buildMacchiaGeo(), opuntia: buildOpuntiaGeo(), agave: buildAgaveGeo(), hedge: buildHedgeGeo(),
  };
  const nearMaxVerts = SPECIES_LIST.reduce((s, k) => s + nearGeos[k].getAttribute('position').count, 0);
  const nearMat = foliageMaterial();
  const nearBatch = new THREE.BatchedMesh(items.length, nearMaxVerts, 0, nearMat);
  nearBatch.name = 'veg-vicina';
  nearBatch.castShadow = true;
  nearBatch.receiveShadow = true;
  nearBatch.frustumCulled = false; // culling per istanza (perObjectFrustumCulled = true) + celle LOD
  nearBatch.sortObjects = false;
  const nearGids = {} as Record<Species, number>;
  for (const k of SPECIES_LIST) {
    nearGids[k] = nearBatch.addGeometry(nearGeos[k]);
    nearGeos[k].dispose();
  }

  const farItemsCount = items.reduce((s, it) => s + (it.far ? 1 : 0), 0);
  const farTreeGeo = buildFarTreeGeo(), farBushGeo = buildFarBushGeo();
  const farMaxVerts = farTreeGeo.getAttribute('position').count + farBushGeo.getAttribute('position').count;
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, flatShading: true });
  const farBatch = farItemsCount ? new THREE.BatchedMesh(farItemsCount, farMaxVerts, 0, farMat) : null;
  let farTreeGid = -1, farBushGid = -1;
  if (farBatch) {
    farBatch.name = 'veg-impostor';
    farBatch.castShadow = false;
    farBatch.receiveShadow = false;
    farBatch.frustumCulled = false;
    farBatch.perObjectFrustumCulled = false; // niente ombre: frustum per cella in update(), non per istanza
    farBatch.sortObjects = false;
    farTreeGid = farBatch.addGeometry(farTreeGeo);
    farBushGid = farBatch.addGeometry(farBushGeo);
  }
  farTreeGeo.dispose();
  farBushGeo.dispose();

  // Popola matrici, colori e celle di culling LOD (240 m).
  type Cell = { c: THREE.Vector3; nearIds: number[]; near: boolean | null; far: CullCell[] };
  const cellMap = new Map<number, { sx: number; sy: number; sz: number; n: number; nearIds: number[]; farIds: number[]; farXyz: number[] }>();
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();

  // Istanze raggruppate per specie: su WebGPU un BatchedMesh unisce in una draw call solo le istanze consecutive con la
  // stessa geometria; in ordine spaziale (specie mescolate) erano ~1 draw call per albero (700+ da Via Fardella su Ultra).
  // Ordine pine, cypress (impostor albero) poi olive, macchia (impostor cespuglio): contigui anche nel batch lontano.
  items.sort((a, b) => SPECIES_LIST.indexOf(a.kind) - SPECIES_LIST.indexOf(b.kind));
  for (const it of items) {
    pos.set(it.x, it.y, it.z);
    q.setFromAxisAngle(up, it.yaw);
    sc.set(it.sx, it.sy, it.sz);
    mtx.compose(pos, q, sc);

    const nid = nearBatch.addInstance(nearGids[it.kind]);
    nearBatch.setMatrixAt(nid, mtx);
    nearBatch.setColorAt(nid, col.setRGB(it.r, it.g, it.b));
    nearBatch.setVisibleAt(nid, false);

    let fid = -1;
    if (it.far && farBatch) {
      const isTree = TREE_IMPOSTOR.has(it.kind);
      if (it.kind === 'cypress') {
        sc.set(it.sx * 0.38, it.sy * 1.15, it.sz * 0.38);
        mtx.compose(pos, q, sc);
      } else if (it.kind === 'palm') {
        sc.set(it.sx * 0.62, it.sy * 1.2, it.sz * 0.62);
        mtx.compose(pos, q, sc);
      } else if (it.kind === 'ficus') {
        sc.set(it.sx * 1.9, it.sy * 1.05, it.sz * 1.9);
        mtx.compose(pos, q, sc);
      } else if (it.kind === 'broad' || it.kind === 'plane') {
        sc.set(it.sx * 0.78, it.sy * 0.8, it.sz * 0.78);
        mtx.compose(pos, q, sc);
      } else if (it.kind === 'olive') {
        sc.set(it.sx * 1.55, it.sy * 2.1, it.sz * 1.55);
        mtx.compose(pos, q, sc);
      }
      fid = farBatch.addInstance(isTree ? farTreeGid : farBushGid);
      farBatch.setMatrixAt(fid, mtx);
      // Tinta leggermente adattata per distinguere cipressi scuri e ulivi argentati anche sull'impostor.
      if (it.kind === 'cypress' || it.kind === 'ficus') col.setRGB(it.r * 0.78, it.g * 0.85, it.b * 0.78);
      else if (it.kind === 'palm' || it.kind === 'broad' || it.kind === 'plane') col.setRGB(it.r * 1.15, it.g * 1.15, it.b * 1.0);
      else if (it.kind === 'olive') col.setRGB(it.r * 1.12, it.g * 1.12, it.b * 1.05);
      else col.setRGB(it.r, it.g, it.b);
      farBatch.setColorAt(fid, col);
      farBatch.setVisibleAt(fid, false);
    }

    const ck = rKey(Math.floor(it.x / CELL), Math.floor(it.z / CELL));
    let cell = cellMap.get(ck);
    if (!cell) { cell = { sx: 0, sy: 0, sz: 0, n: 0, nearIds: [], farIds: [], farXyz: [] }; cellMap.set(ck, cell); }
    cell.sx += it.x; cell.sy += it.y; cell.sz += it.z; cell.n++;
    cell.nearIds.push(nid);
    if (fid >= 0) { cell.farIds.push(fid); cell.farXyz.push(it.x, it.y, it.z); }
  }

  const cells: Cell[] = [...cellMap.values()].map((k) => {
    const c = new THREE.Vector3(k.sx / k.n, k.sy / k.n, k.sz / k.n);
    // impostor lontani in sottocelle da 60 m per il frustum (16 m: ingombro del pino più grande)
    const far = farBatch && k.farIds.length ? cullCells(farBatch, c, 0, k.farIds, k.farXyz, 16) : [];
    for (const f of far) f.vis = false;
    return { c, nearIds: k.nearIds, near: null, far };
  });
  const sphere = new THREE.Sphere();

  scene.add(nearBatch);
  if (farBatch) scene.add(farBatch);

  return {
    stats: { near: items.length, far: farItemsCount, byKind, lawnTri },
    solid: solidOut,
    update(cam: THREE.Vector3, cullScale = 1, frustum?: THREE.Frustum) {
      const nearR = NEAR_DIST * cullScale + CELL * 0.71;
      const farR = FAR_DIST * cullScale + CELL * 0.71;
      for (const cell of cells) {
        const d = cell.c.distanceTo(cam);
        // vicino: culling per istanza di three (anche per la mappa d'ombra); lontano: solo celle nel campo visivo
        const near = d < nearR, far = !near && d < farR;
        if (near !== cell.near) { for (const id of cell.nearIds) nearBatch.setVisibleAt(id, near); cell.near = near; }
        for (const f of cell.far) {
          const show = far && (!frustum || frustum.intersectsSphere(sphere.set(f.fc, f.br)));
          if (show === f.vis) continue;
          f.vis = show;
          for (const id of f.ids) farBatch!.setVisibleAt(id, show);
        }
      }
    },
  };
}
