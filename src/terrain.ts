// Il monte di Erice dal rilievo TINITALY/1.1 (INGV, CC BY 4.0; scripts/build-dem.mjs). Quota di gioco = rilievo − 25 m,
// mai sotto 0: Trapani (sotto i 25 m) resta piatta com'era, il terreno nasce dove comincia la salita, senza gradini.
// Erice sta così a ~725 m invece di 750: non si nota.
// - H(x, z): quota del terreno, con la stessa triangolazione dei campi di altezza di Jolt (diagonale dal nodo (i, j) a
//   (i+1, j+1)) e della mesh visiva: grafica e fisica coincidono.
// - roads(): strade in salita (hillroads.ts) e terreno adattato a loro; quota della superficie level(x, z).
// - Mesh a celle di 320 m: fitta (10 m) vicino alla camera, rada (40 m) lontano, con bandelle sui bordi contro le fessure.
// - Collisioni: campi di altezza Jolt statici dove c'è rilievo; sul mare -30 m, così chi esce dalla banchina cade in acqua.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHillRoads, baryY } from './hillroads';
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

const LIFT = 25, CELL = 32, FINE_NEAR = 900, SKIRT = 15, SEA_FLOOR = -30, SIDE = 2;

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
  const g0 = Float32Array.from(g); // rilievo naturale, prima che le strade adattino il terreno
  const at = (i: number, j: number) => g[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  // Quota sui triangoli della griglia, diagonale (i, j)-(i+1, j+1) come Jolt e come la mesh.
  const sampler = (arr: Float32Array) => (x: number, z: number) => {
    const fx = (x - x0) / step, fz = (z - z0) / step;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, k = j * nx + i;
    const a = arr[k], b = arr[k + 1], c = arr[k + nx], d = arr[k + nx + 1];
    return tx > tz ? a + (b - a) * tx + (d - b) * tz : a + (c - a) * tz + (d - c) * tx;
  };
  const H = sampler(g), Hn = sampler(g0);

  // Mesh: per cella di CELL passi, una versione fitta e una rada; si accende l'una o l'altra secondo la distanza.
  const cells: { fine: THREE.Mesh | null; coarse: THREE.Mesh; c: THREE.Vector3; ci: number; cj: number; group: THREE.Group }[] = [];
  const C_LOW = new THREE.Color('#b0a46e'), C_MACCHIA = new THREE.Color('#6f7a45'), C_ROCK = new THREE.Color('#a79e8a');
  const material = hazeMaterial();
  // Colore di un nodo dal rilievo naturale: erba secca in basso, macchia sui versanti, roccia calcarea dove è ripido;
  // macchie fisse dal punto. colorAt lo interpola, così le scarpate delle strade si fondono col terreno.
  const at0 = (i: number, j: number) => g0[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const nodeColor = (i: number, j: number, c: THREE.Color) => {
    const h = at0(i, j), s = Math.hypot(at0(i + 1, j) - at0(i - 1, j), at0(i, j + 1) - at0(i, j - 1)) / (2 * step);
    const r = ((((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000) / 1000;
    return c.copy(C_LOW).lerp(C_MACCHIA, Math.min(1, h / 120) * (0.6 + r * 0.4)).lerp(C_ROCK, THREE.MathUtils.smoothstep(s, 0.45, 0.9));
  };
  const q0 = new THREE.Color(), q1 = new THREE.Color(), q2 = new THREE.Color(), q3 = new THREE.Color();
  const colorAt = (x: number, z: number, c: THREE.Color) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / step)), fz = Math.min(nz - 1.001, Math.max(0, (z - z0) / step)), i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    nodeColor(i, j, q0); nodeColor(i + 1, j, q1); nodeColor(i, j + 1, q2); nodeColor(i + 1, j + 1, q3);
    return c.copy(q0.lerp(q1, tx)).lerp(q2.lerp(q3, tx), tz);
  };
  // low: la mesh rada vicina (oltre FINE_NEAR) sta 1,5 m sotto quella vera, così nelle conche non copre le strade.
  const cellMesh = (ci: number, cj: number, k: number, low = false) => {
    const n = CELL / k + 1, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    const y = (i: number, j: number) => (sea[Math.min(nz - 1, j) * nx + Math.min(nx - 1, i)] ? -10 : at(i, j) ? at(i, j) - (low ? 1.5 : 0) : -0.1); // piano: sotto la terraferma piatta
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const i = ci * CELL + a * k, j = cj * CELL + b * k, h = y(i, j);
      pos.push(x0 + i * step, h, z0 + j * step);
      nodeColor(i, j, c);
      col.push(c.r, c.g, c.b);
    }
    // stessa diagonale dei campi di altezza di Jolt: (i, j)-(i+1, j+1)
    for (let b = 0; b + 1 < n; b++) for (let a = 0; a + 1 < n; a++) { const p = b * n + a; idx.push(p, p + n, p + n + 1, p, p + n + 1, p + 1); }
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
      group.name = 'terreno';
      for (let cj = 0; cj * CELL < nz - 1; cj++) for (let ci = 0; ci * CELL < nx - 1; ci++) {
        if (ci * CELL + CELL > nx - 1 || cj * CELL + CELL > nz - 1 || !hasRelief(ci * CELL, cj * CELL, CELL)) continue;
        const coarse = cellMesh(ci, cj, 4, true); // rada a 40 m; la fitta (10 m) si costruisce quando la camera si avvicina
        group.add(coarse);
        cells.push({ fine: null, coarse, c: coarse.geometry.boundingSphere!.center, ci, cj, group });
      }
      scene.add(group);
    },
    /** Tutto il rilievo a 80 m in una mesh, per il fondale (backdrop.ts la scala attorno alla camera). */
    backdrop() {
      const parts: THREE.BufferGeometry[] = [];
      for (let cj = 0; cj * CELL + CELL <= nz - 1; cj++) for (let ci = 0; ci * CELL + CELL <= nx - 1; ci++)
        if (hasRelief(ci * CELL, cj * CELL, CELL)) parts.push(cellMesh(ci, cj, 8).geometry);
      return parts.length ? new THREE.Mesh(mergeGeometries(parts)!, hazeMaterial()) : null;
    },
    /** Ogni frame: celle fitte vicino alla camera, rade lontano. */
    update(cam: THREE.Vector3) {
      for (const k of cells) {
        const near = k.c.distanceTo(cam) < FINE_NEAR;
        if (near && !k.fine) { k.fine = cellMesh(k.ci, k.cj, 1); k.group.add(k.fine); } // niente ombre portate: la griglia scavata le farebbe a dente di sega sulla strada
        if (k.fine) k.fine.visible = near;
        k.coarse.visible = !near;
      }
    },
    /** Collisioni: campi di altezza statici da 64 celle (640 m) dove c'è rilievo; mare a -30 m. */
    colliders(world: any) {
      const C = 64;
      for (let j0 = 0; j0 + C < nz; j0 += C) for (let i0 = 0; i0 + C < nx; i0 += C) {
        if (!hasRelief(i0, j0, C)) continue;
        const heights = new Float32Array((C + 1) * (C + 1));
        for (let b = 0; b <= C; b++) for (let a = 0; a <= C; a++) { const k = (j0 + b) * nx + i0 + a; heights[b * (C + 1) + a] = sea[k] ? SEA_FLOOR : g[k]; }
        world.createHeightfieldChunk({ x: x0 + i0 * step, z: z0 + j0 * step, size: C * step, cells: C, heights });
      }
    },
    /** Strade in salita, da chiamare prima di build() e colliders(). Cambia la pianta delle strade in salita (le
     *  leviga: aggiorna r.pts) e adatta il terreno: sotto le sezioni complete (fuori dall'abitato) lo abbassa 30 cm
     *  sotto la loro superficie; sotto le strade dell'abitato fa un ripiano 15 cm sotto la carreggiata, raccordato in
     *  15 m. Ritorna il tipo di ogni strada, i profili (abitato), la geometria delle sezioni e level(x, z). */
    roads(roads: { name: string; w: number; pts: Pt[] }[], builtUp: (p: Pt) => boolean = () => false) {
      const hr = buildHillRoads(roads, Hn, builtUp, colorAt);
      roads.forEach((r, ri) => { if (hr.kind[ri] !== 'flat') r.pts = hr.sparse[ri]; });
      const profiles = roads.map((_, ri) => (hr.kind[ri] === 'bench' ? hr.pts[ri].map((p, i): [number, number, number] => [p[0], p[1], hr.ys[ri][i]]) : null));
      const near = new Uint8Array(nx * nz); // nodi vicini a strade in salita: level() guarda lì, altrove una lettura
      // Sotto le sezioni. La sezione in scavo è concava (carreggiata piana, poi scarpata che sale) e la griglia tra due nodi
      // è una retta: abbassare i nodi sotto la sezione nel loro punto non basta. Un nodo scende solo se le 4 celle attorno
      // stanno tutte sotto la sezione, e allora sotto il minimo della sezione in quelle celle: nessun punto di quelle celle
      // può superarla. I nodi al bordo esterno restano naturali, dove il raccordo coincide col terreno.
      const T = hr.band.tris, cap = new Float32Array(nx * nz).fill(Infinity), seen = new Uint8Array(nx * nz);
      const inBand = (i: number, j: number) => hr.bandY(x0 + i * step, z0 + j * step) !== null;
      for (let t = 0; t < T.length; t += 9) {
        const i0 = Math.max(1, Math.floor((Math.min(T[t], T[t + 3], T[t + 6]) - x0) / step)), i1 = Math.min(nx - 2, Math.ceil((Math.max(T[t], T[t + 3], T[t + 6]) - x0) / step));
        const j0 = Math.max(1, Math.floor((Math.min(T[t + 2], T[t + 5], T[t + 8]) - z0) / step)), j1 = Math.min(nz - 2, Math.ceil((Math.max(T[t + 2], T[t + 5], T[t + 8]) - z0) / step));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * nx + i;
          near[k] = 1;
          if (seen[k] || sea[k]) continue;
          seen[k] = 1;
          let inside = true;
          for (let b = -1; b <= 1 && inside; b++) for (let a = -1; a <= 1 && inside; a++) inside = inBand(i + a, j + b);
          // al bordo (o dove la sezione è stretta, nelle curve) il nodo scende solo se è dentro la sezione
          if (!inside && hr.bandY(x0 + i * step, z0 + j * step) === null) continue;
          let m = Infinity;
          for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const y = hr.bandY(x0 + (i + a / 2) * step, z0 + (j + b / 2) * step); if (y !== null) m = Math.min(m, y); }
          cap[k] = m - 0.4;
          g[k] = Math.max(0, Math.min(g[k], cap[k]));
        }
      }
      // Strade dell'abitato: ripiano. I nodi entro carreggiata + marciapiede + una diagonale di cella sono 15 cm sotto la
      // strada (così ogni cella toccata dalla strada ha i 4 angoli lì); se due strade si contendono un nodo, la più bassa.
      const bestT = new Float32Array(nx * nz).fill(Infinity), bestY = new Float32Array(nx * nz), forced = new Uint8Array(nx * nz);
      profiles.forEach((pr, ri) => {
        if (!pr) return;
        const c = roads[ri].w / 2 + SIDE + step * Math.SQRT2;
        for (const [x, z, y] of pr) {
          for (let b = Math.max(0, Math.ceil((z - c - z0) / step)); b <= Math.min(nz - 1, Math.floor((z + c - z0) / step)); b++)
            for (let a = Math.max(0, Math.ceil((x - c - x0) / step)); a <= Math.min(nx - 1, Math.floor((x + c - x0) / step)); a++) {
              if (Math.hypot(x0 + a * step - x, z0 + b * step - z) > c) continue;
              const k = b * nx + a;
              if (!forced[k] || y - 0.15 < bestY[k]) { forced[k] = 1; bestT[k] = -1; bestY[k] = y - 0.15; }
            }
        }
      });
      profiles.forEach((pr, ri) => {
        if (!pr) return;
        const r1 = roads[ri].w / 2 + SIDE + step * Math.SQRT2, r2 = r1 + 15;
        for (const [x, z, y] of pr) {
          const i0 = Math.max(0, Math.floor((x - r2 - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((x + r2 - x0) / step));
          const j0 = Math.max(0, Math.floor((z - r2 - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((z + r2 - z0) / step));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * nx + i, t = (Math.hypot(x0 + i * step - x, z0 + j * step - z) - r1) / 15;
            if (!forced[k] && t < 1 && t < bestT[k]) { bestT[k] = Math.max(0, t); bestY[k] = y - 0.15; }
          }
        }
      });
      for (let k = 0; k < g.length; k++) if (bestT[k] < 1 && !sea[k]) {
        const w = 1 - THREE.MathUtils.smoothstep(bestT[k], 0, 1);
        g[k] = Math.max(0, Math.min(cap[k], g[k] + (bestY[k] - g[k]) * w)); // mai sopra una sezione completa
      }
      // Quota stradale: il campione di profilo più vicino, se entro carreggiata + marciapiede + 1 m; se no il terreno
      // (così chi esce di strada verso valle non viene riportato su dalla rete del kit).
      const GRID = 12, grid = new Map<number, [number, number, number, number][]>(), key = (gx: number, gz: number) => (gx + 4096) * 8192 + gz + 4096;
      profiles.forEach((pr, ri) => {
        if (pr) for (const [x, z, y] of pr) { const k = key(Math.floor(x / GRID), Math.floor(z / GRID)); (grid.get(k) ?? grid.set(k, []).get(k)!).push([x, z, y, (roads[ri].w / 2 + SIDE + 1) ** 2]); }
      });
      // Bandierine sulla griglia del rilievo: c'è una strada in salita entro una cella? In città no: una sola lettura.
      for (const k of grid.keys()) {
        const gx = Math.floor(k / 8192) - 4096, gz = (k % 8192) - 4096, i = Math.floor((gx * GRID - x0) / step), j = Math.floor((gz * GRID - z0) / step);
        for (let b = j - 1; b <= j + 2; b++) for (let a = i - 1; a <= i + 2; a++) if (a >= 0 && b >= 0 && a < nx && b < nz) near[b * nx + a] = 1;
      }
      const level = (x: number, z: number) => {
        const ci = Math.floor((x - x0) / step), cj = Math.floor((z - z0) / step);
        if (ci < 0 || cj < 0 || ci >= nx || cj >= nz || !near[cj * nx + ci]) return H(x, z);
        const b = hr.bandY(x, z);
        if (b !== null) return b; // sulla sezione (carreggiata, banchina, scarpata, raccordo): la sua superficie
        let best = -1, bd = Infinity;
        const gx = Math.floor(x / GRID), gz = Math.floor(z / GRID);
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const s of grid.get(key(gx + dx, gz + dz)) ?? []) {
          const d = (s[0] - x) ** 2 + (s[1] - z) ** 2;
          if (d < s[3] && d < bd) { bd = d; best = s[2]; }
        }
        return best >= 0 ? best : H(x, z);
      };
      return { kind: hr.kind, profiles, band: hr.band, level };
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
