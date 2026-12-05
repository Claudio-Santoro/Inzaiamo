// Vegetazione mediterranea sui versanti di Monte Erice e Martogna (ticket 19):
// pini domestici/marittimi (Pineta di Martogna), cipressi, ulivi, macchia mediterranea e agavi lungo la SP31.
// Posizionamento deterministico guidato da ESA WorldCover (terrain.wcAt), quota, pendenza ed esclusioni da strade,
// scarpate ed edifici. Due soli BatchedMesh (+2 draw call su WebGL2, +≤7 su WebGPU):
//   1. `nearBatch`: 5 geometrie 3D scolpite (entro ~460 m, ombre portate entro il frustum del sole);
//   2. `farBatch`:  2 impostor opachi leggerissimi (8-14 tri, nessuna alphaTest, fino alla foschia ~2 km).
// Solo grafica: la fisica e il determinismo (ticket 11) restano invariati.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Terrain } from './terrain';

type Seg = [number, number, number, number, number, number, number]; // ax, ay, az, bx, by, bz, halfW
type Building = { pts: [number, number][] };

export type Vegetation = {
  update(cam: THREE.Vector3, cullScale?: number): void;
  stats: { near: number; far: number; byKind: Record<Species, number> };
};

type Species = 'pine' | 'cypress' | 'olive' | 'macchia' | 'agave';

const SPECIES_LIST: readonly Species[] = ['pine', 'cypress', 'olive', 'macchia', 'agave'];
const CELL = 240; // riquadri di culling LOD (m)
const NEAR_DIST = 360; // passaggio 3D → impostor (m, scalato dal preset grafico)
const FAR_DIST = 2000; // spegnimento oltre la foschia (m, scalato dal preset grafico)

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

/** Pino domestico / marittimo (Pineta di Martogna): tronco rosso-bruno + chioma a ombrello piena in quattro lobi. */
function buildPineGeo() {
  const trunk = shadeY(new THREE.CylinderGeometry(0.2, 0.38, 6.4, 5).translate(0, 2.6, 0), '#472f1f', '#734d34', -0.6, 5.8);
  // Rami ancorati al centro del fusto (y = 4,4) che salgono aprendosi verso i lobi laterali della chioma.
  const b1 = shadeY(new THREE.CylinderGeometry(0.08, 0.14, 2.1, 4).translate(0, 1.05, 0).rotateZ(0.55).rotateY(-0.45).translate(0, 4.35, 0), '#523624', '#6d4830', 4.3, 6.0);
  const b2 = shadeY(new THREE.CylinderGeometry(0.08, 0.14, 2.0, 4).translate(0, 1.0, 0).rotateZ(-0.52).rotateY(2.55).translate(0, 4.3, 0), '#523624', '#6d4830', 4.3, 6.0);
  const cMain = shadeY(new THREE.IcosahedronGeometry(2.9, 0).scale(1.32, 0.48, 1.28).translate(0, 6.65, 0), '#1d3819', '#375c2a', 5.2, 8.0);
  const cSide1 = shadeY(new THREE.IcosahedronGeometry(2.15, 0).scale(1.18, 0.42, 1.12).translate(-1.55, 5.95, 0.8), '#1a3317', '#325426', 4.9, 6.9);
  const cSide2 = shadeY(new THREE.IcosahedronGeometry(2.05, 0).scale(1.12, 0.4, 1.15).translate(1.45, 5.8, -0.9), '#1b3418', '#305224', 4.8, 6.7);
  const cTop = shadeY(new THREE.IcosahedronGeometry(1.75, 0).scale(1.15, 0.38, 1.1).translate(0.2, 7.25, 0.25), '#254420', '#3e6630', 6.5, 7.9);
  const geo = mergeGeometries([trunk, b1, b2, cMain, cSide1, cSide2, cTop])!;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Cipresso mediterraneo: fusto snello a fiamma, verde cupo. */
function buildCypressGeo() {
  const trunk = shadeY(new THREE.CylinderGeometry(0.13, 0.22, 1.8, 5).translate(0, 0.4, 0), '#4a3627', '#664a35', -0.5, 1.3);
  const low = shadeY(new THREE.CylinderGeometry(0.82, 0.48, 2.2, 6).translate(0, 2.0, 0), '#1a3219', '#274623', 0.9, 3.1);
  const mid = shadeY(new THREE.CylinderGeometry(0.62, 0.84, 2.8, 6).translate(0, 4.4, 0), '#213c1f', '#31562b', 3.0, 5.8);
  const top = shadeY(new THREE.ConeGeometry(0.62, 3.3, 6).translate(0, 7.4, 0), '#2a4a26', '#3d6634', 5.8, 9.0);
  const geo = mergeGeometries([trunk, low, mid, top])!;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Ulivo siciliano: tronco nodoso basso e chioma ampia verde-argento. */
function buildOliveGeo() {
  const t1 = shadeY(new THREE.CylinderGeometry(0.17, 0.32, 2.2, 5).rotateZ(0.12).translate(-0.1, 0.6, 0), '#4c4338', '#736757', -0.5, 1.7);
  const t2 = shadeY(new THREE.CylinderGeometry(0.11, 0.19, 1.6, 4).rotateZ(-0.35).translate(0.35, 1.45, 0.15), '#554b3f', '#766b5b', 0.7, 2.2);
  const c1 = shadeY(new THREE.IcosahedronGeometry(1.55, 0).scale(1.18, 0.68, 1.12).translate(-0.55, 2.85, 0.25), '#586946', '#86976e', 1.8, 3.9);
  const c2 = shadeY(new THREE.IcosahedronGeometry(1.4, 0).scale(1.12, 0.62, 1.05).translate(0.85, 2.65, -0.35), '#546542', '#82936a', 1.7, 3.6);
  const c3 = shadeY(new THREE.IcosahedronGeometry(1.15, 0).scale(1.0, 0.62, 1.0).translate(0.1, 3.45, -0.05), '#627350', '#91a17a', 2.7, 4.2);
  const geo = mergeGeometries([t1, t2, c1, c2, c3])!;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Macchia mediterranea (lentisco, ginepro, mirto): cespuglio basso a cuscini che abbraccia il pendio. */
function buildMacchiaGeo() {
  const m1 = shadeY(new THREE.IcosahedronGeometry(1.4, 0).scale(1.35, 0.62, 1.18).translate(0, 0.36, 0), '#293e1d', '#49612b', -0.4, 1.25);
  const m2 = shadeY(new THREE.IcosahedronGeometry(1.05, 0).scale(1.18, 0.56, 1.05).translate(1.05, 0.24, 0.5), '#304521', '#546931', -0.35, 0.9);
  const m3 = shadeY(new THREE.IcosahedronGeometry(0.92, 0).scale(1.08, 0.6, 1.0).translate(-0.88, 0.2, -0.58), '#243819', '#425927', -0.35, 0.8);
  const geo = mergeGeometries([m1, m2, m3])!;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Agave siciliana: rosetta di 9 foglie carnose verde-azzurro lungo le scarpate della SP31. */
function buildAgaveGeo() {
  const blades: THREE.BufferGeometry[] = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (i % 2) * 0.18;
    const pitch = i % 3 === 0 ? 0.42 : i % 3 === 1 ? 0.72 : 1.02; // corone interne più erette
    const len = i % 3 === 0 ? 1.3 : i % 3 === 1 ? 1.15 : 0.92;
    const w = 0.17;
    // Foglia a 2 segmenti (4 triangoli) che si assottiglia verso la punta
    const p = [
      -w, -0.15, 0,   w, -0.15, 0,   w * 0.62, 0.12, len * 0.52,
      -w, -0.15, 0,   w * 0.62, 0.12, len * 0.52,   -w * 0.62, 0.12, len * 0.52,
      -w * 0.62, 0.12, len * 0.52,   w * 0.62, 0.12, len * 0.52,   0, 0.04, len,
      // faccia inferiore per la leggibilità dal basso sui tornanti
      w, -0.15, 0,   -w, -0.15, 0,   -w * 0.62, 0.12, len * 0.52,
      w, -0.15, 0,   -w * 0.62, 0.12, len * 0.52,   w * 0.62, 0.12, len * 0.52,
      w * 0.62, 0.12, len * 0.52,   -w * 0.62, 0.12, len * 0.52,   0, 0.04, len,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.rotateX(-pitch).rotateY(a);
    blades.push(shadeY(g, '#3b6156', '#6c988a', -0.2, 1.05));
  }
  const geo = mergeGeometries(blades)!;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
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
): Vegetation {
  const emptyStats = { near: 0, far: 0, byKind: { pine: 0, cypress: 0, olive: 0, macchia: 0, agave: 0 } };
  // In Node (verifica-rete.mjs / terrain piatto) `wcAt` torna [0,0,0] e il terreno è piatto: nessuna vegetazione.
  const b = terrain.bounds;
  if (!b || b.sx < 100) return { update() {}, stats: emptyStats };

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
  const byKind: Record<Species, number> = { pine: 0, cypress: 0, olive: 0, macchia: 0, agave: 0 };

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

  const tryPlace = (x: number, z: number, kind: Species, r1: number, r2: number, r3: number) => {
    const yH = terrain.H(x, z);
    if (yH < 1.2) return; // pianura piatta di Trapani e mare: restano gli alberi/palme OSM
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
        const kind: Species = p < 0.72 ? 'macchia' : 'agave';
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
      ? (p < 0.42 ? 'agave' : 'macchia') // bordo immediato dei tornanti: agavi e macchia bassa, visuale libera
      : Math.max(wood, gr * 0.65) >= 0.32
        ? (p < 0.48 ? 'pine' : p < 0.62 ? 'cypress' : 'macchia')
        : crop >= 0.28 && y < 440
          ? (p < 0.32 ? 'olive' : p < 0.76 ? 'macchia' : p < 0.90 ? 'agave' : 'pine')
          : (p < 0.60 ? 'macchia' : p < 0.85 ? 'agave' : 'cypress');
    tryPlace(x, z, kind, r0, r2, r3);
  }

  if (!items.length) return { update() {}, stats: emptyStats };

  // Costruzione dei 2 BatchedMesh: vicino (5 geometrie 3D) e lontano (2 impostor opachi).
  const nearGeos: Record<Species, THREE.BufferGeometry> = {
    pine: buildPineGeo(),
    cypress: buildCypressGeo(),
    olive: buildOliveGeo(),
    macchia: buildMacchiaGeo(),
    agave: buildAgaveGeo(),
  };
  const nearMaxVerts = SPECIES_LIST.reduce((s, k) => s + nearGeos[k].getAttribute('position').count, 0);
  const nearMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true });
  const nearBatch = new THREE.BatchedMesh(items.length, nearMaxVerts, 0, nearMat);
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
    farBatch.castShadow = false;
    farBatch.receiveShadow = false;
    farBatch.frustumCulled = false;
    farBatch.sortObjects = false;
    farTreeGid = farBatch.addGeometry(farTreeGeo);
    farBushGid = farBatch.addGeometry(farBushGeo);
  }
  farTreeGeo.dispose();
  farBushGeo.dispose();

  // Popola matrici, colori e celle di culling LOD (240 m).
  type Cell = { c: THREE.Vector3; nearIds: number[]; farIds: number[]; mode: -1 | 0 | 1 | 2 };
  const cellMap = new Map<number, { sx: number; sy: number; sz: number; n: number; nearIds: number[]; farIds: number[] }>();
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();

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
      const isTree = it.kind === 'pine' || it.kind === 'cypress';
      if (it.kind === 'cypress') {
        sc.set(it.sx * 0.38, it.sy * 1.15, it.sz * 0.38);
        mtx.compose(pos, q, sc);
      } else if (it.kind === 'olive') {
        sc.set(it.sx * 1.55, it.sy * 2.1, it.sz * 1.55);
        mtx.compose(pos, q, sc);
      }
      fid = farBatch.addInstance(isTree ? farTreeGid : farBushGid);
      farBatch.setMatrixAt(fid, mtx);
      // Tinta leggermente adattata per distinguere cipressi scuri e ulivi argentati anche sull'impostor.
      if (it.kind === 'cypress') col.setRGB(it.r * 0.78, it.g * 0.85, it.b * 0.78);
      else if (it.kind === 'olive') col.setRGB(it.r * 1.12, it.g * 1.12, it.b * 1.05);
      else col.setRGB(it.r, it.g, it.b);
      farBatch.setColorAt(fid, col);
      farBatch.setVisibleAt(fid, false);
    }

    const ck = rKey(Math.floor(it.x / CELL), Math.floor(it.z / CELL));
    let cell = cellMap.get(ck);
    if (!cell) { cell = { sx: 0, sy: 0, sz: 0, n: 0, nearIds: [], farIds: [] }; cellMap.set(ck, cell); }
    cell.sx += it.x; cell.sy += it.y; cell.sz += it.z; cell.n++;
    cell.nearIds.push(nid);
    if (fid >= 0) cell.farIds.push(fid);
  }

  const cells: Cell[] = [...cellMap.values()].map((c) => ({
    c: new THREE.Vector3(c.sx / c.n, c.sy / c.n, c.sz / c.n),
    nearIds: c.nearIds,
    farIds: c.farIds,
    mode: -1,
  }));

  scene.add(nearBatch);
  if (farBatch) scene.add(farBatch);

  return {
    stats: { near: items.length, far: farItemsCount, byKind },
    update(cam: THREE.Vector3, cullScale = 1) {
      const nearR = NEAR_DIST * cullScale + CELL * 0.71;
      const farR = FAR_DIST * cullScale + CELL * 0.71;
      for (const cell of cells) {
        const d = cell.c.distanceTo(cam);
        const next: 0 | 1 | 2 = d < nearR ? 1 : d < farR ? 2 : 0;
        if (next === cell.mode) continue;
        const showNear = next === 1, showFar = next === 2;
        if (cell.mode === -1 || (cell.mode === 1) !== showNear) {
          for (const id of cell.nearIds) nearBatch.setVisibleAt(id, showNear);
        }
        if (farBatch && (cell.mode === -1 || (cell.mode === 2) !== showFar)) {
          for (const id of cell.farIds) farBatch.setVisibleAt(id, showFar);
        }
        cell.mode = next;
      }
    },
  };
}
