// Il monte di Erice dal rilievo TINITALY/1.1 (INGV, CC BY 4.0; scripts/build-dem.mjs). Quota di gioco = rilievo − 25 m,
// mai sotto 0: Trapani (sotto i 25 m) resta piatta com'era, il terreno nasce dove comincia la salita, senza gradini.
// Erice sta così a ~725 m invece di 750: non si nota.
// - H(x, z): quota del terreno, conservativa (il massimo delle due triangolazioni possibili della cella), così ciò che
//   ci si appoggia non viene bucato dal terreno né visivo né fisico.
// - roads(): profilo delle strade sul pendio (piano in sezione, liscio lungo la strada) e quota stradale level(x, z).
// - Mesh a celle di 320 m: fitta (20 m) vicino alla camera, rada (80 m) lontano, con bandelle sui bordi contro le fessure.
// - Collisioni: campi di altezza Jolt statici dove c'è rilievo; sul mare -30 m, così chi esce dalla banchina cade in acqua.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vertexColor, mix, smoothstep, positionLocal, cameraPosition, distance, color } from 'three/tsl';

type Pt = [number, number];
type Meta = { x0: number; z0: number; step: number; nx: number; nz: number; unit: number; sea: number; attribution: string };
// Foschia del monte sulla distanza vera (anche nel fondale scalato: positionLocal è la posizione non scalata), al posto
// della nebbia della città, che a 1,8 km lo cancellerebbe: Erice da Trapani si vede bene.
export function hazeMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, flatShading: true, fog: false });
  m.colorNode = mix(vertexColor(), color('#b7cddd'), smoothstep(400, 9000, distance(positionLocal, cameraPosition)).mul(0.6));
  return m;
}

const LIFT = 25, CELL = 16, FINE_NEAR = 900, SKIRT = 15, SEA_FLOOR = -30, SIDE = 2;

export type Terrain = ReturnType<typeof makeTerrain>;

export async function loadTerrain() {
  const [meta, buf] = await Promise.all([
    fetch('/data/dem.json').then((r) => r.json() as Promise<Meta>),
    fetch('/data/dem.bin').then((r) => r.arrayBuffer()),
  ]);
  return makeTerrain(meta, new Int16Array(buf));
}

/** Terreno piatto (pagine di prova senza rilievo). */
export const flatTerrain = () => makeTerrain({ x0: 0, z0: 0, step: 1, nx: 2, nz: 2, unit: 0.1, sea: -32768, attribution: '' }, new Int16Array(4));

export function makeTerrain(m: Meta, raw: Int16Array) {
  const { nx, nz, step, x0, z0 } = m;
  const g = new Float32Array(nx * nz), sea = new Uint8Array(nx * nz);
  for (let i = 0; i < g.length; i++) {
    if (raw[i] === m.sea) sea[i] = 1;
    else g[i] = Math.max(0, raw[i] * m.unit - LIFT);
  }
  const at = (i: number, j: number) => g[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const H = (x: number, z: number) => {
    const fx = (x - x0) / step, fz = (z - z0) / step;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    if (a === 0 && b === 0 && c === 0 && d === 0) return 0;
    const t1 = tx > tz ? a + (b - a) * tx + (d - b) * tz : a + (c - a) * tz + (d - c) * tx; // diagonale a-d
    const t2 = tx + tz < 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz); // diagonale b-c
    return Math.max(t1, t2);
  };

  // Mesh: per cella di CELL passi, una versione fitta e una rada; si accende l'una o l'altra secondo la distanza.
  const cells: { fine: THREE.Mesh | null; coarse: THREE.Mesh; c: THREE.Vector3; ci: number; cj: number; group: THREE.Group }[] = [];
  const C_LOW = new THREE.Color('#b0a46e'), C_MACCHIA = new THREE.Color('#6f7a45'), C_ROCK = new THREE.Color('#a79e8a');
  const material = hazeMaterial();
  const cellMesh = (ci: number, cj: number, k: number) => {
    const n = CELL / k + 1, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    const y = (i: number, j: number) => (sea[Math.min(nz - 1, j) * nx + Math.min(nx - 1, i)] ? -10 : at(i, j) || -0.1); // piano: sotto la terraferma piatta
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const i = ci * CELL + a * k, j = cj * CELL + b * k, h = y(i, j);
      pos.push(x0 + i * step, h, z0 + j * step);
      // Colore: erba secca in basso, macchia sui versanti, roccia calcarea dove è ripido; macchie fisse dal punto.
      const s = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * step);
      const r = ((((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000) / 1000;
      c.copy(C_LOW).lerp(C_MACCHIA, Math.min(1, h / 120) * (0.6 + r * 0.4)).lerp(C_ROCK, THREE.MathUtils.smoothstep(s, 0.45, 0.9));
      col.push(c.r, c.g, c.b);
    }
    for (let b = 0; b + 1 < n; b++) for (let a = 0; a + 1 < n; a++) { const p = b * n + a; idx.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); }
    // Bandelle: il bordo ripetuto SKIRT metri più in basso, così tra cella fitta e rada non si vede il cielo.
    const edge = [...Array(n).keys()].map((a) => a).concat([...Array(n).keys()].map((b) => b * n + n - 1)).concat([...Array(n).keys()].map((a) => (n - 1) * n + n - 1 - a)).concat([...Array(n).keys()].map((b) => (n - 1 - b) * n));
    const base = pos.length / 3;
    edge.forEach((p) => { pos.push(pos[p * 3], pos[p * 3 + 1] - SKIRT, pos[p * 3 + 2]); col.push(col[p * 3], col[p * 3 + 1], col[p * 3 + 2]); });
    for (let e = 0; e + 1 < edge.length; e++) idx.push(edge[e], edge[e + 1], base + e, edge[e + 1], base + e + 1, base + e);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  };
  const hasRelief = (i0: number, j0: number, n: number) => {
    for (let j = j0; j <= Math.min(nz - 1, j0 + n); j++) for (let i = i0; i <= Math.min(nx - 1, i0 + n); i++) if (g[j * nx + i] > 0) return true;
    return false;
  };

  return {
    attribution: m.attribution,
    H,
    /** Mesh del terreno, celle con rilievo. */
    build(scene: THREE.Scene) {
      const group = new THREE.Group();
      for (let cj = 0; cj * CELL < nz - 1; cj++) for (let ci = 0; ci * CELL < nx - 1; ci++) {
        if (ci * CELL + CELL > nx - 1 || cj * CELL + CELL > nz - 1 || !hasRelief(ci * CELL, cj * CELL, CELL)) continue;
        const coarse = cellMesh(ci, cj, 4); // la fitta si costruisce quando la camera si avvicina
        group.add(coarse);
        cells.push({ fine: null, coarse, c: coarse.geometry.boundingSphere!.center, ci, cj, group });
      }
      scene.add(group);
    },
    /** Tutto il rilievo a 80 m in una mesh, per il fondale (backdrop.ts la scala attorno alla camera). */
    backdrop() {
      const parts: THREE.BufferGeometry[] = [];
      for (let cj = 0; cj * CELL + CELL <= nz - 1; cj++) for (let ci = 0; ci * CELL + CELL <= nx - 1; ci++)
        if (hasRelief(ci * CELL, cj * CELL, CELL)) parts.push(cellMesh(ci, cj, 4).geometry);
      return parts.length ? new THREE.Mesh(mergeGeometries(parts)!, hazeMaterial()) : null;
    },
    /** Ogni frame: celle fitte vicino alla camera, rade lontano. */
    update(cam: THREE.Vector3) {
      for (const k of cells) {
        const near = k.c.distanceTo(cam) < FINE_NEAR;
        if (near && !k.fine) { k.fine = cellMesh(k.ci, k.cj, 1); k.fine.castShadow = true; k.group.add(k.fine); }
        if (k.fine) k.fine.visible = near;
        k.coarse.visible = !near;
      }
    },
    /** Collisioni: campi di altezza statici da 32 celle (640 m) dove c'è rilievo; mare a -30 m. */
    colliders(world: any) {
      const C = 32;
      for (let j0 = 0; j0 + C < nz; j0 += C) for (let i0 = 0; i0 + C < nx; i0 += C) {
        if (!hasRelief(i0, j0, C)) continue;
        const heights = new Float32Array((C + 1) * (C + 1));
        for (let b = 0; b <= C; b++) for (let a = 0; a <= C; a++) { const k = (j0 + b) * nx + i0 + a; heights[b * (C + 1) + a] = sea[k] ? SEA_FLOOR : g[k]; }
        world.createHeightfieldChunk({ x: x0 + i0 * step, z: z0 + j0 * step, size: C * step, cells: C, heights });
      }
    },
    /** Strade sul pendio: profilo per strada (punti ogni 5 m con quota, null se in piano) e quota stradale level(x, z). */
    roads(roads: { w: number; pts: Pt[] }[]) {
      const profiles = roads.map((r) => {
        const hw = r.w / 2 + SIDE, pts = resample(r.pts, 5);
        const rawY = pts.map((p, i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const nX = -(b[1] - a[1]) / l, nZ = (b[0] - a[0]) / l, h = Math.max(H(p[0], p[1]), H(p[0] + nX * hw, p[1] + nZ * hw), H(p[0] - nX * hw, p[1] - nZ * hw));
          return h > 0 ? h + 0.25 : 0;
        });
        if (!rawY.some((y) => y > 0)) return null;
        // Liscia lungo la strada (media su ±20 m) senza mai scendere sotto il terreno.
        const y = rawY.map((v, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 4); k <= Math.min(rawY.length - 1, i + 4); k++) { s += rawY[k]; n++; } return Math.max(v, s / n); });
        return pts.map((p, i): [number, number, number] => [p[0], p[1], y[i]]);
      });
      // Quota stradale: il campione di profilo più vicino, se entro carreggiata + marciapiede + 1 m; se no il terreno
      // (così chi esce di strada verso valle non viene riportato su dalla rete del kit).
      const GRID = 12, grid = new Map<number, [number, number, number, number][]>(), key = (gx: number, gz: number) => (gx + 4096) * 8192 + gz + 4096;
      profiles.forEach((pr, ri) => {
        if (pr) for (const [x, z, y] of pr) { const k = key(Math.floor(x / GRID), Math.floor(z / GRID)); (grid.get(k) ?? grid.set(k, []).get(k)!).push([x, z, y, (roads[ri].w / 2 + SIDE + 1) ** 2]); }
      });
      // Bandierine sulla griglia del rilievo: c'è una strada in salita entro una cella? In città no: una sola lettura.
      const near = new Uint8Array(nx * nz);
      for (const k of grid.keys()) {
        const gx = Math.floor(k / 8192) - 4096, gz = (k % 8192) - 4096, i = Math.floor((gx * GRID - x0) / step), j = Math.floor((gz * GRID - z0) / step);
        for (let b = j - 1; b <= j + 2; b++) for (let a = i - 1; a <= i + 2; a++) if (a >= 0 && b >= 0 && a < nx && b < nz) near[b * nx + a] = 1;
      }
      const level = (x: number, z: number) => {
        const ci = Math.floor((x - x0) / step), cj = Math.floor((z - z0) / step);
        if (ci < 0 || cj < 0 || ci >= nx || cj >= nz || !near[cj * nx + ci]) return H(x, z);
        let best = -1, bd = Infinity;
        const gx = Math.floor(x / GRID), gz = Math.floor(z / GRID);
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const s of grid.get(key(gx + dx, gz + dz)) ?? []) {
          const d = (s[0] - x) ** 2 + (s[1] - z) ** 2;
          if (d < s[3] && d < bd) { bd = d; best = s[2]; }
        }
        return best >= 0 ? best : H(x, z);
      };
      return { profiles, level };
    },
  };
}

function resample(pts: Pt[], stepM: number): Pt[] {
  const out: Pt[] = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / stepM));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}
