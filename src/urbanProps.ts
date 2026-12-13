// Volumetria 3D urbana, micro-arredo italiano, muretti a secco e Porto vivo (Milestone 3); qui anche i posti delle auto in
// sosta in più (extraParkedSpots), che però disegna e rende solide city.ts. Tutto raggruppato in 4 soli BatchedMesh (+3..5 draw call su WebGL2), collegati a `cullScale` (src/graphics.ts),
// compatibili WebGPU + WebGL2 + 3 atmosfere (`nightMix`), e 100% SOLO GRAFICA (fisica e determinismo invariati al bit).
import { isReplacedByLandmark, ISTITUTI } from './landmarks';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uv, texture, float, step, mix, max, vertexColor, positionWorld, mx_noise_float, attribute, batchColor, vec2 } from 'three/tsl';
import { nightMix } from './facades';
import type { CityData } from './city';
import { cullCells, mergeContiguousCells, type CullCell } from './graphics';

type Pt = [number, number];
type P3 = [number, number, number];
type Road3 = { name: string; w: number; pts: P3[]; oneway?: 1; alley?: 1; surf?: 'p' | 'c' };

export type BuiltWallSeg = {
  wi: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  nx: number;
  nz: number;
  hw: number;
  hWall: number;
};

export type UrbanProps = {
  /** Celle di culling: le spegne/accende cullCity (city.ts) insieme alle altre. */
  cull: CullCell[];
  /** Segmenti di muro di cinta realmente costruiti (usati da graffiti.ts per garantire appoggio reale). */
  builtWalls: BuiltWallSeg[];
  stats: {
    awnings: number;
    signs: number;
    balconies: number;
    antennas: number;
    busStops: number;
    furniture: number;
    walls: number;
    boats: number;
    beacons: number;
  };
};

const CELL = 240;

// Hash deterministico (0..1)
function h01(a: number, b: number, salt = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(salt | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function paintGeo(g: THREE.BufferGeometry, hex: string) {
  const ni = g.index ? g.toNonIndexed() : g;
  if (ni !== g) g.dispose();
  const c = new THREE.Color(hex), n = ni.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  ni.deleteAttribute('uv');
  ni.computeVertexNormals();
  return ni;
}

function inPoly([x, z]: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// --- 1) ATLANTE INSEGNE E TENDE PARASOLE (2048x1024, 8x4 celle da 256 px, ZERO marchi reali) ---
// Righe 0..2 (v >= 0.25): insegne luminose, colonna = tipo, riga = una delle 3 attività di fantasia (ticket 47).
// Riga 3 (v < 0.25): tessuti a righe delle tende parasole, pietra dei balconi, metallo scuro/antenne.
// Cella dell'insegna = tipo + 8 × variante.
const SHOP_CELL = {
  BAR: 0,
  PANIFICIO: 1,
  FARMACIA: 2,
  TABACCHI: 3,
  TRATTORIA: 4,
  GELATERIA: 5,
  MODA: 6,
  OTTICA: 7,
  AWN_RED: 24,
  AWN_GREEN: 25,
  AWN_NAVY: 26,
  AWN_OCHRE: 27,
  STONE: 28,
  IRON: 29,
} as const;
// Nomi propri inventati, plausibili a Trapani (controllati: nessuna attività vera di Trapani con questi nomi, niente
// marchi). [riga grande, riga piccola] per tipo, 3 varianti ciascuno.
const SHOP_NAMES: [string, string][][] = [
  [['BAR', 'CUDDUREDDU'], ['CAFFÈ', 'ZIBIBBO'], ['BAR', 'TRE MULINI']],
  [['PANIFICIO', 'GRANU DUCI'], ['FORNO', 'DEL MOLO'], ['PANIFICIO', 'SPIGA E SALE']],
  [['FARMACIA', 'MALVAROSA'], ['FARMACIA', 'CORALLINA'], ['FARMACIA', 'SCIROCCU']],
  [['T TABACCHI', 'ZAGARA'], ['T TABACCHI', 'MARETTA'], ['T TABACCHI', 'PONENTINO']],
  [['OSTERIA', 'CORDA E REMO'], ['TRATTORIA', 'U CUSCUSU'], ['TRATTORIA', 'DU SALINARU']],
  [['GELATERIA', 'BRIOSCIA'], ['GELATI', 'GELSOMINO'], ['GRANITE', 'FICODINDIA']],
  [['BOUTIQUE', 'LIBECCIO'], ['MODA', 'SCIALLE BLU'], ['ATELIER', 'MAESTRALE']],
  [['OTTICA', 'LUMI'], ['OTTICA', 'VEDUTA'], ['LIBRERIA', 'CARTA E MARE']],
];

function shopUV(idx: number) {
  const col = idx % 8, row = Math.floor(idx / 8), pad = 0.008;
  return {
    u0: col / 8 + pad / 2,
    u1: (col + 1) / 8 - pad / 2,
    v0: 1 - (row + 1) / 4 + pad,
    v1: 1 - row / 4 - pad,
  };
}

function mapBoxCell(g: THREE.BufferGeometry, idx: number, fullFace = false) {
  const ni = g.index ? g.toNonIndexed() : g;
  if (ni !== g) g.dispose();
  const { u0, u1, v0, v1 } = shopUV(idx);
  const uvAttr = ni.getAttribute('uv');
  const n = ni.getAttribute('position').count;
  const out = new Float32Array(n * 2);
  const cu = (u0 + u1) * 0.5, cv = (v0 + v1) * 0.5;
  for (let i = 0; i < n; i++) {
    if (fullFace && uvAttr) {
      out[i * 2] = u0 + uvAttr.getX(i) * (u1 - u0);
      out[i * 2 + 1] = v0 + uvAttr.getY(i) * (v1 - v0);
    } else {
      out[i * 2] = cu;
      out[i * 2 + 1] = cv;
    }
  }
  ni.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  ni.setAttribute('cellVar', new THREE.BufferAttribute(new Float32Array(n), 1)); // 0: cella fissa (ferro, pietra)
  ni.deleteAttribute('color');
  ni.computeVertexNormals();
  return ni;
}

function buildShopAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S * 8; canvas.height = S * 4;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cell = (idx: number, fn: (c: CanvasRenderingContext2D) => void) => {
    const col = idx % 8, row = Math.floor(idx / 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * S, row * S, S, S);
    ctx.clip();
    ctx.translate(col * S, row * S);
    fn(ctx);
    ctx.restore();
  };

  const signBoard = (idx: number, bg: string, border: string, fg: string, l1: string, l2?: string, cross = false) => {
    cell(idx, (c) => {
      c.fillStyle = bg; c.fillRect(0, 0, S, S);
      c.strokeStyle = border; c.lineWidth = 10; c.strokeRect(10, 10, S - 20, S - 20);
      if (cross) {
        c.fillStyle = '#18e060';
        c.fillRect(S * 0.14, S * 0.38, S * 0.22, S * 0.24);
        c.fillRect(S * 0.21, S * 0.26, S * 0.08, S * 0.48);
        c.fillStyle = fg;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = '800 32px sans-serif';
        c.fillText(l1, S * 0.65, l2 ? S * 0.40 : S * 0.50, S * 0.56);
        if (l2) { c.font = '700 24px sans-serif'; c.fillText(l2, S * 0.65, S * 0.62, S * 0.56); }
        return;
      }
      c.fillStyle = fg;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (l2) {
        c.font = '800 44px sans-serif';
        c.fillText(l1, S / 2, S * 0.37, S * 0.86);
        c.font = '700 30px sans-serif';
        c.fillText(l2, S / 2, S * 0.69, S * 0.86);
      } else {
        c.font = '800 42px sans-serif';
        c.fillText(l1, S / 2, S * 0.51, S * 0.86);
      }
    });
  };

  const STYLE: [string, string, string][] = [
    ['#5a1d1b', '#e8c47a', '#fff3dc'], ['#6e4920', '#f0d89e', '#fff4da'], ['#f2faf5', '#159848', '#127a3a'], ['#142d5e', '#f2f2ee', '#ffffff'],
    ['#7a2b1f', '#e5b869', '#fff2d8'], ['#1d566e', '#f6d68c', '#fff7e5'], ['#1e222b', '#d4be8e', '#f5ede0'], ['#1c3b5c', '#c8dff2', '#ffffff'],
  ];
  SHOP_NAMES.forEach((names, t) => names.forEach(([l1, l2], v) => signBoard(t + 8 * v, ...STYLE[t], l1, l2, t === SHOP_CELL.FARMACIA)));

  const stripedAwning = (idx: number, c1: string, c2: string) => {
    cell(idx, (c) => {
      const stripes = 8, sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        c.fillStyle = i % 2 === 0 ? c1 : c2;
        c.fillRect(i * sw, 0, sw + 1, S);
      }
      // Bordo inferiore (mantovana) leggermente più scuro
      c.fillStyle = 'rgba(0,0,0,0.16)';
      c.fillRect(0, S * 0.82, S, S * 0.18);
    });
  };
  stripedAwning(SHOP_CELL.AWN_RED, '#8c2824', '#efe5d0');
  stripedAwning(SHOP_CELL.AWN_GREEN, '#295434', '#f0e7d4');
  stripedAwning(SHOP_CELL.AWN_NAVY, '#213a5c', '#f0ece2');
  stripedAwning(SHOP_CELL.AWN_OCHRE, '#b5742c', '#f4ead2');

  cell(SHOP_CELL.STONE, (c) => { c.fillStyle = '#d5c9b0'; c.fillRect(0, 0, S, S); });
  cell(SHOP_CELL.IRON, (c) => { c.fillStyle = '#252a30'; c.fillRect(0, 0, S, S); });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createShopFrontMaterial() {
  const tex = buildShopAtlas();
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.72, metalness: 0.12 });
  // Tende e insegne: una geometria per sagoma, la cella dell'atlante arriva per istanza nell'alfa del colore del
  // BatchedMesh (cella / 32, rgb = 1). Il materiale è opaco: three forza comunque l'alfa a 1.
  const cell = batchColor.a.mul(32).round();
  const u = uv().add(vec2(cell.mod(8).mul(0.125), cell.div(8).floor().mul(-0.25)).mul(attribute('cellVar', 'float')));
  const isSign = step(0.25, u.y); // righe 0..2 = insegne retroilluminate
  const isIron = step(0.625, u.x).mul(step(u.x, 0.75)).mul(step(u.y, 0.25));
  if (tex) mat.colorNode = texture(tex, u);
  else mat.color = new THREE.Color('#c8bea8');
  mat.roughnessNode = mix(float(0.80), float(0.28), isSign);
  mat.metalnessNode = mix(float(0.06), float(0.55), isIron);
  if (tex) {
    const rgb = texture(tex, u).rgb;
    // Insegne accese la sera (e leggero bagliore verde farmacia anche di giorno)
    const isPharm = step(0.25, u.x).mul(step(u.x, 0.375)).mul(isSign);
    const emStrength = mix(isPharm.mul(0.28), float(1.45), nightMix);
    mat.emissiveNode = rgb.mul(isSign).mul(emStrength);
  }
  return mat;
}

// --- Geometrie del BatchedMesh 1: tende parasole, insegne a bandiera/fascia, balconcini 3D, antenne tetto ---
/** Parti che prendono la cella dell'istanza (tessuto della tenda, faccia dell'insegna): costruite sulla cella 0. */
function cellVar(g: THREE.BufferGeometry) {
  g.setAttribute('cellVar', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1));
  return g;
}

function makeAwningGeo() {
  // Tenda sporgente +Z (1.25 m) larga 3.1 m, montata a y=0 (l'istanza la posa a y = base + 2.55 m)
  const top = cellVar(mapBoxCell(new THREE.BoxGeometry(3.1, 0.05, 1.32).rotateX(0.36).translate(0, 0.22, 0.62), 0, true));
  const valance = cellVar(mapBoxCell(new THREE.BoxGeometry(3.1, 0.24, 0.04).translate(0, -0.10, 1.24), 0, true));
  const armL = mapBoxCell(new THREE.BoxGeometry(0.05, 0.05, 1.22).rotateX(0.36).translate(-1.42, 0.16, 0.58), SHOP_CELL.IRON);
  const armR = mapBoxCell(new THREE.BoxGeometry(0.05, 0.05, 1.22).rotateX(0.36).translate(1.42, 0.16, 0.58), SHOP_CELL.IRON);
  const geo = mergeGeometries([top, valance, armL, armR])!;
  [top, valance, armL, armR].forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeFasciaSignGeo() {
  // Insegna scatolata a parete (+Z verso strada, larga 2.6 m, alta 0.52 m, sporgente 0.18 m)
  const box = mapBoxCell(new THREE.BoxGeometry(2.65, 0.54, 0.16).translate(0, 0, 0.08), SHOP_CELL.IRON);
  const { u0, u1, v0, v1 } = shopUV(0);
  const face = new THREE.BufferGeometry();
  const hw = 1.28, hh = 0.24, zf = 0.17;
  face.setAttribute('position', new THREE.Float32BufferAttribute([
    -hw, -hh, zf, hw, -hh, zf, hw, hh, zf,
    -hw, -hh, zf, hw, hh, zf, -hw, hh, zf,
  ], 3));
  face.setAttribute('uv', new THREE.Float32BufferAttribute([
    u0, v0, u1, v0, u1, v1,
    u0, v0, u1, v1, u0, v1,
  ], 2));
  face.computeVertexNormals();
  cellVar(face);
  const geo = mergeGeometries([box, face])!;
  box.dispose(); face.dispose();
  geo.computeBoundingSphere();
  return geo;
}

function makeFlagSignGeo() {
  // Insegna a bandiera bifacciale sporgente perpendicolare alla facciata (+Z da 0.15 a 0.95 m, visibile lungo il viale!)
  const bracket = mapBoxCell(new THREE.BoxGeometry(0.06, 0.06, 0.92).translate(0, 0.34, 0.46), SHOP_CELL.IRON);
  const body = mapBoxCell(new THREE.BoxGeometry(0.10, 0.66, 0.72).translate(0, 0, 0.56), SHOP_CELL.IRON);
  const { u0, u1, v0, v1 } = shopUV(0);
  const faces = new THREE.BufferGeometry();
  const x = 0.056, z0 = 0.22, z1 = 0.90, y0 = -0.30, y1 = 0.30;
  faces.setAttribute('position', new THREE.Float32BufferAttribute([
    // faccia +X (visibile da destra lungo la via)
    x, y0, z1, x, y0, z0, x, y1, z0,
    x, y0, z1, x, y1, z0, x, y1, z1,
    // faccia -X (visibile da sinistra lungo la via)
    -x, y0, z0, -x, y0, z1, -x, y1, z1,
    -x, y0, z0, -x, y1, z1, -x, y1, z0,
  ], 3));
  faces.setAttribute('uv', new THREE.Float32BufferAttribute([
    u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1,
    u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1,
  ], 2));
  faces.computeVertexNormals();
  cellVar(faces);
  const geo = mergeGeometries([bracket, body, faces])!;
  bracket.dispose(); body.dispose(); faces.dispose();
  geo.computeBoundingSphere();
  return geo;
}

function makeBalconyGeo() {
  // Balconcino 3D sporgente 0.68 m con soletta in pietra, 2 mensole e ringhiera in ferro battuto (largo 2.4 m)
  const slab = mapBoxCell(new THREE.BoxGeometry(2.45, 0.16, 0.72).translate(0, 0, 0.34), SHOP_CELL.STONE);
  const corbL = mapBoxCell(new THREE.BoxGeometry(0.16, 0.30, 0.56).translate(-0.92, -0.22, 0.26), SHOP_CELL.STONE);
  const corbR = mapBoxCell(new THREE.BoxGeometry(0.16, 0.30, 0.56).translate(0.92, -0.22, 0.26), SHOP_CELL.STONE);
  const railTop = mapBoxCell(new THREE.BoxGeometry(2.42, 0.05, 0.05).translate(0, 0.96, 0.66), SHOP_CELL.IRON);
  const railL = mapBoxCell(new THREE.BoxGeometry(0.05, 0.05, 0.68).translate(-1.19, 0.96, 0.34), SHOP_CELL.IRON);
  const railR = mapBoxCell(new THREE.BoxGeometry(0.05, 0.05, 0.68).translate(1.19, 0.96, 0.34), SHOP_CELL.IRON);
  const posts: THREE.BufferGeometry[] = [];
  for (let i = -3; i <= 3; i++) {
    posts.push(mapBoxCell(new THREE.BoxGeometry(0.035, 0.92, 0.035).translate(i * 0.38, 0.50, 0.66), SHOP_CELL.IRON));
  }
  const parts = [slab, corbL, corbR, railTop, railL, railR, ...posts];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeAntennaGeo() {
  // Palo antenna TV + 2 bracci trasversali + parabola satellitare siciliana sul tetto
  const mast = mapBoxCell(new THREE.CylinderGeometry(0.025, 0.035, 3.2, 5).translate(0, 1.6, 0), SHOP_CELL.IRON);
  const cross1 = mapBoxCell(new THREE.BoxGeometry(1.1, 0.03, 0.03).translate(0, 3.05, 0), SHOP_CELL.IRON);
  const cross2 = mapBoxCell(new THREE.BoxGeometry(0.75, 0.03, 0.03).translate(0, 2.75, 0.25), SHOP_CELL.IRON);
  const dish = mapBoxCell(new THREE.CylinderGeometry(0.42, 0.12, 0.16, 8).rotateX(1.15).translate(0.18, 1.9, 0.22), SHOP_CELL.STONE);
  const geo = mergeGeometries([mast, cross1, cross2, dish])!;
  [mast, cross1, cross2, dish].forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

// --- 2) GEOMETRIE MICRO-ARREDO (BatchedMesh 2, vertex colors) ---
function makeBusShelterGeo() {
  // Pensilina bus italiana (3.4 × 1.35 × 2.55 m): telaio antracite, tettoia curva, vetro azzurrato, panca e palo BUS blu
  const p1 = paintGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.45, 5).translate(-1.5, 1.22, -0.55), '#384048');
  const p2 = paintGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.45, 5).translate(1.5, 1.22, -0.55), '#384048');
  const back = paintGeo(new THREE.BoxGeometry(2.92, 1.85, 0.05).translate(0, 1.25, -0.55), '#7ea4be');
  const roof = paintGeo(new THREE.BoxGeometry(3.45, 0.10, 1.45).rotateX(-0.08).translate(0, 2.46, 0.02), '#48525c');
  const bench = paintGeo(new THREE.BoxGeometry(2.2, 0.08, 0.42).translate(0, 0.48, -0.28), '#9b6b42');
  const totem = paintGeo(new THREE.BoxGeometry(0.12, 2.7, 0.12).translate(1.88, 1.35, 0.15), '#384048');
  const sign = paintGeo(new THREE.BoxGeometry(0.46, 0.62, 0.06).translate(1.88, 2.38, 0.15), '#1458a8');
  const stripe = paintGeo(new THREE.BoxGeometry(0.48, 0.14, 0.07).translate(1.88, 2.48, 0.15), '#f2c12e');
  const parts = [p1, p2, back, roof, bench, totem, sign, stripe];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeBenchGeo() {
  const seat = paintGeo(new THREE.BoxGeometry(1.75, 0.07, 0.46).translate(0, 0.45, 0), '#8c5d37');
  const back = paintGeo(new THREE.BoxGeometry(1.75, 0.36, 0.06).rotateX(-0.22).translate(0, 0.76, -0.22), '#7d5230');
  const legL = paintGeo(new THREE.BoxGeometry(0.08, 0.46, 0.44).translate(-0.72, 0.23, 0), '#2c3238');
  const legR = paintGeo(new THREE.BoxGeometry(0.08, 0.46, 0.44).translate(0.72, 0.23, 0), '#2c3238');
  const geo = mergeGeometries([seat, back, legL, legR])!;
  [seat, back, legL, legR].forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makePlanterGeo() {
  const box = paintGeo(new THREE.BoxGeometry(1.15, 0.56, 0.72).translate(0, 0.28, 0), '#c8beaa');
  const rim = paintGeo(new THREE.BoxGeometry(1.24, 0.08, 0.80).translate(0, 0.56, 0), '#dfd6c4');
  const bush1 = paintGeo(new THREE.IcosahedronGeometry(0.44, 0).scale(1.15, 0.75, 0.9).translate(-0.18, 0.78, 0), '#3d6b30');
  const bush2 = paintGeo(new THREE.IcosahedronGeometry(0.38, 0).scale(1.1, 0.8, 0.95).translate(0.24, 0.74, 0.04), '#4d7c3a');
  const fl1 = paintGeo(new THREE.IcosahedronGeometry(0.14, 0).translate(-0.12, 1.02, 0.14), '#d84e72');
  const fl2 = paintGeo(new THREE.IcosahedronGeometry(0.13, 0).translate(0.28, 0.96, -0.06), '#e56888');
  const parts = [box, rim, bush1, bush2, fl1, fl2];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeDehorsGeo() {
  // Ombrellone da bar siciliano + tavolino + 2 sedie
  const pole = paintGeo(new THREE.CylinderGeometry(0.04, 0.045, 2.35, 5).translate(0, 1.18, 0), '#543c2a');
  const canopy = paintGeo(new THREE.ConeGeometry(1.48, 0.45, 8).translate(0, 2.38, 0), '#f2ead8');
  const tableTop = paintGeo(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 8).translate(0, 0.74, 0), '#e5dcc8');
  const tableLeg = paintGeo(new THREE.CylinderGeometry(0.05, 0.16, 0.72, 5).translate(0, 0.36, 0), '#2b3036');
  const ch1 = paintGeo(new THREE.BoxGeometry(0.42, 0.44, 0.42).translate(-0.72, 0.22, 0.12), '#5c412d');
  const ch2 = paintGeo(new THREE.BoxGeometry(0.42, 0.44, 0.42).translate(0.72, 0.22, -0.12), '#5c412d');
  const parts = [pole, canopy, tableTop, tableLeg, ch1, ch2];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeTerracottaPotGeo() {
  // Vaso in terracotta siciliano per i vicoli del Borgo di Erice
  const pot = paintGeo(new THREE.CylinderGeometry(0.32, 0.20, 0.52, 7).translate(0, 0.26, 0), '#b85c38');
  const rim = paintGeo(new THREE.CylinderGeometry(0.36, 0.34, 0.08, 7).translate(0, 0.50, 0), '#c86a44');
  const plant = paintGeo(new THREE.IcosahedronGeometry(0.34, 0).scale(1.0, 0.88, 1.0).translate(0, 0.76, 0), '#3f6b32');
  const flower = paintGeo(new THREE.IcosahedronGeometry(0.13, 0).translate(0.08, 0.98, 0.08), '#d63e3e');
  const geo = mergeGeometries([pot, rim, plant, flower])!;
  [pot, rim, plant, flower].forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeBollardGeo() {
  // Bitta portuale in ghisa scura lungo le banchine
  const base = paintGeo(new THREE.CylinderGeometry(0.24, 0.30, 0.14, 7).translate(0, 0.07, 0), '#353a40');
  const post = paintGeo(new THREE.CylinderGeometry(0.14, 0.17, 0.46, 7).translate(0, 0.34, 0), '#2b3036');
  const cap = paintGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.12, 7).translate(0, 0.60, 0), '#3a4048');
  const geo = mergeGeometries([base, post, cap])!;
  [base, post, cap].forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

// --- 3) GEOMETRIE PORTO DI TRAPANI VIVO (BatchedMesh 4, vertex colors + luci emissive fari) ---
function makeTrawlerGeo() {
  // Peschereccio trapanese (12 m): scafo blu/bianco con fascia rossa, timoneria, albero con boma
  const hull = paintGeo(new THREE.BoxGeometry(3.4, 1.35, 10.5).translate(0, 0.55, 0), '#254a73');
  const bow = paintGeo(new THREE.ConeGeometry(2.1, 3.2, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1.12, 0.62, 1).translate(0, 0.60, 6.8), '#254a73');
  const deck = paintGeo(new THREE.BoxGeometry(3.52, 0.26, 10.6).translate(0, 1.28, 0), '#efeae0');
  const cabin = paintGeo(new THREE.BoxGeometry(2.3, 1.9, 3.2).translate(0, 2.25, -1.5), '#f2eee6');
  const glass = paintGeo(new THREE.BoxGeometry(2.38, 0.58, 1.5).translate(0, 2.65, -0.55), '#1e3a4c');
  const mast = paintGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 5).translate(0, 3.8, 1.2), '#c88c38');
  const boom = paintGeo(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 5).rotateX(1.15).translate(0, 3.5, 3.0), '#b87d30');
  const parts = [hull, bow, deck, cabin, glass, mast, boom];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeHydrofoilGeo() {
  // Aliscafo veloce per le Egadi (24 m): scafo slanciato bianco/blu, cabina panoramica scura, fumaiolo
  const hull = paintGeo(new THREE.BoxGeometry(5.2, 1.6, 19.5).translate(0, 0.65, 0), '#f2f4f7');
  const stripe = paintGeo(new THREE.BoxGeometry(5.32, 0.45, 19.6).translate(0, 0.85, 0), '#17569b');
  const bow = paintGeo(new THREE.ConeGeometry(3.2, 5.2, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1.15, 0.55, 1).translate(0, 0.72, 12.2), '#f2f4f7');
  const cabin = paintGeo(new THREE.BoxGeometry(4.4, 2.0, 13.0).translate(0, 2.35, -0.8), '#eef2f5');
  const windows = paintGeo(new THREE.BoxGeometry(4.52, 0.72, 11.4).translate(0, 2.55, -0.5), '#1a3247');
  const bridge = paintGeo(new THREE.BoxGeometry(3.4, 1.05, 3.6).translate(0, 3.8, 1.2), '#f5f7fa');
  const bGlass = paintGeo(new THREE.BoxGeometry(3.5, 0.50, 2.4).translate(0, 3.9, 1.9), '#162c3d');
  const funnel = paintGeo(new THREE.BoxGeometry(1.4, 1.2, 2.2).translate(0, 3.85, -4.8), '#d64528');
  const parts = [hull, stripe, bow, cabin, windows, bridge, bGlass, funnel];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeSailboatGeo() {
  // Barca a vela / cabinato turistico (9 m): scafo bianco, tuga, albero alto in alluminio
  const hull = paintGeo(new THREE.BoxGeometry(2.5, 0.95, 7.6).translate(0, 0.42, 0), '#f3f1eb');
  const bow = paintGeo(new THREE.ConeGeometry(1.6, 2.4, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1.1, 0.55, 1).translate(0, 0.46, 5.0), '#f3f1eb');
  const cabin = paintGeo(new THREE.BoxGeometry(1.75, 0.72, 3.4).translate(0, 1.15, -0.4), '#e8e4da');
  const mast = paintGeo(new THREE.CylinderGeometry(0.05, 0.08, 9.2, 5).translate(0, 5.2, 0.4), '#b8c0c8');
  const spread = paintGeo(new THREE.BoxGeometry(1.8, 0.05, 0.05).translate(0, 6.4, 0.4), '#b8c0c8');
  const boom = paintGeo(new THREE.CylinderGeometry(0.045, 0.05, 3.4, 4).rotateX(Math.PI / 2).translate(0, 2.2, -1.3), '#adb5bd');
  const parts = [hull, bow, cabin, mast, spread, boom];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function makeBeaconGeo(red: boolean) {
  // Faro d'imboccatura del porto (rosso a sinistra / verde a destra entrando) con lanterna emissiva (codificata con colore saturo)
  const base = paintGeo(new THREE.CylinderGeometry(0.95, 1.25, 4.2, 8).translate(0, 2.1, 0), '#ece9e0');
  const band = paintGeo(new THREE.CylinderGeometry(1.0, 1.05, 1.5, 8).translate(0, 3.4, 0), red ? '#c92a24' : '#1b8a42');
  const cap = paintGeo(new THREE.CylinderGeometry(1.1, 1.1, 0.25, 8).translate(0, 4.3, 0), '#353a40');
  // Lanterna satura pura: il materiale TSL del porto rende emissivi i vertici rosso/verde puri!
  const lamp = paintGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.85, 8).translate(0, 4.85, 0), red ? '#ff0808' : '#08ff38');
  const roof = paintGeo(new THREE.ConeGeometry(0.65, 0.55, 8).translate(0, 5.55, 0), '#2a2e33');
  const parts = [base, band, cap, lamp, roof];
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

function createHarborMaterial() {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.18 });
  const vc = vertexColor().rgb;
  mat.colorNode = vc;
  // Rileva le lanterne dei fari d'imboccatura (rosso puro o verde puro) e le illumina forte giorno e notte!
  const isRedBeacon = step(0.88, vc.r).mul(step(vc.g, 0.05)).mul(step(vc.b, 0.05));
  const isGreenBeacon = step(0.88, vc.g).mul(step(vc.r, 0.05)).mul(step(vc.b, 0.08));
  const beaconGlow = max(isRedBeacon, isGreenBeacon);
  // Caldo bagliore dalle finestre dei pescherecci/aliscafi di sera
  mat.emissiveNode = vc.mul(beaconGlow).mul(mix(float(1.6), float(4.2), nightMix));
  return mat;
}

// --- 4) MURETTI A SECCO SICILIANI (da OSM barrier=wall|retaining_wall) ---
function buildWallsMesh(
  walls: Pt[][],
  level: (x: number, z: number) => number,
  onDrive: (x: number, z: number) => boolean,
  cullBatches: CullCell[],
) {
  if (!walls.length) return { obj: null as THREE.Object3D | null, count: 0 };
  // Raggruppa segmenti dei muretti per cella 250 m in un solo BatchedMesh
  const byCell = new Map<string, { pos: number[]; col: number[] }>();
  const cDry1 = new THREE.Color('#b6aa94'), cDry2 = new THREE.Color('#9f9480'), cTop = new THREE.Color('#cfc4ae');
  let segCount = 0;
  const builtWalls: BuiltWallSeg[] = [];

  const pushQuad = (buf: { pos: number[]; col: number[] }, a: number[], b: number[], c: number[], d: number[], col: THREE.Color) => {
    buf.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let k = 0; k < 6; k++) buf.col.push(col.r, col.g, col.b);
  };

  for (let wi = 0; wi < walls.length; wi++) {
    const pts = walls[wi];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1.5 || len > 180) continue;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      // Mai sopra una carreggiata stradale
      if (onDrive(mx, mz) || onDrive(ax, az) || onDrive(bx, bz)) continue;
      // Suddivide i tratti lunghi in pezzi da ~12 m così il muretto segue il profilo del pendio
      const steps = Math.max(1, Math.ceil(len / 12));
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const hw = mx > 1200 ? 0.24 : 0.18; // muretti a secco più spessi a Casa Santa / SP31 / Erice
      // Muri di cinta industriali/portuali (Via Isola Zavorra wi=2/6, Via Libica wi=7): recinzione alta 2,25 m (ticket 53)
      const hWall = wi === 2 || wi === 6 || wi === 7 ? 2.25 : mx > 4500 ? 1.35 : mx > 1200 ? 1.15 : 1.05;
      const col = (wi + i) % 2 === 0 ? cDry1 : cDry2;

      for (let s = 0; s < steps; s++) {
        const f0 = s / steps, f1 = (s + 1) / steps;
        const x0 = ax + (bx - ax) * f0, z0 = az + (bz - az) * f0;
        const x1 = ax + (bx - ax) * f1, z1 = az + (bz - az) * f1;
        const smx = (x0 + x1) * 0.5, smz = (z0 + z1) * 0.5;
        if (onDrive(smx, smz)) continue;
        const y0 = level(x0, z0) - 0.25, y1 = level(x1, z1) - 0.25;
        const k = `${Math.floor(smx / CELL)},${Math.floor(smz / CELL)}`;
        let buf = byCell.get(k);
        if (!buf) { buf = { pos: [], col: [] }; byCell.set(k, buf); }

        const a0 = [x0 + nx * hw, y0, z0 + nz * hw], b0 = [x1 + nx * hw, y1, z1 + nz * hw];
        const a1 = [x0 - nx * hw, y0, z0 - nz * hw], b1 = [x1 - nx * hw, y1, z1 - nz * hw];
        const A0 = [a0[0], y0 + hWall, a0[2]], B0 = [b0[0], y1 + hWall, b0[2]];
        const A1 = [a1[0], y0 + hWall, a1[2]], B1 = [b1[0], y1 + hWall, b1[2]];
        pushQuad(buf, a0, b0, B0, A0, col);
        pushQuad(buf, b1, a1, A1, B1, col);
        pushQuad(buf, A0, B0, B1, A1, cTop);
        builtWalls.push({ wi, x0, z0, x1, z1, y0, y1, nx, nz, hw, hWall });
        segCount++;
      }
    }
  }

  if (!byCell.size) return { obj: null, count: 0, builtWalls };
  let totalVerts = 0;
  for (const b of byCell.values()) totalVerts += b.pos.length / 3;

  // Materiale pietra a secco in TSL con grana calcarea
  const wallMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0.02, side: THREE.DoubleSide });
  const stoneNoise = mx_noise_float(positionWorld.mul(1.9)).mul(0.14);
  wallMat.colorNode = vertexColor().rgb.mul(float(1).add(stoneNoise));

  const bm = new THREE.BatchedMesh(byCell.size, totalVerts, 0, wallMat);
  bm.name = 'muretti';
  // senza ombre: frustum culling per cella in cullCity, niente culling per istanza a ogni frame
  bm.castShadow = false; bm.receiveShadow = true; bm.frustumCulled = false; bm.sortObjects = false; bm.perObjectFrustumCulled = false;
  mergeContiguousCells(bm);
  const rows = [...byCell].map(([k, b]) => { const [x, z] = k.split(',').map(Number); return { x, z, b }; }).sort((a, b) => a.z - b.z || a.x - b.x);
  for (const { b } of rows) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const gid = bm.addGeometry(g), iid = bm.addInstance(gid);
    const c = g.boundingSphere!.center.clone();
    cullBatches.push({ bm, ids: [iid], c, r: 420 + CELL * 0.71, vis: true, fc: c, br: g.boundingSphere!.radius });
    g.dispose();
  }
  return { obj: bm, count: segCount, builtWalls };
}

/** Costruisce tutti gli elementi 3D urbani, arredo, muretti, porto vivo e auto parcheggiate grafiche della Milestone 3. */
export function buildUrbanProps(
  data: CityData,
  roads: Road3[],
  scene: THREE.Scene,
  level: (x: number, z: number) => number,
  onDrive: (x: number, z: number) => boolean,
  seaY: number,
): UrbanProps {
  const cullBatches: CullCell[] = [];
  const stats = {
    awnings: 0, signs: 0, balconies: 0, antennas: 0,
    busStops: 0, furniture: 0, walls: 0, boats: 0, beacons: 0,
  };

  // Griglia strade urbane principali per orientare facciate, fermate bus e micro-arredo
  const RG = 35;
  type RSeg = { ax: number; az: number; bx: number; bz: number; w: number; name: string; surf?: 'p' | 'c'; oneway?: 1 };
  const rGrid = new Map<number, RSeg[]>();
  const rKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (const r of roads) {
    if (r.pts.length < 2) continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const seg: RSeg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], w: r.w, name: r.name, surf: r.surf, oneway: r.oneway };
      const pad = r.w / 2 + 12;
      for (let cz = Math.floor((Math.min(a[1], b[1]) - pad) / RG); cz <= Math.floor((Math.max(a[1], b[1]) + pad) / RG); cz++) {
        for (let cx = Math.floor((Math.min(a[0], b[0]) - pad) / RG); cx <= Math.floor((Math.max(a[0], b[0]) + pad) / RG); cx++) {
          const k = rKey(cx, cz);
          (rGrid.get(k) ?? rGrid.set(k, []).get(k)!).push(seg);
        }
      }
    }
  }

  const nearestRoad = (x: number, z: number, maxD = 16) => {
    const list = rGrid.get(rKey(Math.floor(x / RG), Math.floor(z / RG)));
    if (!list) return null;
    let best: { seg: RSeg; d: number; qx: number; qz: number; ux: number; uz: number } | null = null;
    for (const seg of list) {
      const dx = seg.bx - seg.ax, dz = seg.bz - seg.az, l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2);
      const t = Math.max(0, Math.min(1, ((x - seg.ax) * dx + (z - seg.az) * dz) / l2));
      const qx = seg.ax + dx * t, qz = seg.az + dz * t;
      const d = Math.hypot(x - qx, z - qz);
      if (d < maxD && (!best || d < best.d)) best = { seg, d, qx, qz, ux: dx / l, uz: dz / l };
    }
    return best;
  };

  const isMainStreet = (name: string, x: number, z: number) =>
    /Fardella|Corso Vittorio Emanuele|Torrearsa|Garibaldi|Lungomare|Dante Alighieri|Regina Elena|Ammiraglio Staiti|Manzoni|Regina Margherita|Vittorio Emanuele/i.test(name)
    || (x > -800 && x < 750 && Math.abs(z) < 220);

  // Helper per registrare istanze in un BatchedMesh con culling per cella 240 m
  const addInstancedBatch = (
    geos: Map<string, THREE.BufferGeometry>,
    mat: THREE.Material,
    items: { kind: string; x: number; y: number; z: number; yaw: number; sc?: number; col?: string; cell?: number }[],
    nearDist: number,
    castShadow = false,
    name = '',
  ) => {
    if (!items.length) return;
    const used = new Set(items.map((it) => it.kind));
    let maxVerts = 0;
    for (const k of used) maxVerts += geos.get(k)!.getAttribute('position').count;
    const bm = new THREE.BatchedMesh(items.length, maxVerts, 0, mat);
    bm.name = name;
    bm.castShadow = castShadow; bm.receiveShadow = true; bm.frustumCulled = false; bm.sortObjects = false;
    bm.perObjectFrustumCulled = castShadow; // senza ombre basta il frustum per cella di cullCity
    let pad = 0;
    for (const k of used) { const g = geos.get(k)!; g.computeBoundingSphere(); pad = Math.max(pad, g.boundingSphere!.center.length() + g.boundingSphere!.radius); }
    const gids = new Map<string, number>();
    for (const k of used) gids.set(k, bm.addGeometry(geos.get(k)!));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), cell = new THREE.Vector4(1, 1, 1, 1);
    const byCell = new Map<string, { ids: number[]; sx: number; sy: number; sz: number; xyz: number[] }>();

    // Per tipo (sort stabile): su WebGPU solo le istanze consecutive con la stessa geometria finiscono nella stessa draw call.
    for (const it of [...items].sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0))) {
      const iid = bm.addInstance(gids.get(it.kind)!);
      bm.setMatrixAt(iid, m4.compose(pv.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.yaw), sv.setScalar(it.sc ?? 1)));
      if (it.col) bm.setColorAt(iid, col.set(it.col));
      if (it.cell !== undefined) bm.setColorAt(iid, cell.setW(it.cell / 32));
      const ck = `${Math.floor(it.x / CELL)},${Math.floor(it.z / CELL)}`;
      let b = byCell.get(ck);
      if (!b) { b = { ids: [], sx: 0, sy: 0, sz: 0, xyz: [] }; byCell.set(ck, b); }
      b.ids.push(iid); b.sx += it.x; b.sy += it.y; b.sz += it.z; b.xyz.push(it.x, it.y, it.z);
    }
    for (const b of byCell.values()) {
      const n = b.ids.length, c = new THREE.Vector3(b.sx / n, b.sy / n, b.sz / n);
      cullBatches.push(...cullCells(bm, c, nearDist + CELL * 0.71, b.ids, b.xyz, pad * 1.3)); // sc fino a 1,12
    }
    scene.add(bm);
  };

  // =========================================================================
  // 1) VOLUMETRIA 3D SUI FRONTI EDIFICI (tende, insegne, balconcini, antenne)
  // =========================================================================
  const shopItems: { kind: string; x: number; y: number; z: number; yaw: number; sc?: number; cell?: number }[] = [];
  // Campate candidate per un'insegna: si decide dopo, tutte insieme (distribuzione del ticket 47).
  type Bay = { bi: number; x: number; z: number; y: number; yaw: number; tx: number; tz: number; nx: number; nz: number; rb: number; clearance: number; mainSt: boolean; cat?: string; prob: number };
  const bays: Bay[] = [];
  const furnItems: { kind: string; x: number; y: number; z: number; yaw: number; sc?: number }[] = [];

  // Categoria OSM (lettere di fetch-osm) → tipo d'insegna; 'g' (altri negozi) e 'b' si dividono fra due tipi.
  const typeForCat = (cat: string, r: number): number => {
    const C = SHOP_CELL;
    if (cat === 'f') return C.FARMACIA;
    if (cat === 'b') return r < 0.65 ? C.BAR : C.GELATERIA;
    if (cat === 'r') return C.TRATTORIA;
    if (cat === 'a') return C.PANIFICIO;
    if (cat === 'w') return C.MODA;
    if (cat === 'o') return C.OTTICA;
    return r < 0.45 ? C.TABACCHI : C.OTTICA;
  };
  const awnKinds = ['awn_red', 'awn_green', 'awn_navy', 'awn_ochre'];

  // Scansiona i lati degli edifici rivolti verso strade principali / negozi reali
  data.buildings.forEach((b, bi) => {
    const pts = b.pts;
    if (pts.length < 3) return;
    let cx = 0, cz = 0;
    for (const [px, pz] of pts) { cx += px; cz += pz; }
    cx /= pts.length; cz /= pts.length;
    // niente balconi, tende, insegne o antenne su chiese, landmark modellati, pensiline benzinai e padiglioni dentro le ville
    // (ticket 66), carcere e ospedale (ticket 67)
    const inVilla = (data.villas ?? []).some((v) => inPoly([cx, cz], v.pts)) || ISTITUTI.some((s) => inPoly([cx, cz], s.poly));
    if (b.k === 'h' || inVilla || isReplacedByLandmark(cx, cz) || (b.h <= 6.8 && (data.fuels ?? []).some(([fx, fz]) => Math.hypot(cx - fx, cz - fz) < 9.5))) return;
    const isErice = cx > 4200;
    const isCentro = cx < -1000;
    const isFardellaZone = cx >= -1000 && cx <= 1200;
    const yBase = level(cx, cz);

    // Antenne TV / parabole sui tetti (città e Casa Santa, ~38% dei palazzi)
    const ra = h01(bi, 17, 1);
    if (!isErice && b.h >= 8 && ra < 0.42 && inPoly([cx, cz], pts)) {
      const ox = (h01(bi, 19, 2) - 0.5) * 2.5, oz = (h01(bi, 23, 3) - 0.5) * 2.5;
      if (inPoly([cx + ox, cz + oz], pts)) {
        shopItems.push({ kind: 'antenna', x: cx + ox, y: yBase + b.h, z: cz + oz, yaw: ra * Math.PI * 2 });
        stats.antennas++;
      }
    }

    // Esamina ciascun lato della facciata
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 4.5) continue;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      // Normale uscente dal poligono edificio
      let nx = -(bz - az) / len, nz = (bx - ax) / len;
      if (inPoly([mx + nx * 0.6, mz + nz * 0.6], pts)) { nx = -nx; nz = -nz; }

      const nr = nearestRoad(mx + nx * 1.5, mz + nz * 1.5, 13);
      if (!nr) continue;
      // Il lato deve guardare verso la strada (non verso un cortile interno)
      const toRx = nr.qx - mx, toRz = nr.qz - mz, toRl = Math.hypot(toRx, toRz) || 1;
      if ((toRx * nx + toRz * nz) / toRl < 0.55) continue;
      const clearance = toRl - nr.seg.w / 2;
      if (clearance < 1.1) continue; // marciapiede troppo stretto

      const yaw = Math.atan2(nx, nz); // +Z locale = verso la strada!
      const mainSt = isMainStreet(nr.seg.name, mx, mz);
      const hasRealShop = Boolean(b.s) || b.k === 'c';
      const yWall = level(mx + nx * 0.4, mz + nz * 0.4);

      // Borgo di Erice: vasi in terracotta lungo i fronti in pietra!
      if (isErice) {
        if (clearance >= 1.35 && len >= 6 && h01(bi, i, 77) < 0.48) {
          const px = mx + nx * 0.45, pz = mz + nz * 0.45;
          if (!onDrive(px, pz)) {
            furnItems.push({ kind: 'pot', x: px, y: yWall, z: pz, yaw });
            stats.furniture++;
          }
        }
        continue;
      }

      // Solo sui viali principali o edifici con negozi reali OSM
      if (!mainSt && !hasRealShop) continue;
      const rEdge = h01(bi, i, 31);
      const stepBay = 7.6;
      const nBays = Math.min(4, Math.max(1, Math.floor((len - 1.5) / stepBay)));
      const tx = (bx - ax) / len, tz = (bz - az) / len;

      for (let k = 0; k < nBays; k++) {
        const frac = (k + 0.5) / nBays;
        const fx = ax + (bx - ax) * frac, fz = az + (bz - az) * frac;
        const rb = h01(bi * 13 + i, k, 41);

        // Tenda parasole sporgente al piano terra (solo se sporgenza 1.25 m resta fuori carreggiata!)
        if ((hasRealShop || isFardellaZone || isCentro) && clearance >= 1.65 && rb < (hasRealShop ? 0.62 : 0.34)) {
          const tipX = fx + nx * 1.25, tipZ = fz + nz * 1.25;
          if (!onDrive(tipX, tipZ)) {
            const awn = b.s === 'f' ? 'awn_green' : awnKinds[Math.floor(h01(bi, k, 53) * awnKinds.length)];
            shopItems.push({ kind: awn, x: fx + nx * 0.04, y: yWall + 2.55, z: fz + nz * 0.04, yaw });
            stats.awnings++;
          }
        }

        // Insegna 3D (a bandiera o a fascia): qui solo la candidata, il tipo si sceglie dopo (ticket 47)
        bays.push({ bi, x: fx, z: fz, y: yWall, yaw, tx, tz, nx, nz, rb, clearance, mainSt, cat: b.s, prob: (hasRealShop || isFardellaZone) ? (hasRealShop ? 0.72 : 0.40) : 0 });

        // Balconcino 3D sporgente ai piani superiori su Via Fardella & Corso Vittorio Emanuele (silhouette viva!)
        if (mainSt && b.h >= 9.5 && clearance >= 1.45 && (k % 2 === 0) && rEdge < 0.58) {
          const maxFloors = Math.min(3, Math.floor((b.h - 3.6) / 3.4));
          for (let fl = 1; fl <= maxFloors; fl++) {
            if (h01(bi, fl * 7 + k, 91) < 0.62) {
              shopItems.push({ kind: 'balcony', x: fx + nx * 0.02, y: yWall + fl * (isCentro ? 3.55 : 3.25), z: fz + nz * 0.02, yaw });
              stats.balconies++;
            }
          }
        }
      }
    }
  });

  // Insegne (ticket 47). Prima le attività vere: un POI OSM (shop/amenity) dà il suo tipo, senza nome vero, alla campata
  // più vicina entro 12 m; un edificio taggato ne prende una sola (prima ogni campata di ogni lato: file di farmacie).
  // Poi le altre campate col sorteggio di prima, e sui viali principali una ogni 20 m dove non c'è niente
  // (nessun tratto vuoto oltre ~40 m). Mai lo stesso tipo entro 16 m (≈ i 2 negozi vicini), farmacie a ≥ 150 m l'una
  // dall'altra. Deterministico: ordine fisso dei dati e semi h01.
  {
    const G = 40, gk = (x: number, z: number) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
    const bayGrid = new Map<string, number[]>(), placed = new Map<string, { x: number; z: number; t: number }[]>();
    bays.forEach((b, i) => { const k = gk(b.x, b.z); (bayGrid.get(k) ?? bayGrid.set(k, []).get(k)!).push(i); });
    const near = (x: number, z: number, r: number, fn: (p: { x: number; z: number; t: number }) => boolean) => {
      const n = Math.ceil(r / G), cx = Math.floor(x / G), cz = Math.floor(z / G);
      for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) for (const p of placed.get(`${cx + dx},${cz + dz}`) ?? []) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r && fn(p)) return true;
      return false;
    };
    const taken = new Set<number>();
    const place = (i: number, want: number) => {
      const b = bays[i];
      const ok = (t: number) => !near(b.x, b.z, 16, (p) => p.t === t) && (t !== SHOP_CELL.FARMACIA || !near(b.x, b.z, 150, (p) => p.t === t));
      let t = want;
      // tipo occupato nei dintorni: il primo libero a partire da uno a caso (farmacia esclusa dal giro)
      for (let j = 0, r0 = Math.floor(h01(i, 7, 67) * 7); !ok(t) && j < 7; j++) t = [0, 1, 3, 4, 5, 6, 7][(r0 + j) % 7];
      if (!ok(t)) return;
      const k = gk(b.x, b.z);
      (placed.get(k) ?? placed.set(k, []).get(k)!).push({ x: b.x, z: b.z, t });
      taken.add(i);
      const flag = t === SHOP_CELL.FARMACIA || (b.rb < 0.38 && b.clearance >= 1.45);
      shopItems.push({
        kind: flag ? 'sign_flag' : 'sign', cell: t + 8 * Math.floor(h01(i, 5, 71) * 3),
        x: b.x + (flag ? b.tx * 1.2 : 0) + b.nx * 0.05, y: b.y + (flag ? 3.25 : 2.75), z: b.z + (flag ? b.tz * 1.2 : 0) + b.nz * 0.05, yaw: b.yaw,
      });
      stats.signs++;
    };
    const closestBay = (x: number, z: number, r: number, pick: (i: number) => boolean) => {
      let best = -1, bd = r * r;
      const cx = Math.floor(x / G), cz = Math.floor(z / G);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const i of bayGrid.get(`${cx + dx},${cz + dz}`) ?? []) {
        const d = (bays[i].x - x) ** 2 + (bays[i].z - z) ** 2;
        if (d < bd && !taken.has(i) && pick(i)) { bd = d; best = i; }
      }
      return best;
    };
    const tagged = new Set<number>();
    (data.pois ?? []).forEach(([px, pz, cat], pi) => {
      const i = closestBay(px, pz, 12, () => true);
      if (i >= 0) { tagged.add(bays[i].bi); place(i, typeForCat(cat, h01(pi, 3, 61))); }
    });
    bays.forEach((b, i) => { if (b.cat && !tagged.has(b.bi)) { tagged.add(b.bi); place(i, typeForCat(b.cat, h01(i, 3, 61))); } });
    const pool = [0, 1, 3, 4, 5, 6, 7]; // farmacie solo da OSM, come le vetrine di facades.ts
    bays.forEach((b, i) => { if (!taken.has(i) && b.rb < b.prob) place(i, pool[Math.floor(h01(i, 9, 61) * 7)]); });
    bays.forEach((b, i) => { if (!taken.has(i) && b.mainSt && !near(b.x, b.z, 20, () => true)) place(i, pool[Math.floor(h01(i, 9, 61) * 7)]); });
  }

  // =========================================================================
  // 2) MICRO-ARREDO: pensiline bus OSM, dehors bar, panchine, fioriere, bitte
  // =========================================================================
  const occFurn: [number, number][] = [];
  const furnFree = (x: number, z: number, minD = 3.2) => {
    for (const [dx, dz] of [[0, 0], [0.65, 0], [-0.65, 0], [0, 0.65], [0, -0.65]]) if (onDrive(x + dx, z + dz)) return false;
    for (const [ox, oz] of occFurn) if ((ox - x) ** 2 + (oz - z) ** 2 < minD * minD) return false;
    return true;
  };
  const placeFurn = (kind: string, x: number, z: number, yaw: number, minD = 3.2) => {
    if (!furnFree(x, z, minD)) return false;
    occFurn.push([x, z]);
    furnItems.push({ kind, x, y: level(x, z), z, yaw });
    return true;
  };

  // Pensiline bus sulle 72 fermate reali OSM
  for (const [sx, sz] of data.stops ?? []) {
    const nr = nearestRoad(sx, sz, 15);
    if (!nr) continue;
    const dx = sx - nr.qx, dz = sz - nr.qz, dl = Math.hypot(dx, dz) || 1;
    const sideNx = dx / dl, sideNz = dz / dl;
    // Posiziona sul marciapiede a bordo strada (fuori carreggiata di 1.25 m), aperta verso la strada
    const px = nr.qx + sideNx * (nr.seg.w / 2 + 1.35);
    const pz = nr.qz + sideNz * (nr.seg.w / 2 + 1.35);
    const yaw = Math.atan2(-sideNx, -sideNz); // fronte (+Z) verso la carreggiata
    if (placeFurn('bus', px, pz, yaw, 6.0)) stats.busStops++;
  }

  // Dehors con ombrelloni davanti ai bar/ristoranti reali OSM (solo davanti a un edificio reale, mai su terreno vuoto!)
  const bBoxes = data.buildings.map((b) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [bx, bz] of b.pts) { if (bx < x0) x0 = bx; if (bx > x1) x1 = bx; if (bz < z0) z0 = bz; if (bz > z1) z1 = bz; }
    return [x0, x1, z0, z1] as const;
  });
  const hasBldNear = (x: number, z: number, pad = 12) => bBoxes.some(([x0, x1, z0, z1]) => x >= x0 - pad && x <= x1 + pad && z >= z0 - pad && z <= z1 + pad);
  for (let i = 0; i < (data.pois ?? []).length; i++) {
    const [px, pz, cat] = data.pois![i];
    if (cat !== 'b' && cat !== 'r') continue;
    if (!hasBldNear(px, pz, 10)) continue;
    const nr = nearestRoad(px, pz, 14);
    if (!nr) continue;
    const dx = px - nr.qx, dz = pz - nr.qz, dl = Math.hypot(dx, dz) || 1;
    const dist = Math.max(nr.seg.w / 2 + 1.65, Math.min(dl, nr.seg.w / 2 + 3.2));
    const ux = nr.qx + (dx / dl) * dist, uz = nr.qz + (dz / dl) * dist;
    if (placeFurn('dehors', ux, uz, h01(i, 3, 11) * Math.PI * 2, 4.5)) stats.furniture++;
  }

  // Panchine & fioriere lungo Lungomare Dante Alighieri, Viale Regina Elena, Via Ammiraglio Staiti, Villa Margherita e Via Fardella
  for (let ri = 0; ri < roads.length; ri++) {
    const r = roads[ri];
    const isPromenade = /Lungomare|Dante Alighieri|Regina Elena|Ammiraglio Staiti|Regina Margherita/i.test(r.name);
    const isFardella = r.name.includes('Fardella') && r.w >= 9;
    const isCorso = /Corso Vittorio Emanuele|Torrearsa/i.test(r.name);
    if (!isPromenade && !isFardella && !isCorso) continue;
    let acc = 0;
    const spacing = isPromenade ? 24 : 38;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 4) continue;
      const ux = dx / l, uz = dz / l, rx = -uz, rz = ux;
      for (let d = (spacing - (acc % spacing)) % spacing; d < l; d += spacing) {
        const bx = a[0] + ux * d, bz = a[1] + uz * d;
        const side = isPromenade ? (r.name.includes('Dante') ? -1 : 1) : ((ri + i) % 2 === 0 ? 1 : -1);
        const off = r.w / 2 + 1.35;
        const px = bx + rx * side * off, pz = bz + rz * side * off;
        const yaw = Math.atan2(-rx * side, -rz * side);
        const kind = (Math.floor((acc + d) / spacing) % 2 === 0) ? (isPromenade ? 'bench' : 'planter') : 'planter';
        if (placeFurn(kind, px, pz, yaw, 5.0)) stats.furniture++;
      }
      acc += l;
    }
  }

  // Panchine dentro Villa Margherita (x: -920..-720, z: 95..300)
  for (let gx = -900; gx <= -740; gx += 42) {
    for (let gz = 115; gz <= 285; gz += 45) {
      if (h01(gx, gz, 123) < 0.55) {
        if (placeFurn('bench', gx, gz, h01(gx, gz, 125) * Math.PI * 2, 8.0)) stats.furniture++;
      }
    }
  }

  // =========================================================================
  // 3) PORTO DI TRAPANI VIVO (barche, pescherecci, aliscafi, bitte, fari)
  // =========================================================================
  const harborItems: { kind: string; x: number; y: number; z: number; yaw: number; sc?: number }[] = [];
  const landPolys = data.land ?? [];
  const isLand = (x: number, z: number) => landPolys.some((poly) => inPoly([x, z], poly));

  const boatPts: [number, number][] = [];
  const boatFree = (x: number, z: number, minD: number) =>
    !isLand(x, z) && boatPts.every(([ox, oz]) => (ox - x) ** 2 + (oz - z) ** 2 >= minD * minD);

  // Scansiona i segmenti di banchina del Porto di Trapani (sud della penisola: x in [-2480, -760], z in [560, 1020])
  for (let pi = 0; pi < landPolys.length; pi++) {
    const poly = landPolys[pi];
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 12) continue;
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      if (mx < -2480 || mx > -760 || mz < 560 || mz > 1020) continue;

      const tx = (bx - ax) / len, tz = (bz - az) / len;
      let wx = -tz, wz = tx; // normale verso l'acqua
      if (isLand(mx + wx * 3, mz + wz * 3)) { wx = -wx; wz = -wz; }
      if (isLand(mx + wx * 8, mz + wz * 8)) continue; // strettoia o terra su entrambi i lati

      // Bitte portuali sul bordo della banchina (lato terra a 1.1 m dal ciglio)
      for (let d = 6; d < len - 4; d += 18) {
        const qx = ax + tx * d - wx * 1.1, qz = az + tz * d - wz * 1.1;
        if (!onDrive(qx, qz) && isLand(qx, qz)) {
          furnItems.push({ kind: 'bollard', x: qx, y: 0.02, z: qz, yaw: Math.atan2(tx, tz) });
          stats.furniture++;
        }
      }

      // Imbarcazioni ormeggiate lungo la banchina (aliscafi nella zona Imbarco Egadi -1600..-1280, pescherecci e barche altrove)
      const step = 20;
      for (let d = 10; d < len - 10; d += step) {
        const r = h01(pi * 100 + i, Math.round(d), 211);
        if (r > 0.72) continue;
        const qx = ax + tx * d, qz = az + tz * d;
        const isHydroZone = qx > -1620 && qx < -1260 && qz < 700 && len > 60;
        const kind = isHydroZone && r < 0.34 ? 'hydrofoil' : r < 0.52 ? 'trawler' : 'sailboat';
        const waterOff = kind === 'hydrofoil' ? 6.2 : kind === 'trawler' ? 4.4 : 3.6;
        const bx0 = qx + wx * waterOff, bz0 = qz + wz * waterOff;
        const halfL = kind === 'hydrofoil' ? 11.5 : kind === 'trawler' ? 6.5 : 4.8;
        const minClear = kind === 'hydrofoil' ? 24 : 13;
        // Verifica che prua, centro e poppa siano TUTTI in acqua libera!
        if (
          boatFree(bx0, bz0, minClear)
          && !isLand(bx0 + tx * halfL, bz0 + tz * halfL)
          && !isLand(bx0 - tx * halfL, bz0 - tz * halfL)
          && !isLand(bx0 + wx * 3.5, bz0 + wz * 3.5)
        ) {
          boatPts.push([bx0, bz0]);
          const yaw = Math.atan2(tx, tz) + (r > 0.35 ? 0 : Math.PI);
          harborItems.push({ kind, x: bx0, y: seaY, z: bz0, yaw, sc: 0.92 + r * 0.20 });
          stats.boats++;
        }
      }
    }
  }

  // Fari rosso e verde d'imboccatura del porto (testate dei moli foranei & sporgente davanti a Via Ammiraglio Staiti)
  const beaconSpots: [number, number, boolean][] = [
    [-1585, 688, true],   // rosso testata molo centrale (visibile da Via Ammiraglio Staiti!)
    [-1975, 650, false],  // verde molo ovest
    [-2395, 712, true],   // rosso molo foraneo nord
    [-2455, 1020, false], // verde diga foranea Colombaia
  ];
  for (const [bx, bz, isRed] of beaconSpots) {
    harborItems.push({ kind: isRed ? 'beacon_red' : 'beacon_green', x: bx, y: 0, z: bz, yaw: 0 });
    stats.beacons++;
  }

  // =========================================================================
  // COSTRUZIONE DEI 5 BATCHEDMESH CONDIVISI
  // =========================================================================
  // 1) Shop fronts + tende + insegne + balconi + antenne
  // Una geometria per sagoma (su WebGPU una draw call per geometria visibile): la cella dell'atlante va per istanza.
  const shopGeos = new Map<string, THREE.BufferGeometry>([
    ['awning', makeAwningGeo()],
    ['sign', makeFasciaSignGeo()],
    ['sign_flag', makeFlagSignGeo()],
    ['balcony', makeBalconyGeo()],
    ['antenna', makeAntennaGeo()],
  ]);
  const AWN: Record<string, number> = { awn_red: SHOP_CELL.AWN_RED, awn_green: SHOP_CELL.AWN_GREEN, awn_navy: SHOP_CELL.AWN_NAVY, awn_ochre: SHOP_CELL.AWN_OCHRE };
  const shopShaped = shopItems.map((it) => (it.kind in AWN ? { ...it, kind: 'awning', cell: AWN[it.kind] } : it));
  addInstancedBatch(shopGeos, createShopFrontMaterial(), shopShaped, 320, false, 'fronti-negozi');
  for (const g of shopGeos.values()) g.dispose();

  // 2) Micro-arredo urbano (pensiline bus, panchine, fioriere, dehors, vasi Erice, bitte)
  const furnGeos = new Map<string, THREE.BufferGeometry>([
    ['bus', makeBusShelterGeo()],
    ['bench', makeBenchGeo()],
    ['planter', makePlanterGeo()],
    ['dehors', makeDehorsGeo()],
    ['pot', makeTerracottaPotGeo()],
    ['bollard', makeBollardGeo()],
  ]);
  const furnMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.14 });
  addInstancedBatch(furnGeos, furnMat, furnItems, 290, false, 'arredo');
  for (const g of furnGeos.values()) g.dispose();

  // 3) Muretti a secco siciliani / recinzioni
  const wallsBuilt = buildWallsMesh(data.walls ?? [], level, onDrive, cullBatches);
  if (wallsBuilt.obj) scene.add(wallsBuilt.obj);
  stats.walls = wallsBuilt.count;

  // 4) Porto di Trapani vivo (pescherecci, aliscafi, barche a vela, fari rosso/verde)
  const harborGeos = new Map<string, THREE.BufferGeometry>([
    ['trawler', makeTrawlerGeo()],
    ['hydrofoil', makeHydrofoilGeo()],
    ['sailboat', makeSailboatGeo()],
    ['beacon_red', makeBeaconGeo(true)],
    ['beacon_green', makeBeaconGeo(false)],
  ]);
  addInstancedBatch(harborGeos, createHarborMaterial(), harborItems, 1100, false, 'porto');
  for (const g of harborGeos.values()) g.dispose();

  return { stats, cull: cullBatches, builtWalls: wallsBuilt.builtWalls ?? [] };
}

/** Auto in sosta in più sul bordo destro dei viali larghi di Fardella e del Lungomare (Milestone 3): [x, z, yaw, y] e colore.
 *  city.ts le tratta come le altre auto in sosta: stesse collisioni e niente auto sui percorsi di gara. */
export function extraParkedSpots(data: CityData, roads: Road3[], existingParked: number[][]) {
  const spots: number[][] = [], cols: string[] = [];
  const PARKED_PAL = ['#d9d6cf', '#8c9196', '#2c3036', '#6d2a2a', '#2f4a63', '#b9b4a6', '#54606b', '#f0eee8', '#3c4c3e', '#8b6f4e'];
  const parkedOcc: [number, number][] = existingParked.map(([x, z]) => [x, z]);
  const stopPts = data.stops ?? [];
  const sigPts = data.signals ?? [];

  for (let ri = 0; ri < roads.length; ri++) {
    const r = roads[ri];
    if (r.w < 10.5 || !/Fardella|Lungomare|Dante Alighieri|Ammiraglio Staiti/i.test(r.name)) continue;
    const hw = r.w / 2;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      if (a[2] > 1 || b[2] > 1) continue; // solo in pianura
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 16) continue;
      const ux = dx / len, uz = dz / len, rx = -uz, rz = ux;
      // Solo lungo il lato destro (bordo sosta esterno, lontano dalla corsia centrale di guida, mai vicino a incroci/semafori/bus)
      for (let d = 10; d < len - 10; d += 7.5) {
        const rv = h01(ri * 37 + i, Math.round(d), 307);
        if (rv > 0.56) continue;
        const px = a[0] + ux * d + rx * (hw - 0.92);
        const pz = a[1] + uz * d + rz * (hw - 0.92);
        if (stopPts.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 9)) continue;
        if (sigPts.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 15)) continue;
        if (parkedOcc.some(([ox, oz]) => (ox - px) ** 2 + (oz - pz) ** 2 < 5.6 * 5.6)) continue;
        parkedOcc.push([px, pz]);
        spots.push([px, pz, Math.atan2(ux, uz), 0]);
        cols.push(PARKED_PAL[Math.floor(rv * 997) % PARKED_PAL.length]);
      }
    }
  }
  return { spots, cols };
}
