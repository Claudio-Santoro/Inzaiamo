// Luoghi procedurali da OSM (ticket 66):
// - 21 benzinai (amenity=fuel) con pensilina aperta, plafoniere LED serali, colonnine e totem con 4 marchi inventati;
// - 72 campetti sportivi (calcio, tennis, padel, basket, pista d'atletica Campo CONI, multisport) con righe, porte e reti;
// - Villa Regina Margherita e Villa Pepoli con viali in ghiaia/tufo, muretto perimetrale + pilastri/cancellata e fontane.
// Tutta la grafica sta in 1 solo BatchedMesh a celle da 240 m (+1 draw call max su WebGL2, 0 fuori vista).
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vertexColor, attribute, float, mix, positionWorld, mx_noise_float } from 'three/tsl';
import { nightMix } from './facades';
import { cullCells, mergeContiguousCells, type CullCell } from './graphics';
import type { CityData } from './city';

type Pt = [number, number];
type LevelFn = (x: number, z: number) => number;

export type PlacesResult = {
  cull: CullCell[];
  /** Collisioni leggere (colonne e totem benzinai): [x, y, z, hx, hy, hz, yaw]. */
  solid: [number, number, number, number, number, number, number][];
  stats: { fuels: number; pitches: number; villas: number; triangles: number };
};

// 4 livree inventate (mai marchi reali Q8/Esso/IP/Eni, nello stile del ticket 47):
// Soloil (blu/giallo), Trinacria Fuel (rosso/bianco), MedGas (verde/crema), Ergon (arancio/antracite).
const BRANDS = [
  { main: '#1a4f7a', accent: '#f2b705', col: '#d8dde2', sign: '#fff3c4' },
  { main: '#c4302b', accent: '#f2efe9', col: '#dad7cf', sign: '#fff6ea' },
  { main: '#1f6e4a', accent: '#ead8a0', col: '#d7ded8', sign: '#f4ffe6' },
  { main: '#d95d1a', accent: '#282d36', col: '#d5d8de', sign: '#ffe9d2' },
] as const;

const CELL = 240;

type CellBuckets = Map<string, THREE.BufferGeometry[]>;

function pushPart(buckets: CellBuckets, cx: number, cz: number, g: THREE.BufferGeometry, hex: string, glow = 0) {
  const ni = g.index ? g.toNonIndexed() : g;
  if (ni !== g) g.dispose();
  if (!ni.getAttribute('normal')) ni.computeVertexNormals();
  const n = ni.getAttribute('position').count;
  const c = new THREE.Color(hex);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  ni.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const gl = new Float32Array(n);
  if (glow) gl.fill(glow);
  ni.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  ni.deleteAttribute('uv');
  const key = `${Math.floor(cx / CELL)},${Math.floor(cz / CELL)}`;
  (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(ni);
}

/** Scatola orientata nel piano XZ (asse locale +Z = direzione `yaw`, +X = destra) con base a `y0`. */
function orientedBox(
  buckets: CellBuckets,
  ox: number, oy: number, oz: number, yaw: number,
  lx: number, ly0: number, lz: number,
  sx: number, sy: number, sz: number,
  hex: string, glow = 0,
) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const wx = ox + lx * ca + lz * sa;
  const wz = oz - lx * sa + lz * ca;
  const g = new THREE.BoxGeometry(sx, sy, sz);
  g.rotateY(yaw);
  g.translate(wx, oy + ly0 + sy / 2, wz);
  pushPart(buckets, ox, oz, g, hex, glow);
}

/** Rettangolo piatto orizzontale (2 triangoli verso +Y) in coordinate locali ruotate di `yaw`, appoggiato a `level`. */
function flatQuad(
  buckets: CellBuckets, level: LevelFn,
  ox: number, oz: number, yaw: number,
  lx: number, lz: number, sx: number, sz: number,
  yOff: number, hex: string, glow = 0,
) {
  // Sul pendio (LIFT 4 m, ticket 68: 28 campi su 72) due triangoli sugli angoli lasciavano passare il terreno: lì il
  // quadrilatero si divide in celle da ~4 m che seguono il terreno (ticket 67). In piano resta di due triangoli.
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const W = (u: number, v: number): [number, number, number] => {
    const wx = ox + (lx + u) * ca + (lz + v) * sa, wz = oz - (lx + u) * sa + (lz + v) * ca;
    return [wx, level(wx, wz) + yOff, wz];
  };
  let nu = Math.max(1, Math.ceil(sx / 4)), nv = Math.max(1, Math.ceil(sz / 4));
  const grid = (a: number, b: number) => Array.from({ length: (a + 1) * (b + 1) }, (_, k) => W(sx * ((k % (a + 1)) / a - 0.5), sz * (Math.floor(k / (a + 1)) / b - 0.5)));
  let w = grid(nu, nv);
  const c = [w[0], w[nu], w[w.length - 1], w[w.length - 1 - nu]]; // angoli: (-,-) (+,-) (+,+) (-,+)
  const flat = w.every((p, k) => {
    const fu = (k % (nu + 1)) / nu, fv = Math.floor(k / (nu + 1)) / nv;
    // il piano dei due triangoli di prima (diagonale (-,-)–(+,+))
    const plane = fu >= fv ? c[0][1] + (c[1][1] - c[0][1]) * fu + (c[2][1] - c[1][1]) * fv : c[0][1] + (c[3][1] - c[0][1]) * fv + (c[2][1] - c[3][1]) * fu;
    return Math.abs(p[1] - plane) < 0.03;
  });
  if (flat) { nu = nv = 1; w = grid(1, 1); }
  const pos = new Float32Array(nu * nv * 18);
  for (let j = 0, o = 0; j < nv; j++) for (let i = 0; i < nu; i++, o += 18) {
    const a = w[j * (nu + 1) + i], b = w[j * (nu + 1) + i + 1], d = w[(j + 1) * (nu + 1) + i], e = w[(j + 1) * (nu + 1) + i + 1];
    pos.set([...a, ...e, ...b, ...a, ...d, ...e], o);
  }
  const nor = new Float32Array(pos.length);
  for (let k = 1; k < nor.length; k += 3) nor[k] = 1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  pushPart(buckets, ox, oz, g, hex, glow);
}

/** Nastro piatto lungo una polilinea (es. viali in ghiaia nelle ville o righe/cordoli). */
function ribbon(
  buckets: CellBuckets, level: LevelFn,
  pts: Pt[], width: number, yOff: number, hex: string,
  cellX: number, cellZ: number,
) {
  if (pts.length < 2) return;
  const pos: number[] = [], nor: number[] = [];
  const hw = width / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    if (l < 0.3) continue;
    const nx = (-dz / l) * hw, nz = (dx / l) * hw;
    // piccola estensione ai giunti per evitare spigoli aperti in curva
    const ex = (dx / l) * Math.min(hw * 0.45, 0.5), ez = (dz / l) * Math.min(hw * 0.45, 0.5);
    const p0: Pt = [ax - ex + nx, az - ez + nz];
    const p1: Pt = [ax - ex - nx, az - ez - nz];
    const p2: Pt = [bx + ex - nx, bz + ez - nz];
    const p3: Pt = [bx + ex + nx, bz + ez + nz];
    const v = [p0, p1, p2, p3].map(([x, z]): [number, number, number] => [x, level(x, z) + yOff, z]);
    for (const q of [v[0], v[2], v[1], v[0], v[3], v[2]]) {
      pos.push(q[0], q[1], q[2]);
      nor.push(0, 1, 0);
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  pushPart(buckets, cellX, cellZ, g, hex, 0);
}

/** OBB allineato al lato più lungo di un poligono OSM. */
function polyOBB(pts: Pt[]) {
  let bestA = 0, bestLen = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    if (l > bestLen) { bestLen = l; bestA = Math.atan2(dx, dz); }
  }
  const ca = Math.cos(bestA), sa = Math.sin(bestA);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [px, pz] of pts) {
    // locale: lz = lungo bestA (sa, ca), lx = perpendicolare (ca, -sa)
    const lz = px * sa + pz * ca, lx = px * ca - pz * sa;
    if (lz < u0) u0 = lz; if (lz > u1) u1 = lz;
    if (lx < v0) v0 = lx; if (lx > v1) v1 = lx;
  }
  const mlz = (u0 + u1) / 2, mlx = (v0 + v1) / 2;
  const cx = mlx * ca + mlz * sa, cz = -mlx * sa + mlz * ca;
  return { cx, cz, yaw: bestA, L: u1 - u0, W: v1 - v0 };
}

/** Costruisce 1 benzinaio con pensilina, plafoniere LED serali, 2 isole con 4 pompe e totem prezzi. */
function addFuelStation(
  buckets: CellBuckets,
  solid: PlacesResult['solid'],
  level: LevelFn,
  x: number, z: number, yaw: number, brandIdx: number, L: number, W: number,
) {
  const b = BRANDS[brandIdx % BRANDS.length];
  const y = level(x, z);
  const ca = Math.cos(yaw), sa = Math.sin(yaw);
  const toW = (lx: number, lz: number): [number, number] => [x + lx * ca + lz * sa, z - lx * sa + lz * ca];

  // Piazzale calcestruzzo leggermente rialzato (+3 cm)
  flatQuad(buckets, level, x, z, yaw, 0, 0, W + 2.2, L + 2.2, 0.03, '#888c92');

  // Pensilina (tetto + fascia livrea primaria + striscia accento luminosa + 2 plafoniere sotto)
  const hClear = 4.35;
  orientedBox(buckets, x, y, z, yaw, 0, hClear, 0, W, 0.56, L, b.main);
  orientedBox(buckets, x, y, z, yaw, 0, hClear + 0.56, 0, W + 0.14, 0.16, L + 0.14, b.accent, 0.65);
  orientedBox(buckets, x, y, z, yaw, 0, hClear + 0.72, 0, W - 0.2, 0.1, L - 0.2, '#b8bcc2');
  // Plafoniere LED sotto la pensilina (si accendono di sera con nightMix)
  const nLights = L >= 12 ? 3 : 2;
  for (let i = 0; i < nLights; i++) {
    const lz = nLights === 2 ? (i === 0 ? -L * 0.22 : L * 0.22) : (i - 1) * L * 0.28;
    orientedBox(buckets, x, y, z, yaw, 0, hClear - 0.07, lz, Math.min(2.2, W * 0.4), 0.07, 1.8, '#fff7e2', 1.0);
  }

  // 2 pilastri portanti centrali + basamenti paracolpi gialli
  const colOff = Math.max(2.1, L * 0.26);
  for (const s of [-1, 1]) {
    const lz = s * colOff;
    orientedBox(buckets, x, y, z, yaw, 0, 0, lz, 0.72, 0.55, 0.72, '#e2aa1c');
    orientedBox(buckets, x, y, z, yaw, 0, 0.55, lz, 0.52, hClear - 0.55, 0.52, b.col);
    const [wx, wz] = toW(0, lz);
    solid.push([wx, y + 2.1, wz, 0.42, 2.1, 0.42, yaw]);
  }

  // Isole rifornimento + 2 colonnine pompa (parallele lungo l'asse L, lasciando corsie laterali libere!)
  const nIslands = L >= 11 ? 2 : 1;
  for (let i = 0; i < nIslands; i++) {
    const lz = nIslands === 1 ? 0 : (i === 0 ? -L * 0.26 : L * 0.26);
    // Isola centrale tra i pilastri (o appena spostata se nIslands===2)
    const pz = nIslands === 1 ? 0 : lz * 0.46;
    orientedBox(buckets, x, y, z, yaw, 0, 0, pz, 0.95, 0.18, 2.3, '#c8ccd0');
    for (const dp of [-0.58, 0.58]) {
      orientedBox(buckets, x, y, z, yaw, 0, 0.18, pz + dp, 0.48, 1.38, 0.62, '#eef0f2');
      orientedBox(buckets, x, y, z, yaw, 0, 1.42, pz + dp, 0.52, 0.22, 0.66, b.main);
      // Display luminoso su entrambi i lati
      orientedBox(buckets, x, y, z, yaw, 0, 0.92, pz + dp, 0.52, 0.28, 0.36, '#d9ffe6', 0.85);
    }
  }

  // Totem prezzi sul bordo del piazzale
  const tx = W / 2 + 0.95, tz = L / 2 + 0.6;
  orientedBox(buckets, x, y, z, yaw, tx, 0, tz, 0.36, 4.9, 1.15, '#2b3038');
  orientedBox(buckets, x, y, z, yaw, tx, 3.7, tz, 0.42, 1.15, 1.22, b.main, 0.45);
  orientedBox(buckets, x, y, z, yaw, tx, 1.5, tz, 0.40, 1.95, 1.02, b.sign, 0.92);
  const [twx, twz] = toW(tx, tz);
  solid.push([twx, y + 2.4, twz, 0.35, 2.4, 0.65, yaw]);
}

/** Piste da trattare come campo in erba sintetica senza pista (Stadio Provinciale, ticket 67). */
const SINTETICO: Pt[] = [[1816.6, -1045.5]];

/** Anello piatto fra il rettangolo w × l e quello interno iw × il (stesso centro e yaw): 4 strisce senza sovrapposizioni. */
function ring(buckets: CellBuckets, level: LevelFn, cx: number, cz: number, yaw: number, w: number, l: number, iw: number, il: number, yOff: number, hex: string) {
  const sx = (w - iw) / 2, sz = (l - il) / 2;
  for (const s of [-1, 1]) {
    flatQuad(buckets, level, cx, cz, yaw, s * (iw + sx) / 2, 0, sx, l, yOff, hex);
    flatQuad(buckets, level, cx, cz, yaw, 0, s * (il + sz) / 2, iw, sz, yOff, hex);
  }
}

/** Costruisce 1 campetto sportivo orientato all'OBB OSM (calcio, atletica/Campo CONI, tennis, padel, basket, multisport). */
function addPitch(buckets: CellBuckets, level: LevelFn, kind: string, pts: Pt[]) {
  const { cx, cz, yaw, L, W } = polyOBB(pts);
  const y = level(cx, cz);
  const l = Math.max(8, L), w = Math.max(6, W);

  // Escludi solo se chiaramente un'area troppo irregolare/stretta
  if (w < 6 || l < 10) return;

  if (kind === 'a' && SINTETICO.some(([x, z]) => Math.hypot(cx - x, cz - z) < 20)) {
    // Stadio Provinciale (ticket 67): erba sintetica fino alle tribune (dal 2015, foto Wikimedia Commons), niente pista.
    // Campo regolamentare 65 × 105 m al centro e anello verde scuro attorno, senza strati sovrapposti.
    const fw = Math.min(65, w - 4), fl = Math.min(105, l - 4);
    ring(buckets, level, cx, cz, yaw, w, l, fw, fl, 0.04, '#386f30');
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    addPitch(buckets, level, 's', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]): Pt => [cx + (u * fw / 2) * ca + (v * fl / 2) * sa, cz - (u * fw / 2) * sa + (v * fl / 2) * ca]));
    return;
  }

  if (kind === 'a') {
    // Pista d'atletica (es. Campo CONI sul Lungomare!): anello rosso mattone attorno al prato (prima un quadrilatero intero
    // sotto il prato: da lontano i due strati sfarfallavano, ticket 67) + corsie + prato centrale
    const iw = Math.max(6, w - 13), il = Math.max(14, l - 18);
    ring(buckets, level, cx, cz, yaw, w, l, iw, il, 0.04, '#b34b36');
    // 2 corsie bianche esterne
    for (const inset of [0.9, 2.6, 4.3]) {
      if (w - inset * 2 < 12 || l - inset * 2 < 20) break;
      const cw = w - inset * 2, cl = l - inset * 2;
      flatQuad(buckets, level, cx, cz, yaw, -cw / 2, 0, 0.16, cl, 0.08, '#ecebe6');
      flatQuad(buckets, level, cx, cz, yaw, cw / 2, 0, 0.16, cl, 0.08, '#ecebe6');
      flatQuad(buckets, level, cx, cz, yaw, 0, -cl / 2, cw, 0.16, 0.08, '#ecebe6');
      flatQuad(buckets, level, cx, cz, yaw, 0, cl / 2, cw, 0.16, 0.08, '#ecebe6');
    }
    // Prato verde interno
    if (iw >= 10 && il >= 20) {
      flatQuad(buckets, level, cx, cz, yaw, 0, 0, iw, il, 0.04, '#3e7b35');
      flatQuad(buckets, level, cx, cz, yaw, 0, 0, iw - 2, 0.22, 0.1, '#f2f2ee');
      // 2 porte bianche nel campo interno
      const gw = Math.min(7.2, iw * 0.24), gh = 2.4;
      for (const s of [-1, 1]) {
        const gz = s * (il / 2 - 1.5);
        orientedBox(buckets, cx, y, cz, yaw, -gw / 2, 0, gz, 0.14, gh, 0.14, '#f4f4f0');
        orientedBox(buckets, cx, y, cz, yaw, gw / 2, 0, gz, 0.14, gh, 0.14, '#f4f4f0');
        orientedBox(buckets, cx, y, cz, yaw, 0, gh - 0.12, gz, gw + 0.14, 0.14, 0.14, '#f4f4f0');
      }
    }
    // Recinzione leggera perimetrale (paletti grigi ogni ~14 m + corrimano superiore)
    addFencePosts(buckets, level, cx, cz, yaw, w, l, 2.2, 14, '#7d858c');
    return;
  }

  if (kind === 's') {
    // Calcio / calcetto: fasce verdi alterne + righe bianche + aree di rigore + 2 porte 3D
    const nStripes = Math.min(10, Math.max(4, Math.round(l / 9)));
    const sw = l / nStripes;
    for (let i = 0; i < nStripes; i++) {
      const lz = -l / 2 + (i + 0.5) * sw;
      flatQuad(buckets, level, cx, cz, yaw, 0, lz, w, sw + 0.05, 0.04, i % 2 === 0 ? '#3c7a33' : '#45873a');
    }
    const fw = w - 1.4, fl = l - 1.4, lw = 0.22;
    // Perimetro + metà campo
    flatQuad(buckets, level, cx, cz, yaw, -fw / 2, 0, lw, fl, 0.058, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, fw / 2, 0, lw, fl, 0.058, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, 0, -fl / 2, fw, lw, 0.058, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, 0, fl / 2, fw, lw, 0.058, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, fw, lw, 0.058, '#f4f4ef');
    // Aree di rigore + 2 porte 3D
    const bw = Math.min(fw * 0.56, 26), bl = Math.min(fl * 0.18, 14);
    const gw = Math.min(7.2, fw * 0.24), gh = l > 50 ? 2.45 : 2.05;
    for (const s of [-1, 1]) {
      const bz = s * (fl / 2 - bl / 2);
      flatQuad(buckets, level, cx, cz, yaw, -bw / 2, bz, lw, bl, 0.058, '#f4f4ef');
      flatQuad(buckets, level, cx, cz, yaw, bw / 2, bz, lw, bl, 0.058, '#f4f4ef');
      flatQuad(buckets, level, cx, cz, yaw, 0, s * (fl / 2 - bl), bw, lw, 0.058, '#f4f4ef');
      const gz = s * (fl / 2);
      orientedBox(buckets, cx, y, cz, yaw, -gw / 2, 0, gz, 0.14, gh, 0.14, '#f5f5f2');
      orientedBox(buckets, cx, y, cz, yaw, gw / 2, 0, gz, 0.14, gh, 0.14, '#f5f5f2');
      orientedBox(buckets, cx, y, cz, yaw, 0, gh - 0.12, gz, gw + 0.14, 0.14, 0.14, '#f5f5f2');
      // Sostegni rete posteriore
      orientedBox(buckets, cx, y, cz, yaw, -gw / 2, 0, gz + s * 1.1, 0.09, gh * 0.72, 0.09, '#d0d4d8');
      orientedBox(buckets, cx, y, cz, yaw, gw / 2, 0, gz + s * 1.1, 0.09, gh * 0.72, 0.09, '#d0d4d8');
    }
    addFencePosts(buckets, level, cx, cz, yaw, w, l, 3.0, 12, '#6f777f');
    return;
  }

  if (kind === 't') {
    // Tennis: terra rossa con bordo verde, righe bianche e rete centrale
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, w, l, 0.04, '#365e3b');
    const tw = Math.min(w - 1.2, 11), tl = Math.min(l - 1.8, 24);
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, tw, tl, 0.052, '#b95a38');
    flatQuad(buckets, level, cx, cz, yaw, -tw / 2, 0, 0.14, tl, 0.064, '#f5f5f2');
    flatQuad(buckets, level, cx, cz, yaw, tw / 2, 0, 0.14, tl, 0.064, '#f5f5f2');
    flatQuad(buckets, level, cx, cz, yaw, 0, -tl / 2, tw, 0.14, 0.064, '#f5f5f2');
    flatQuad(buckets, level, cx, cz, yaw, 0, tl / 2, tw, 0.14, 0.064, '#f5f5f2');
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, 0.12, tl * 0.54, 0.064, '#f5f5f2');
    // Rete centrale
    orientedBox(buckets, cx, y, cz, yaw, 0, 0.12, 0, tw + 0.6, 0.85, 0.08, '#e8e8e4');
    orientedBox(buckets, cx, y, cz, yaw, -(tw / 2 + 0.35), 0, 0, 0.12, 1.05, 0.12, '#2d3238');
    orientedBox(buckets, cx, y, cz, yaw, tw / 2 + 0.35, 0, 0, 0.12, 1.05, 0.12, '#2d3238');
    return;
  }

  if (kind === 'p') {
    // Padel: blu campo + righe bianche + rete + gabbia montanti scuri ai fondi
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, w, l, 0.045, '#2567a8');
    const pw = Math.max(6, w - 0.6), pl = Math.max(12, l - 0.6);
    flatQuad(buckets, level, cx, cz, yaw, -pw / 2, 0, 0.12, pl, 0.06, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, pw / 2, 0, 0.12, pl, 0.06, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, 0, -pl / 2, pw, 0.12, 0.06, '#f4f4ef');
    flatQuad(buckets, level, cx, cz, yaw, 0, pl / 2, pw, 0.12, 0.06, '#f4f4ef');
    orientedBox(buckets, cx, y, cz, yaw, 0, 0.12, 0, pw, 0.82, 0.07, '#e8ecee');
    addFencePosts(buckets, level, cx, cz, yaw, w, l, 3.0, 5, '#262d36');
    return;
  }

  if (kind === 'b') {
    // Basket: resina blu-ardesia + 2 pitturati terracotta + 2 tabelloni con canestro
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, w, l, 0.045, '#425d76');
    const bw = Math.max(6, w - 1), bl = Math.max(12, l - 1);
    flatQuad(buckets, level, cx, cz, yaw, 0, 0, bw, 0.16, 0.06, '#f4f4ef');
    for (const s of [-1, 1]) {
      flatQuad(buckets, level, cx, cz, yaw, 0, s * (bl / 2 - 2.6), Math.min(4.8, bw * 0.42), 5.2, 0.056, '#c25b36');
      const bz = s * (bl / 2 - 0.4);
      orientedBox(buckets, cx, y, cz, yaw, 0, 0, bz + s * 0.7, 0.16, 3.3, 0.16, '#39414a');
      orientedBox(buckets, cx, y, cz, yaw, 0, 2.75, bz, 1.8, 1.05, 0.08, '#f2f2ee');
      orientedBox(buckets, cx, y, cz, yaw, 0, 2.9, bz - s * 0.22, 0.48, 0.08, 0.42, '#ff6a00');
    }
    return;
  }

  // Multisport generico
  flatQuad(buckets, level, cx, cz, yaw, 0, 0, w, l, 0.04, '#4c7956');
  flatQuad(buckets, level, cx, cz, yaw, 0, 0, Math.max(4, w - 1), 0.18, 0.055, '#ecece6');
}

/** Paletti e traversa superiore leggera lungo il perimetro di un campo sportivo. */
function addFencePosts(
  buckets: CellBuckets, level: LevelFn,
  cx: number, cz: number, yaw: number, w: number, l: number, h: number, step: number, hex: string,
) {
  const y = level(cx, cz);
  const nx = Math.max(2, Math.round(w / step)), nz = Math.max(2, Math.round(l / step));
  for (let i = 0; i <= nx; i++) {
    const lx = -w / 2 + (i / nx) * w;
    orientedBox(buckets, cx, y, cz, yaw, lx, 0, -l / 2, 0.1, h, 0.1, hex);
    orientedBox(buckets, cx, y, cz, yaw, lx, 0, l / 2, 0.1, h, 0.1, hex);
  }
  for (let j = 1; j < nz; j++) {
    const lz = -l / 2 + (j / nz) * l;
    orientedBox(buckets, cx, y, cz, yaw, -w / 2, 0, lz, 0.1, h, 0.1, hex);
    orientedBox(buckets, cx, y, cz, yaw, w / 2, 0, lz, 0.1, h, 0.1, hex);
  }
  // Corrimano superiore per leggere subito il recinto
  orientedBox(buckets, cx, y, cz, yaw, 0, h - 0.08, -l / 2, w, 0.08, 0.08, hex);
  orientedBox(buckets, cx, y, cz, yaw, 0, h - 0.08, l / 2, w, 0.08, 0.08, hex);
  orientedBox(buckets, cx, y, cz, yaw, -w / 2, h - 0.08, 0, 0.08, 0.08, l, hex);
  orientedBox(buckets, cx, y, cz, yaw, w / 2, h - 0.08, 0, 0.08, 0.08, l, hex);
}

/** Costruisce Villa Regina Margherita e Villa Pepoli: viali in ghiaia/tufo, muretto storico + pilastri/cancellata e fontana centrale. */
function addVilla(
  buckets: CellBuckets, level: LevelFn,
  v: { n: 'm' | 'p'; pts: Pt[]; paths: Pt[][] },
) {
  const { cx, cz, yaw, L, W } = polyOBB(v.pts);
  const y = level(cx, cz);

  // 1. Viali interni in ghiaia chiara con cordolo in pietra
  if (v.paths.length) {
    for (const path of v.paths) {
      ribbon(buckets, level, path, 3.3, 0.045, '#d7c8a5', cx, cz);
    }
  } else {
    // Villa Pepoli (senza sentieri OSM): impianto a croce all'italiana allineato all'OBB del parco
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const pt = (lx: number, lz: number): Pt => [cx + lx * ca + lz * sa, cz - lx * sa + lz * ca];
    ribbon(buckets, level, [pt(0, -L * 0.44), pt(0, L * 0.44)], 3.8, 0.045, '#d7c8a5', cx, cz);
    ribbon(buckets, level, [pt(-W * 0.42, 0), pt(W * 0.42, 0)], 3.4, 0.045, '#d7c8a5', cx, cz);
  }

  // 2. Piazzale centrale in pietra + fontana circolare con specchio d'acqua (Villa Margherita r=5.2, Villa Pepoli r=3.8)
  const plazaR = v.n === 'm' ? 11.5 : 8.5;
  const basinR = v.n === 'm' ? 5.2 : 3.8;
  const plaza = new THREE.CylinderGeometry(plazaR, plazaR, 0.07, 16);
  plaza.translate(cx, y + 0.035, cz);
  pushPart(buckets, cx, cz, plaza, '#d6c6a2');
  // Vasca in pietra tufo + acqua azzurro-turchese + colonnina zampillo
  const rim = new THREE.CylinderGeometry(basinR, basinR + 0.25, 0.68, 16);
  rim.translate(cx, y + 0.34, cz);
  pushPart(buckets, cx, cz, rim, '#cbb68e');
  const water = new THREE.CylinderGeometry(basinR - 0.55, basinR - 0.55, 0.14, 16);
  water.translate(cx, y + 0.62, cz);
  pushPart(buckets, cx, cz, water, '#3c96ad', 0.22);
  const spout = new THREE.CylinderGeometry(0.42, 0.72, 1.9, 10);
  spout.translate(cx, y + 1.0, cz);
  pushPart(buckets, cx, cz, spout, '#d8cab0');

  // 3. Muro perimetrale storico basso (tufo 0,95 m) + pilastri ogni 10 m + traversa ringhiera scura (con varchi ingresso)
  let along = 0;
  for (let i = 0; i < v.pts.length; i++) {
    const [ax, az] = v.pts[i], [bx, bz] = v.pts[(i + 1) % v.pts.length];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 2) continue;
    const segYaw = Math.atan2(dx, dz);
    const nSeg = Math.max(1, Math.round(len / 10));
    const step = len / nSeg;
    for (let k = 0; k < nSeg; k++) {
      const distHere = along + (k + 0.5) * step;
      // Lascia 1 varco d'ingresso libero ogni ~75 m (con due pilastri monumentali ai lati!)
      const isGate = Math.floor(distHere / 75) !== Math.floor((distHere - step) / 75) && step >= 6;
      const mx = ax + (dx * (k + 0.5)) / nSeg;
      const mz = az + (dz * (k + 0.5)) / nSeg;
      const my = level(mx, mz);
      const px = ax + (dx * k) / nSeg, pz = az + (dz * k) / nSeg;
      const py = level(px, pz);
      if (isGate) {
        // Pilastri monumentali del cancello d'ingresso
        orientedBox(buckets, px, py, pz, segYaw, 0, 0, 0, 0.65, 2.4, 0.65, '#cbb68e');
        orientedBox(buckets, px, py, pz, segYaw, 0, 2.4, 0, 0.78, 0.22, 0.78, '#dfd2b8');
        continue;
      }
      // Muretto basso in tufo + copertina chiara + ringhiera scura
      orientedBox(buckets, mx, my, mz, segYaw, 0, 0, 0, 0.36, 0.92, step, '#c8b288');
      orientedBox(buckets, mx, my, mz, segYaw, 0, 0.92, 0, 0.44, 0.1, step, '#dfd2b8');
      orientedBox(buckets, mx, my, mz, segYaw, 0, 1.68, 0, 0.08, 0.08, step, '#2a3038');
      orientedBox(buckets, px, py, pz, segYaw, 0, 0, 0, 0.48, 1.82, 0.48, '#cbb68e');
    }
    along += len;
  }
}

/** Costruisce tutti i luoghi procedurali OSM in 1 solo BatchedMesh a celle da 240 m (+1 draw call max su WebGL2). */
export function buildPlaces(data: CityData, scene: THREE.Scene, level: LevelFn): PlacesResult {
  const buckets: CellBuckets = new Map();
  const solid: PlacesResult['solid'] = [];

  const fuels = data.fuels ?? [];
  for (const [x, z, yaw, brand, L, W] of fuels) {
    addFuelStation(buckets, solid, level, x, z, yaw, brand, L, W);
  }

  const pitches = data.pitches ?? [];
  // un campo dentro una pista d'atletica (Stadio Provinciale, ticket 67) lo disegna già la pista: due prati sovrapposti
  // facevano sfarfallio
  const tracks = pitches.filter((p) => p.s === 'a').map((p) => polyOBB(p.pts));
  for (const p of pitches) {
    const { cx, cz } = polyOBB(p.pts);
    if (p.s !== 'a' && tracks.some((t) => Math.hypot(cx - t.cx, cz - t.cz) < 10)) continue;
    addPitch(buckets, level, p.s, p.pts);
  }

  const villas = data.villas ?? [];
  for (const v of villas) {
    addVilla(buckets, level, v);
  }

  const cellEntries = [...buckets.entries()]
    .map(([k, gs]) => {
      const merged = mergeGeometries(gs, false);
      gs.forEach((g) => g.dispose());
      return merged ? ([k, merged] as const) : null;
    })
    .filter((x): x is readonly [string, THREE.BufferGeometry] => x !== null)
    .sort((a, b) => a[0].localeCompare(b[0]));

  if (!cellEntries.length) {
    return { cull: [], solid, stats: { fuels: fuels.length, pitches: pitches.length, villas: villas.length, triangles: 0 } };
  }

  // 1 solo materiale TSL con grana leggera e glow serale legato a nightMix
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0.05 });
  const grain = mx_noise_float(positionWorld.mul(0.42)).mul(0.08).add(0.96);
  const glowAttr = attribute('glow', 'float');
  mat.colorNode = vertexColor().mul(mix(grain, float(1), glowAttr));
  mat.roughnessNode = mix(float(0.86), float(0.22), glowAttr);
  mat.emissiveNode = vertexColor().mul(glowAttr).mul(mix(float(0.18), float(1.45), nightMix));

  const maxVerts = cellEntries.reduce((s, [, g]) => s + g.getAttribute('position').count, 0);
  const batch = new THREE.BatchedMesh(cellEntries.length, maxVerts, 0, mat);
  batch.name = 'luoghi-osm';
  batch.castShadow = false;
  batch.receiveShadow = true;
  batch.frustumCulled = false;
  batch.sortObjects = false;
  mergeContiguousCells(batch);

  const cull: CullCell[] = [];
  let triangles = 0;
  for (const [, g] of cellEntries) {
    g.computeBoundingSphere();
    const bs = g.boundingSphere!;
    const gid = batch.addGeometry(g);
    const iid = batch.addInstance(gid);
    const c = bs.center.clone();
    cull.push(...cullCells(batch, c, 950, [iid], [c.x, c.y, c.z], bs.radius));
    triangles += g.getAttribute('position').count / 3;
    g.dispose();
  }
  scene.add(batch);

  return {
    cull,
    solid,
    stats: { fuels: fuels.length, pitches: pitches.length, villas: villas.length, triangles: Math.round(triangles) },
  };
}
