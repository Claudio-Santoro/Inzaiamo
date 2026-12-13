// Il rilievo da TINITALY/1.1 (INGV, CC BY 4.0) con in città il DTM LiDAR MASE 2 m (CC BY 4.0; scripts/build-dem.mjs).
// Quota di gioco = rilievo − LIFT (4 m), mai sotto 0: centro storico, porto, Fardella e banchine (sotto i 4 m) restano
// piatti a 0 col mare; Casa Santa, Stadio e Cittadella prendono il dislivello vero (ticket 68; prima LIFT 25 m
// schiacciava l'82% della città). Erice sta così a ~746 m invece di 750.
// - H(x, z): quota del terreno, con la stessa triangolazione dei campi di altezza di Jolt (diagonale dal nodo (i, j) a
//   (i+1, j+1)) e della mesh visiva: grafica e fisica coincidono.
// - fit(): il terreno si adatta alle strade (roadnet.ts): mai sopra una strada, mai un vuoto sotto.
// - Mesh a celle di 320 m: fitta (10 m) vicino alla camera, rada (40 m) lontano, con bandelle sui bordi contro le fessure.
// - Collisioni: campi di altezza Jolt statici dove c'è rilievo; sul mare -30 m, così chi esce dalla banchina cade in acqua.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeContiguousCells } from './graphics';
import { vertexColor, mix, smoothstep, positionLocal, cameraPosition, distance, color, texture, vec2, float } from 'three/tsl';
import { groundSurface } from './ground';
import { hazeColor } from './sky';

type Meta = { x0: number; z0: number; step: number; nx: number; nz: number; unit: number; sea: number; attribution: string };
type PixelGrid = { w: number; h: number; px: Uint8ClampedArray };
type Maps = { s2: THREE.Texture; wc: THREE.Texture; s2Data?: PixelGrid; wcData?: PixelGrid };
const S2_GAIN = 0.56; // porta la riflettanza Sentinel-2 nell'albedo PBR reale sotto il sole intenso di sky.ts

// Foschia del monte sulla distanza vera (anche nel fondale scalato: positionLocal è la posizione non scalata), al posto
// della nebbia della città, che a 1,8 km lo cancellerebbe: Erice da Trapani si vede bene.
// Con `maps` (ticket 16): il terreno usa tinta reale Sentinel-2 e biomi ESA WorldCover direttamente in TSL.
export function hazeMaterial(maps?: Maps, bounds?: { x0: number; z0: number; sx: number; sz: number }) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, flatShading: true, fog: false });
  let base: any = vertexColor(), wcNode: any;
  if (maps && bounds) {
    const u = positionLocal.x.sub(bounds.x0).div(bounds.sx);
    const v = positionLocal.z.sub(bounds.z0).div(bounds.sz); // flipY=false su ImageBitmap: v=0 = nord (riga 0)
    const uv = vec2(u, v);
    base = texture(maps.s2, uv).rgb.mul(S2_GAIN);
    wcNode = texture(maps.wc, uv).rgb;
  }
  const s = groundSurface(base, false, wcNode);
  m.colorNode = mix(s.colorNode, hazeColor, smoothstep(400, 9000, distance(positionLocal, cameraPosition)).mul(0.6));
  m.roughnessNode = s.roughnessNode;
  if (!wcNode) m.emissiveNode = s.emissiveNode;
  return m;
}

const LIFT = 4, CELL = 64, FINE_NEAR = 900, FINE_POOL = 20, SKIRT = 15, SEA_FLOOR = -30;

export type Terrain = ReturnType<typeof makeTerrain>;

async function loadTex(url: string, srgb: boolean): Promise<{ tex: THREE.Texture; img: ImageBitmap } | null> {
  if (typeof createImageBitmap === 'undefined') return null; // Node (verifica-rete.mjs): nessuna grafica
  const r = await fetch(url);
  if (!r.ok) return null;
  const img = await createImageBitmap(await r.blob());
  const tex = new THREE.Texture(img);
  tex.flipY = false; // ImageBitmap ignora flipY su WebGL2/WebGPU: teniamo riga 0 = v=0 ovunque
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return { tex, img };
}

function samplePixels(img: ImageBitmap, w = 160, h = 110) {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.drawImage(img, 0, 0, w, h);
  return { w, h, px: ctx.getImageData(0, 0, w, h).data };
}

export async function loadTerrain() {
  const [meta, buf, s2, wc] = await Promise.all([
    fetch('/data/dem.json').then((r) => r.json() as Promise<Meta>),
    fetch('/data/dem.bin').then((r) => r.arrayBuffer()),
    loadTex('/data/terreno-s2.jpg', true),
    loadTex('/data/terreno-wc.png', false),
  ]);
  const maps: Maps | undefined = s2 && wc ? { s2: s2.tex, wc: wc.tex, s2Data: samplePixels(s2.img), wcData: samplePixels(wc.img, wc.img.width, wc.img.height) } : undefined;
  return makeTerrain(meta, new Int16Array(buf), maps);
}

/** Terreno piatto (pagine di prova senza rilievo). */
export const flatTerrain = () => makeTerrain({ x0: 0, z0: 0, step: 1, nx: 2, nz: 2, unit: 0.1, sea: -32768, attribution: '' }, new Int16Array(4));

export function makeTerrain(m: Meta, raw: Int16Array, maps?: Maps) {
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

  // Mesh: per cella di CELL passi (640 m), una versione rada in un BatchedMesh unico e un pool fisso di celle fitte
  // (10 m) vicino alla camera in un secondo BatchedMesh: frustum culling per cella (perObjectFrustumCulled), 2 draw call
  // su WebGL2 multi-draw e ~16-22 su WebGPU (prima erano fino a 88).
  type Cell = { ci: number; cj: number; c: THREE.Vector3; coarseId: number; fineSlot: number; near: boolean };
  type FineSlot = { owner: Cell | null; gid: number; iid: number };
  const cells: Cell[] = [];
  const slots: FineSlot[] = [];
  let terrainGroup: THREE.Group | null = null;
  let coarseBatch: THREE.BatchedMesh | null = null;
  let fineBatch: THREE.BatchedMesh | null = null;
  const C_LOW = new THREE.Color('#b0a46e'), C_MACCHIA = new THREE.Color('#6f7a45'), C_ROCK = new THREE.Color('#a79e8a');
  const bounds = { x0, z0, sx: (nx - 1) * step, sz: (nz - 1) * step };
  const material = hazeMaterial(maps, bounds);
  // Colore di un nodo dal rilievo naturale (fallback senza mappe, e base per le scarpate se manca s2Data).
  const at0 = (i: number, j: number) => g0[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const nodeColor = (i: number, j: number, c: THREE.Color) => {
    const h = at0(i, j), s = Math.hypot(at0(i + 1, j) - at0(i - 1, j), at0(i, j + 1) - at0(i, j - 1)) / (2 * step);
    const r = ((((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000) / 1000;
    return c.copy(C_LOW).lerp(C_MACCHIA, Math.min(1, h / 120) * (0.6 + r * 0.4)).lerp(C_ROCK, THREE.MathUtils.smoothstep(s, 0.45, 0.9));
  };
  const q0 = new THREE.Color(), q1 = new THREE.Color(), q2 = new THREE.Color(), q3 = new THREE.Color();
  const s2Sample = (x: number, z: number, c: THREE.Color) => {
    const d = maps!.s2Data!, u = Math.max(0, Math.min(1, (x - x0) / bounds.sx)) * (d.w - 1), v = Math.max(0, Math.min(1, (z - z0) / bounds.sz)) * (d.h - 1);
    const i = Math.min(d.w - 2, Math.floor(u)), j = Math.min(d.h - 2, Math.floor(v)), tx = u - i, tz = v - j;
    const pick = (a: number, b: number, o: THREE.Color) => { const p = (b * d.w + a) * 4; return o.setRGB(d.px[p] / 255, d.px[p + 1] / 255, d.px[p + 2] / 255, THREE.SRGBColorSpace); };
    pick(i, j, q0); pick(i + 1, j, q1); pick(i, j + 1, q2); pick(i + 1, j + 1, q3);
    return c.copy(q0.lerp(q1, tx)).lerp(q2.lerp(q3, tx), tz).multiplyScalar(S2_GAIN);
  };
  const biomeAt = (x: number, z: number): [number, number, number] => {
    const d = maps?.wcData;
    if (!d) return [0, 0, 0];
    const i = Math.min(d.w - 1, Math.max(0, Math.round(((x - x0) / bounds.sx) * (d.w - 1))));
    const j = Math.min(d.h - 1, Math.max(0, Math.round(((z - z0) / bounds.sz) * (d.h - 1))));
    const p = (j * d.w + i) * 4;
    return [d.px[p] / 255, d.px[p + 1] / 255, d.px[p + 2] / 255];
  };
  const colorAt = (x: number, z: number, c: THREE.Color) => {
    if (maps?.s2Data) return s2Sample(x, z, c);
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / step)), fz = Math.min(nz - 1.001, Math.max(0, (z - z0) / step)), i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    nodeColor(i, j, q0); nodeColor(i + 1, j, q1); nodeColor(i, j + 1, q2); nodeColor(i + 1, j + 1, q3);
    return c.copy(q0.lerp(q1, tx)).lerp(q2.lerp(q3, tx), tz);
  };
  /** Biomi WorldCover a (x, z): [bosco/macchia, roccia/nudo/urbano, coltivi/erba] in 0..1 (ticket 19). */
  const wcAt = (x: number, z: number): [number, number, number] => {
    const d = maps?.wcData;
    if (!d) return [0, 0, 0];
    const u = Math.max(0, Math.min(1, (x - x0) / bounds.sx)) * (d.w - 1);
    const v = Math.max(0, Math.min(1, (z - z0) / bounds.sz)) * (d.h - 1);
    const p = (Math.round(v) * d.w + Math.round(u)) * 4;
    return [d.px[p] / 255, d.px[p + 1] / 255, d.px[p + 2] / 255];
  };
  // low: la mesh rada vicina (oltre FINE_NEAR) sta 1,5 m sotto quella vera, così nelle conche non copre le strade.
  const cellGeo = (ci: number, cj: number, k: number, low = false) => {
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
    return geo;
  };
  const hasRelief = (i0: number, j0: number, n: number) => {
    for (let j = j0; j <= Math.min(nz - 1, j0 + n); j++) for (let i = i0; i <= Math.min(nx - 1, i0 + n); i++) if (g[j * nx + i] > 0) return true;
    return false;
  };

  return {
    attribution: m.attribution,
    H,
    /** Mesh del terreno, celle con rilievo in BatchedMesh (rade subito, fitte in un pool fisso quando ci si avvicina). */
    build(scene: THREE.Scene) {
      const group = new THREE.Group();
      group.name = 'terreno';
      terrainGroup = group;
      cells.length = 0; slots.length = 0; coarseBatch = null; fineBatch = null;
      const list: [number, number][] = [];
      for (let cj = 0; cj * CELL < nz - 1; cj++) for (let ci = 0; ci * CELL < nx - 1; ci++)
        if (ci * CELL + CELL <= nx - 1 && cj * CELL + CELL <= nz - 1 && hasRelief(ci * CELL, cj * CELL, CELL)) list.push([ci, cj]);
      if (list.length) {
        const first = cellGeo(list[0][0], list[0][1], 4, true);
        const vPer = first.getAttribute('position').count, iPer = first.getIndex()!.count;
        coarseBatch = new THREE.BatchedMesh(list.length, list.length * vPer, list.length * iPer, material);
        coarseBatch.name = 'terreno-rado';
        coarseBatch.receiveShadow = true;
        coarseBatch.frustumCulled = false; // culling per cella (perObjectFrustumCulled = true)
        coarseBatch.sortObjects = false;
        mergeContiguousCells(coarseBatch); // celle già in ordine di righe (cj, poi ci)
        list.forEach(([ci, cj], idx) => {
          const geo = idx === 0 ? first : cellGeo(ci, cj, 4, true);
          const gid = coarseBatch!.addGeometry(geo), iid = coarseBatch!.addInstance(gid);
          cells.push({ ci, cj, c: geo.boundingSphere!.center.clone(), coarseId: iid, fineSlot: -1, near: false });
          geo.dispose();
        });
        group.add(coarseBatch);
      }
      scene.add(group);
    },
    /** Tutto il rilievo a 80 m in una mesh, per il fondale (backdrop.ts la scala attorno alla camera). */
    backdrop() {
      const parts: THREE.BufferGeometry[] = [];
      for (let cj = 0; cj * CELL + CELL <= nz - 1; cj++) for (let ci = 0; ci * CELL + CELL <= nx - 1; ci++)
        if (hasRelief(ci * CELL, cj * CELL, CELL)) parts.push(cellGeo(ci, cj, 8));
      return parts.length ? new THREE.Mesh(mergeGeometries(parts)!, hazeMaterial(maps, bounds)) : null;
    },
    /** Ogni frame: celle fitte vicino alla camera (pool BatchedMesh riusabile), rade lontano. */
    update(cam: THREE.Vector3) {
      if (!coarseBatch) return;
      for (const k of cells) {
        k.near = k.c.distanceTo(cam) < FINE_NEAR;
        coarseBatch.setVisibleAt(k.coarseId, !k.near);
        if (!k.near && k.fineSlot >= 0 && fineBatch) fineBatch.setVisibleAt(slots[k.fineSlot].iid, false);
      }
      for (const k of cells) {
        if (!k.near) continue;
        if (k.fineSlot >= 0) { fineBatch!.setVisibleAt(slots[k.fineSlot].iid, true); continue; }
        const geo = cellGeo(k.ci, k.cj, 1); // niente ombre portate: la griglia scavata le farebbe a dente di sega sulla strada
        if (!fineBatch) {
          const vPer = geo.getAttribute('position').count, iPer = geo.getIndex()!.count;
          fineBatch = new THREE.BatchedMesh(FINE_POOL, FINE_POOL * vPer, FINE_POOL * iPer, material);
          fineBatch.name = 'terreno-fitto';
          fineBatch.receiveShadow = true;
          fineBatch.frustumCulled = false;
          fineBatch.sortObjects = false;
          terrainGroup?.add(fineBatch);
        }
        let s = slots.length < FINE_POOL ? -1 : slots.reduce((best, sl, i) => {
          if (sl.owner?.near) return best;
          if (best < 0) return i;
          return (sl.owner ? sl.owner.c.distanceTo(cam) : Infinity) > (slots[best].owner ? slots[best].owner.c.distanceTo(cam) : Infinity) ? i : best;
        }, -1);
        if (s < 0) {
          const gid = fineBatch.addGeometry(geo), iid = fineBatch.addInstance(gid);
          s = slots.length;
          slots.push({ owner: k, gid, iid });
        } else {
          if (slots[s].owner) slots[s].owner!.fineSlot = -1;
          fineBatch.setGeometryAt(slots[s].gid, geo);
          fineBatch.setVisibleAt(slots[s].iid, true);
          slots[s].owner = k;
        }
        k.fineSlot = s;
        geo.dispose();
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
    /** Rilievo naturale (prima che le strade adattino il terreno), suo colore e biomi WorldCover. */
    Hn,
    colorAt,
    biomeAt,
    /** Biomi ESA WorldCover e riquadro del terreno per la vegetazione sui versanti (ticket 19). */
    wcAt,
    bounds,
    /** Una regola sola, da chiamare prima di build() e colliders(): il terreno resta 40 cm sotto le superfici dure
     *  delle strade (carreggiate, incroci, marciapiedi, banchine) e 10 cm sotto scarpate e raccordi. Vincoli su campioni
     *  ogni 1,25 m; dove il terreno li supera, i tre nodi del suo triangolo (diagonale di Jolt) scendono quanto basta,
     *  in proporzione al peso, finché nessun vincolo è violato. Lontano dalle strade il terreno resta naturale e al
     *  bordo del raccordo coincide con lui. */
    /** Quanto è sceso ogni nodo rispetto al naturale, in cm per eccesso: [nodo, cm] (salita.ts). */
    drops() {
      const out: [number, number][] = [];
      for (let i = 0; i < g.length; i++) if (g0[i] - g[i] > 1e-6) out.push([i, Math.ceil((g0[i] - g[i]) * 100 - 1e-6)]);
      return out;
    },
    /** Il terreno adattato da drops(): naturale meno lo scarto (precalcolato o appena calcolato, è lo stesso). */
    lower(drops: [number, number][]) {
      g.set(g0);
      for (const [i, d] of drops) g[i] = Math.max(0, g0[i] - d / 100);
    },
    fit(hard: ArrayLike<number>, soft: ArrayLike<number>) {
      // campioni (u, v) sulla griglia di 1,25 m → quota massima del terreno, a tessere di 64 × 64 (solo dove ci sono strade)
      const S = 8, ds = step / S, TS = 64, tiles = new Map<number, Float32Array>(), U = (nx - 1) * S, V = (nz - 1) * S;
      const raster = (T: ArrayLike<number>, margin: number) => {
        for (let t = 0; t < T.length; t += 9) {
          const ax = T[t], ay = T[t + 1], az = T[t + 2], bx = T[t + 3], by = T[t + 4], bz = T[t + 5], cx = T[t + 6], cy = T[t + 7], cz = T[t + 8];
          const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(d) < 1e-9) continue;
          // il terreno è sotto il più alto dei suoi nodi: se anche quello sta sotto il triangolo, niente vincoli
          const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx, cx) - x0) / step));
          const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz, cz) - z0) / step));
          let top = -Infinity;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) top = Math.max(top, g[j * nx + i]);
          if (top <= Math.min(ay, by, cy) - margin) continue;
          const v0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / ds)), v1 = Math.min(V - 1, Math.floor((Math.max(az, bz, cz) - z0) / ds));
          const u0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / ds)), u1 = Math.min(U - 1, Math.floor((Math.max(ax, bx, cx) - x0) / ds));
          for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
            const x = x0 + u * ds, z = z0 + v * ds;
            const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
            if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
            const tk = Math.floor(v / TS) * 65536 + Math.floor(u / TS);
            let tile = tiles.get(tk);
            if (!tile) { tile = new Float32Array(TS * TS).fill(Infinity); tiles.set(tk, tile); }
            const y = l1 * ay + l2 * by + l3 * cy - margin, o = (v % TS) * TS + (u % TS);
            if (y < tile[o]) tile[o] = y;
          }
        }
      };
      raster(hard, 0.4);
      raster(soft, 0.1); // 10 cm anche sotto le scarpate: tra un campione e l'altro il terreno piega diverso
      // abbassare un nodo non crea violazioni nuove: si ripassano solo i vincoli ancora violati (e che si possono
      // ancora soddisfare: un nodo fermo a 0 o sul mare non scende)
      let cu: number[] = [], cv: number[] = [], cc: number[] = [], nu: number[] = [], nv: number[] = [], nc: number[] = [];
      const relax = (u: number, v: number, c: number) => {
        const i = Math.floor(u / S), j = Math.floor(v / S), tx = (u % S) / S, tz = (v % S) / S, n = j * nx + i;
        // triangolo della griglia: (i, j)-(i+1, j)-(i+1, j+1) se tx > tz, altrimenti (i, j)-(i, j+1)-(i+1, j+1)
        const up = tx > tz, k2 = up ? n + 1 : n + nx, k3 = n + nx + 1, w1 = up ? 1 - tx : 1 - tz, w2 = up ? tx - tz : tz - tx, w3 = up ? tz : tx;
        const e = w1 * g[n] + w2 * g[k2] + w3 * g[k3] - c;
        if (e <= 0.005) return;
        const f = e / (w1 * w1 + w2 * w2 + w3 * w3), s0 = g[n] + g[k2] + g[k3];
        if (!sea[n]) g[n] = Math.max(0, g[n] - f * w1);
        if (!sea[k2]) g[k2] = Math.max(0, g[k2] - f * w2);
        if (!sea[k3]) g[k3] = Math.max(0, g[k3] - f * w3);
        if (g[n] + g[k2] + g[k3] < s0) { nu.push(u); nv.push(v); nc.push(c); }
      };
      for (const [tk, tile] of tiles) {
        const tu = (tk % 65536) * TS, tv = Math.floor(tk / 65536) * TS;
        for (let o = 0; o < TS * TS; o++) if (tile[o] !== Infinity) relax(tu + (o % TS), tv + Math.floor(o / TS), tile[o]);
      }
      for (let pass = 1; pass < 40 && nu.length; pass++) {
        [cu, cv, cc, nu, nv, nc] = [nu, nv, nc, [], [], []];
        for (let q = 0; q < cu.length; q++) relax(cu[q], cv[q], cc[q]);
      }
    },
  };
}

