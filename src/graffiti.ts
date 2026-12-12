// Graffiti "Inzaiamo" sui muri della città (ticket 53):
// - 1 sola texture atlante (public/tex/graffiti-atlas.webp, variante HD pronta via assetUrl), 1 solo BatchedMesh,
//   1 solo materiale TSL (+1 draw call al massimo quando in vista, +0 fuori vista tramite cullBatches).
// - Collocati SOLO su muri naturalmente vuoti e privi di finestre (muri di sostegno in salita del ticket 50,
//   muro di cinta alto su Via Montalto / Corso Mattarella e muri di cinta realmente costruiti da urbanProps.ts
//   su Lungomare, Porto industriale e Via Libica) — mai su palazzi residenziali, monumenti né centro storico.
// - 100% solo grafica: nessun corpo fisico, determinismo invariato al bit.
import * as THREE from 'three/webgpu';
import {
  uv, texture, float, vec3, mix, smoothstep, distance, positionWorld, cameraPosition, mx_noise_float,
} from 'three/tsl';
import type { CityData } from './city';
import type { BuiltWallSeg } from './urbanProps';
import { isReplacedByLandmark } from './landmarks';
import { cullCells, type CullCell } from './graphics';
import { assetUrl } from './platform';
import { wetness } from './ground';

export type GraffitiSpot = {
  label: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  w: number;
  h: number;
};

const CENTRO_BAN = (x: number, z: number) => (x < -1000 && z < 560) || x > 4200;

// Muro di cinta della Caserma Giannettino su Via Montalto (tratto 0) e Corso Piersanti Mattarella (tratto 1),
// stesse coordinate di landmarks.ts: puro intonaco beige alto 3,4 m a campate di ~4,5 m tra lesene (lontano dal varco sul tratto 2).
const CASERMA: [number, number][] = [[1629.1, -591.3], [1672.5, -290.5], [1553.5, -272.1], [1434.5, -255.1]];
const CASERMA_IN: [number, number] = [1420, -450];

/** Piazza 2 graffiti sul muro di cinta alto 3,4 m (Via Montalto e Corso Mattarella), centrati tra due lesene. */
function resolveCasermaWalls(
  level: (x: number, z: number) => number,
  paved: (x: number, z: number) => boolean,
): GraffitiSpot[] {
  const TW = 0.45, LP = 0.5;
  const picks: { edge: number; frac: number; label: string }[] = [
    { edge: 0, frac: 0.46, label: 'Muro di cinta · Via Montalto' },
    { edge: 1, frac: 0.42, label: 'Muro di cinta · Corso Piersanti Mattarella' },
  ];
  const out: GraffitiSpot[] = [];
  for (const { edge, frac, label } of picks) {
    const [ax, az] = CASERMA[edge], [bx, bz] = CASERMA[edge + 1], len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    let nx = -uz, nz = ux; // verso l'interno della caserma (come in landmarks.ts)
    if ((CASERMA_IN[0] - ax) * nx + (CASERMA_IN[1] - az) * nz < 0) { nx = -nx; nz = -nz; }
    const n = Math.round(len / 4.5);
    const k0 = Math.floor(n * frac);
    for (let dk = 0; dk < 8; dk++) {
      const k = k0 + (dk % 2 === 0 ? dk >> 1 : -((dk + 1) >> 1));
      if (k < 1 || k >= n - 1) continue;
      const t0 = (k / n) * len, t1 = ((k + 1) / n) * len;
      const at = (t: number, o: number): [number, number] => [ax + ux * t + nx * o, az + uz * t + nz * o];
      let o = 0.3;
      while (o <= 3 && [t0, (t0 + t1) / 2, t1].some((t) => [0, TW].some((d) => paved(...at(t, o + d))))) o += 0.25;
      if (o > 3) continue;
      const tMid = (t0 + LP + t1) * 0.5;
      const bayW = t1 - (t0 + LP);
      const [mx, mz] = at(tMid, o);
      const gnd = level(mx - nx * 0.4, mz - nz * 0.4);
      const w = Math.min(3.4, bayW - 0.55);
      const h = w * 0.5;
      out.push({
        label,
        x: mx - nx * 0.04,
        y: gnd + 0.55 + h * 0.5,
        z: mz - nz * 0.04,
        nx: -nx,
        ny: 0,
        nz: -nz,
        w,
        h,
      });
      break;
    }
  }
  return out;
}

/** Piazza 3 graffiti sui soli segmenti di muro di cinta REALMENTE costruiti da urbanProps.ts (mai sospesi nel vuoto). */
function resolvePerimeterWalls(data: CityData, builtWalls: BuiltWallSeg[]): GraffitiSpot[] {
  const targets: { road: string; label: string; minH: number }[] = [
    { road: 'Lungomare Dante Alighieri', label: 'Muretto · Lungomare Dante Alighieri', minH: 0.9 },
    { road: 'Isola Zavorra', label: 'Muro porto industriale · Via Isola Zavorra', minH: 2.0 },
    { road: 'Via Libica', label: 'Muro di cinta · Via Libica', minH: 2.0 },
  ];
  const out: GraffitiSpot[] = [];

  for (const tg of targets) {
    const roads = data.roads.filter((r) => r.name.includes(tg.road) && r.pts.length > 1);
    if (!roads.length) continue;

    let best: { seg: BuiltWallSeg; d: number; sign: number } | null = null;
    for (const seg of builtWalls) {
      if (seg.hWall < tg.minH) continue;
      const len = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
      if (len < 4.5) continue;
      const mx = (seg.x0 + seg.x1) * 0.5, mz = (seg.z0 + seg.z1) * 0.5;
      if (CENTRO_BAN(mx, mz) || isReplacedByLandmark(mx, mz)) continue;

      let bestD = Infinity, bestSign = 1;
      for (const r of roads) {
        for (let j = 0; j + 1 < r.pts.length; j++) {
          const [rx0, rz0] = r.pts[j], [rx1, rz1] = r.pts[j + 1];
          const dx = rx1 - rx0, dz = rz1 - rz0, l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((mx - rx0) * dx + (mz - rz0) * dz) / l2));
          const qx = rx0 + dx * t, qz = rz0 + dz * t;
          const d = Math.hypot(mx - qx, mz - qz);
          if (d < bestD) {
            const dot = ((qx - mx) * seg.nx + (qz - mz) * seg.nz) / (d || 1);
            if (Math.abs(dot) > 0.65) {
              bestD = d;
              bestSign = dot >= 0 ? 1 : -1;
            }
          }
        }
      }
      if (bestD < 14 && bestD > 2.5 && (!best || bestD < best.d)) {
        best = { seg, d: bestD, sign: bestSign };
      }
    }

    if (!best) continue;
    const { seg, sign } = best;
    const mx = (seg.x0 + seg.x1) * 0.5, mz = (seg.z0 + seg.z1) * 0.5;
    const myBase = (seg.y0 + seg.y1) * 0.5; // base reale del muro (level - 0.25)
    const nx = seg.nx * sign, nz = seg.nz * sign;
    const visH = seg.hWall - 0.25; // altezza sopra il piano stradale
    const len = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
    const h = Math.min(1.65, visH * 0.80, (len - 0.8) * 0.5);
    const w = h * 2;
    out.push({
      label: tg.label,
      x: mx + nx * (seg.hw + 0.04),
      y: myBase + 0.25 + visH * 0.50,
      z: mz + nz * (seg.hw + 0.04),
      nx,
      ny: 0,
      nz,
      w,
      h,
    });
  }
  return out;
}

/** Individua fino a 3 muri di sostegno verticali (ticket 50) lungo Casa Santa / SP3, con la tag 100% dentro la pietra. */
function resolveRetainingWallSpots(
  data: CityData,
  level: (x: number, z: number) => number,
  soft?: { pos: Float32Array; col: Float32Array },
  maxCount = 3,
): GraffitiSpot[] {
  if (!soft || soft.pos.length < 18) return [];
  const cWall = new THREE.Color('#8f877a'); // stesso colore dei muri di sostegno in roadnet.ts
  const P = soft.pos, C = soft.col;
  const nTris = P.length / 9;

  type Tri2D = { ua: number; ya: number; ub: number; yb: number; uc: number; yc: number };
  type Cluster = {
    n3x: number; n3y: number; n3z: number; // normale 3D unitaria
    hx: number; hz: number; hLen: number;  // componente orizzontale unitaria + sua norma
    tx: number; tz: number;                // tangente orizzontale unitaria
    minU: number; maxU: number; minY: number; maxY: number;
    sumD3: number; count: number;
    tris: Tri2D[];
  };
  const clusters: Cluster[] = [];

  for (let t = 0; t < nTris; t++) {
    const o = t * 9;
    if (Math.abs(C[o] - cWall.r) > 0.03 || Math.abs(C[o + 1] - cWall.g) > 0.03 || Math.abs(C[o + 2] - cWall.b) > 0.03) continue;
    const ax = P[o], ay = P[o + 1], az = P[o + 2];
    const bx = P[o + 3], by = P[o + 4], bz = P[o + 5];
    const cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3;
    if (mx < 1600 || mx > 4350) continue;

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let n3x = e1y * e2z - e1z * e2y;
    let n3y = e1z * e2x - e1x * e2z;
    let n3z = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(n3x, n3y, n3z);
    if (nl < 0.25) continue;
    n3x /= nl; n3y /= nl; n3z /= nl;
    if (Math.abs(n3y) > 0.26) continue;
    const hLen = Math.hypot(n3x, n3z);
    if (hLen < 0.9) continue;
    const hx = n3x / hLen, hz = n3z / hLen;
    const tx = hz, tz = -hx;
    const d3 = n3x * mx + n3y * my + n3z * mz;
    const ua = ax * tx + az * tz, ub = bx * tx + bz * tz, uc = cx * tx + cz * tz;
    const u0 = Math.min(ua, ub, uc), u1 = Math.max(ua, ub, uc);
    const y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);

    let cl = clusters.find((k) => {
      const dot3 = k.n3x * n3x + k.n3y * n3y + k.n3z * n3z;
      if (Math.abs(dot3) <= 0.98) return false;
      const same = dot3 >= 0;
      const dMatch = Math.abs((same ? d3 : -d3) - k.sumD3 / k.count) < 0.35;
      if (!dMatch) return false;
      const uA = same ? u0 : -u1, uB = same ? u1 : -u0;
      return uB >= k.minU - 1.5 && uA <= k.maxU + 1.5 && y1 >= k.minY - 1.5 && y0 <= k.maxY + 1.5;
    });
    if (!cl) {
      cl = {
        n3x, n3y, n3z, hx, hz, hLen, tx, tz,
        minU: u0, maxU: u1, minY: y0, maxY: y1, sumD3: d3, count: 1,
        tris: [{ ua, ya: ay, ub, yb: by, uc, yc: cy }],
      };
      clusters.push(cl);
    } else {
      const same = cl.n3x * n3x + cl.n3y * n3y + cl.n3z * n3z >= 0;
      const s = same ? 1 : -1;
      const tuA = ua * s, tuB = ub * s, tuC = uc * s;
      const uA = Math.min(tuA, tuB, tuC), uB = Math.max(tuA, tuB, tuC);
      cl.minU = Math.min(cl.minU, uA); cl.maxU = Math.max(cl.maxU, uB);
      cl.minY = Math.min(cl.minY, y0); cl.maxY = Math.max(cl.maxY, y1);
      cl.sumD3 += d3 * s; cl.count++;
      cl.tris.push({ ua: tuA, ya: ay, ub: tuB, yb: by, uc: tuC, yc: cy });
    }
  }

  // Intersezione esatta di una sezione verticale u con tutti i triangoli del cluster → [yBot(u), yTop(u)]
  const spanAtU = (tris: Tri2D[], u: number): [number, number] | null => {
    let lo = Infinity, hi = -Infinity;
    const edge = (u0: number, y0: number, u1: number, y1: number) => {
      if ((u0 <= u && u <= u1) || (u1 <= u && u <= u0)) {
        const du = u1 - u0;
        const y = Math.abs(du) < 1e-5 ? (y0 + y1) * 0.5 : y0 + ((u - u0) / du) * (y1 - y0);
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    };
    for (const tr of tris) {
      if (u < Math.min(tr.ua, tr.ub, tr.uc) - 1e-4 || u > Math.max(tr.ua, tr.ub, tr.uc) + 1e-4) continue;
      edge(tr.ua, tr.ya, tr.ub, tr.yb);
      edge(tr.ub, tr.yb, tr.uc, tr.yc);
      edge(tr.uc, tr.yc, tr.ua, tr.ya);
    }
    return lo < hi - 0.2 ? [lo, hi] : null;
  };

  const cands: { spot: GraffitiSpot; score: number }[] = [];
  for (const cl of clusters) {
    const spanU = cl.maxU - cl.minU;
    if (spanU < 4.0) continue;
    const uMid = (cl.minU + cl.maxU) * 0.5;
    const centerSpan = spanAtU(cl.tris, uMid);
    if (!centerSpan || centerSpan[1] - centerSpan[0] < 1.35) continue;

    const d3Avg = cl.sumD3 / cl.count;
    const yGuess = (centerSpan[0] + centerSpan[1]) * 0.5;
    const dHorizGuess = (d3Avg - cl.n3y * yGuess) / cl.hLen;
    const gx0 = cl.hx * dHorizGuess + cl.tx * uMid;
    const gz0 = cl.hz * dHorizGuess + cl.tz * uMid;
    if (CENTRO_BAN(gx0, gz0) || isReplacedByLandmark(gx0, gz0)) continue;

    // La strada deve passare ai PIEDI del muro di sostegno
    let minD = Infinity, sign = 1, roadName = '', roadY = 0;
    for (const r of data.roads) {
      if (r.w < 5) continue;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const [rx0, rz0] = r.pts[i], [rx1, rz1] = r.pts[i + 1];
        const dx = rx1 - rx0, dz = rz1 - rz0, l2 = dx * dx + dz * dz || 1;
        const k = Math.max(0, Math.min(1, ((gx0 - rx0) * dx + (gz0 - rz0) * dz) / l2));
        const qx = rx0 + dx * k, qz = rz0 + dz * k;
        const d = Math.hypot(gx0 - qx, gz0 - qz);
        if (d > 14 || d < 2.4) continue;
        const ry = level(qx, qz);
        if (Math.abs(ry - centerSpan[0]) > 1.1 || centerSpan[1] - ry < 1.35) continue;
        const dot = ((qx - gx0) * cl.hx + (qz - gz0) * cl.hz) / (d || 1);
        if (Math.abs(dot) < 0.65) continue;
        if (d < minD) {
          minD = d;
          sign = dot >= 0 ? 1 : -1;
          roadName = r.name || 'Casa Santa';
          roadY = ry;
        }
      }
    }
    if (minD === Infinity) continue;

    // Calcola la massima tag 2:1 tale che TUTTE e 5 le sezioni verticali in [uMid - w/2, uMid + w/2]
    // stiano strettamente dentro la pietra (margine ≥ 0,20 m sotto il bordo superiore e ≥ 0,12 m sopra il piede).
    let bestW = 0, bestH = 0, bestY = 0;
    for (let hTry = 1.9; hTry >= 0.95; hTry -= 0.1) {
      const wTry = hTry * 2;
      const hw = wTry * 0.5;
      if (uMid - hw < cl.minU + 0.35 || uMid + hw > cl.maxU - 0.35) continue;
      let safeTop = Infinity, safeBot = roadY + 0.12, ok = true;
      for (const frac of [-1, -0.5, 0, 0.5, 1]) {
        const sp = spanAtU(cl.tris, uMid + frac * hw);
        if (!sp) { ok = false; break; }
        if (sp[1] - 0.20 < safeTop) safeTop = sp[1] - 0.20;
        if (sp[0] + 0.12 > safeBot) safeBot = sp[0] + 0.12;
      }
      if (!ok) continue;
      if (safeTop - safeBot >= hTry) {
        bestW = wTry;
        bestH = hTry;
        bestY = (safeBot + safeTop) * 0.5;
        break;
      }
    }
    if (!bestW) continue;

    // Punto 3D esatto sul piano inclinato del muro alla quota bestY, scostato di 4 cm verso la strada
    const nx = cl.n3x * sign, ny = cl.n3y * sign, nz = cl.n3z * sign;
    // Solo muri di sostegno in scavo a scarpa 8:1 (ny > 0.06: il muro arretra salendo dal bordo strada;
    // esclude le gonne verticali `skirts` con ny ≈ 0 sotto i bordi sospesi e i riporti a valle con ny < 0).
    if (ny < 0.06) continue;
    const dHoriz = (d3Avg - cl.n3y * bestY) / cl.hLen;
    const gx = cl.hx * dHoriz + cl.tx * uMid;
    const gz = cl.hz * dHoriz + cl.tz * uMid;
    const score = bestH * 6 + Math.min(spanU, 14) - minD * 0.4;
    cands.push({
      score,
      spot: {
        label: `Muro di sostegno · ${roadName}`,
        x: gx + nx * 0.04,
        y: bestY,
        z: gz + nz * 0.04,
        nx,
        ny,
        nz,
        w: bestW,
        h: bestH,
      },
    });
  }

  cands.sort((a, b) => b.score - a.score);
  const picked: GraffitiSpot[] = [];
  for (const c of cands) {
    if (picked.length >= maxCount) break;
    if (picked.some((p) => Math.hypot(p.x - c.spot.x, p.z - c.spot.z) < 90)) continue;
    picked.push(c.spot);
  }
  return picked;
}

/** Materiale TSL condiviso dei graffiti: vernice opaca spruzzata con lieve usura (alfa a rumore) e luce PBR giorno/sera. */
function createGraffitiMaterial() {
  let tex: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    tex = new THREE.TextureLoader().load(assetUrl('/tex/graffiti-atlas.webp'));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  }

  const mat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  if (tex) {
    const samp = texture(tex, uv());
    const nCoarse = mx_noise_float(positionWorld.mul(2.4));
    const nFine = mx_noise_float(positionWorld.mul(13.5));
    const wallGrain = nCoarse.mul(0.55).add(nFine.mul(0.45));
    const wearMask = smoothstep(-0.42, 0.32, wallGrain);
    const distCam = distance(positionWorld, cameraPosition);
    const distFade = float(1).sub(smoothstep(155, 250, distCam));

    mat.colorNode = samp.rgb.mul(float(0.95).add(wallGrain.mul(0.09)));
    mat.opacityNode = samp.a.mul(mix(float(0.76), float(0.96), wearMask)).mul(distFade);
    mat.roughnessNode = mix(float(0.86).add(nFine.mul(0.08)), float(0.42), wetness.mul(0.65)).clamp(0.32, 0.96);
    mat.emissiveNode = vec3(0, 0, 0);
  }
  return mat;
}

/** Costruisce tutte le decalcomanie graffiti della città in 1 solo BatchedMesh (+1 draw call max) con culling per cella. */
export function buildGraffiti(
  data: CityData,
  scene: THREE.Scene,
  level: (x: number, z: number) => number,
  paved: (x: number, z: number) => boolean,
  builtWalls: BuiltWallSeg[],
  soft?: { pos: Float32Array; col: Float32Array },
): { cull: CullCell[]; spots: GraffitiSpot[] } {
  const spots: GraffitiSpot[] = [
    ...resolveCasermaWalls(level, paved),
    ...resolvePerimeterWalls(data, builtWalls),
    ...resolveRetainingWallSpots(data, level, soft, 1),
  ];

  if (!spots.length) return { cull: [], spots };

  const geo = new THREE.PlaneGeometry(1, 1);
  geo.computeBoundingSphere();
  const mat = createGraffitiMaterial();
  const bm = new THREE.BatchedMesh(
    spots.length,
    geo.getAttribute('position').count,
    geo.index ? geo.index.count : 0,
    mat,
  );
  bm.name = 'graffiti';
  bm.castShadow = false;
  bm.receiveShadow = true;
  bm.frustumCulled = false;
  bm.sortObjects = false;
  bm.perObjectFrustumCulled = false;

  const gid = bm.addGeometry(geo);
  const m4 = new THREE.Matrix4();
  const rotM = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const rightV = new THREE.Vector3(), upV = new THREE.Vector3(), normV = new THREE.Vector3();
  const cull: CullCell[] = [];

  for (const s of spots) {
    normV.set(s.nx, s.ny, s.nz).normalize();
    rightV.crossVectors(up, normV).normalize();
    upV.crossVectors(normV, rightV).normalize();
    q.setFromRotationMatrix(rotM.makeBasis(rightV, upV, normV));
    const iid = bm.addInstance(gid);
    bm.setMatrixAt(iid, m4.compose(pos.set(s.x, s.y, s.z), q, sc.set(s.w, s.h, 1)));
    cull.push(...cullCells(bm, new THREE.Vector3(s.x, s.y, s.z), 260, [iid], [s.x, s.y, s.z], Math.max(s.w, s.h) * 0.6));
  }

  geo.dispose();
  scene.add(bm);
  return { cull, spots };
}
