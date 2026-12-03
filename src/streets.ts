// Dettagli stradali da OSM: superficie degli incroci, marciapiedi con cordolo, mezzeria tratteggiata, strisce pedonali,
// e dove mettere l'arredo (lampioni sui marciapiedi, auto parcheggiate lungo le strade di quartiere).
// Ogni strada viene spezzata agli incroci e accorciata di un raggio libero: lì finiscono marciapiedi e mezzeria,
// e l'incrocio diventa un poligono a sé (guscio convesso delle bocche), con il cordolo sugli angoli.
import * as THREE from 'three/webgpu';

type Pt = [number, number];
type Road = { name: string; w: number; pts: Pt[] };

const SIDE = 2; // larghezza del marciapiede (m)
const KERB = 0.15; // altezza del cordolo
const ROAD_Y = 0.03, PAINT_Y = 0.05;
const DASH = 3, GAP = 6; // mezzeria urbana
const rgb = (hex: string) => new THREE.Color(hex).toArray() as RGB;
export const ROAD_COLOR = '#4a4846'; // grigio caldo: sotto il cielo un grigio freddo vira al blu
const C_ROAD = rgb(ROAD_COLOR), C_WALK = rgb('#b9b2a4'), C_KERB = rgb('#dcd8cf'), C_PAINT = rgb('#ecebe6');

/** builtUp(p): c'è un abitato attorno? Fuori (campagna) niente marciapiedi, lampioni né sosta; bare(id): strada
 *  sempre senza (le provinciali che salgono a Erice). */
export function streetDetails(roads: Road[], builtUp: (p: Pt) => boolean = () => true, bare: (id: number) => boolean = () => false, ownPaint: (id: number) => boolean = () => false) {
  // Incroci: nodi toccati da due o più strade. Raggio libero = carreggiata più larga + marciapiede.
  const use = new Map<string, { n: number; hw: number }>();
  for (const r of roads) for (const p of r.pts) {
    const u = use.get(p.join()) ?? { n: 0, hw: 0 };
    u.n++; u.hw = Math.max(u.hw, r.w / 2);
    use.set(p.join(), u);
  }
  const node = (p: Pt) => use.get(p.join())!;
  const radius = (p: Pt) => (node(p).n > 1 ? node(p).hw + SIDE + 0.5 : 0);

  // Tratti tra un incrocio e l'altro.
  const edges: { id: number; w: number; pts: Pt[] }[] = [];
  roads.forEach((r, id) => {
    let a = 0;
    for (let i = 1; i < r.pts.length; i++) if (i === r.pts.length - 1 || node(r.pts[i]).n > 1) {
      edges.push({ id, w: r.w, pts: r.pts.slice(a, i + 1) }); a = i;
    }
  });

  const onRoad = ribbonTest(roads);
  const B = builder();
  // Arredo: [x, z, rotazione attorno a y]. Lampione: braccio (+x locale) verso la strada. Auto: muso (+z locale) lungo la strada.
  const lamps: [number, number, number][] = [], parked: [number, number, number][] = [];
  const ends = new Map<string, { p: Pt; d: Pt; src: number }[]>(); // per incrocio: gli angoli delle bocche, con la direzione verso il centro
  let src = 0;

  for (const e of edges) {
    const hw = e.w / 2, L = length(e.pts);
    for (const fromStart of [true, false]) {
      const pts = fromStart ? e.pts : [...e.pts].reverse(), j = pts[0];
      if (node(j).n < 2) continue;
      const r = radius(j), d = Math.min(r, L);
      const [p, q] = cut(pts, Math.max(0, d - 0.5), Math.min(L, d + 0.5));
      const n = unitNormal(p, q ?? p), c = cut(pts, d, d)[0], dir: Pt = [-n[1], n[0]]; // dir: dalla bocca verso il nodo
      const list = ends.get(j.join()) ?? [];
      list.push({ p: off(c, n, hw), d: dir, src }, { p: off(c, n, -hw), d: dir, src });
      ends.set(j.join(), list); src++;
      // Strisce pedonali sugli incroci veri (tre o più strade), sulle strade larghe e non troppo corte,
      // e non dove finirebbero sopra un'altra strada (incroci ammucchiati).
      if (node(j).n >= 3 && e.w >= 7 && L > r + 8 && !ownPaint(e.id)) {
        const z = cut(pts, r - 3, r - 0.5), zm = cut(pts, r - 1.75, r - 1.75)[0];
        if (![-hw + 1, 0, hw - 1].some((o) => onRoad(off(zm, n, o), e.id)))
          for (let o = -hw + 0.6; o + 0.5 <= hw - 0.4; o += 1) strip(B, z, o, o + 0.5, PAINT_Y, C_PAINT);
      }
    }

    const r0 = radius(e.pts[0]), r1 = radius(e.pts[e.pts.length - 1]);
    if (L < r0 + r1 + 1) continue; // tratto tutto dentro gli incroci (es. l'attraversamento di uno spartitraffico)
    const trimmed = cut(e.pts, r0, L - r1), tl = L - r0 - r1;
    if (e.w >= 6 && !ownPaint(e.id)) for (let s = 1; s + DASH <= tl - 1; s += DASH + GAP) strip(B, cut(trimmed, s, s + DASH), -0.07, 0.07, PAINT_Y, C_PAINT);
    const t = resample(trimmed, 10);
    if (e.w < 7) continue;

    // Marciapiedi: a pezzi di 10 m, saltando quelli che cadrebbero su un'altra strada.
    const ns = normals(t);
    for (const s of [1, -1]) {
      let run: Pt[] = [];
      const flush = () => { if (run.length > 1) sidewalk(B, straighten(run), s * hw, s * (hw + SIDE)); run = []; };
      for (let i = 0; i + 1 < t.length; i++) {
        const m: Pt = [(t[i][0] + t[i + 1][0]) / 2, (t[i][1] + t[i + 1][1]) / 2];
        const nm: Pt = [(ns[i][0] + ns[i + 1][0]) / 2, (ns[i][1] + ns[i + 1][1]) / 2];
        if (bare(e.id) || onRoad(off(m, nm, s * (hw + SIDE / 2)), e.id) || !builtUp(m)) { flush(); continue; }
        if ((i + (s > 0 ? 0 : 2)) % 4 === 0) { // un lampione ogni 40 m per lato, sfalsati
          const [x, z] = off(m, nm, s * (hw + SIDE - 0.45));
          lamps.push([x, z, Math.atan2(s * nm[1], -s * nm[0])]);
        }
        // Auto in sosta sui viali (da 9 m: restano due corsie libere), circa una piazzola su due (pseudo-casuale fisso).
        if (e.w >= 9 && ((e.id * 7919 + i * 104729 + (s > 0 ? 1 : 0) * 15485863) >>> 0) % 100 < 45) {
          const [x, z] = off(m, nm, s * (hw - 1.15)), dx = t[i + 1][0] - t[i][0], dz = t[i + 1][1] - t[i][1];
          parked.push([x, z, Math.atan2(dx, dz) + (s > 0 ? 0 : Math.PI)]);
        }
        if (!run.length) run.push(t[i]);
        run.push(t[i + 1]);
      }
      flush();
    }
  }

  // Incroci: poligono convesso delle bocche; dove due bocche diverse si toccano c'è un angolo di marciapiede.
  for (const [k, list] of ends) {
    if (list.length < 4) continue;
    const h = convexHull(list);
    for (let i = 1; i < h.length - 1; i++) // asfalto dell'incrocio, a ventaglio
      for (const c of [h[0], h[i + 1], h[i]]) vert(B, [...c.p, ROAD_Y], C_ROAD);
    const [cx, cz] = k.split(',').map(Number);
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length];
      if (a.src === b.src) continue; // bocca della strada: niente cordolo
      const dx = b.p[0] - a.p[0], dz = b.p[1] - a.p[1], l = Math.hypot(dx, dz);
      if (l < 0.5) continue;
      let n: Pt = [-dz / l, dx / l];
      if ((a.p[0] - cx) * n[0] + (a.p[1] - cz) * n[1] < 0) n = [-n[0], -n[1]]; // verso l'esterno dell'incrocio
      const mid: Pt = [(a.p[0] + b.p[0]) / 2 + n[0], (a.p[1] + b.p[1]) / 2 + n[1]];
      if (onRoad(mid, -1)) continue;
      // Angolo arrotondato: curva tra le due bocche con il vertice dove si incontrerebbero i due cordoli.
      // L'asfalto tra la corda e la curva si aggiunge a ventaglio.
      const curve = cornerCurve(a, b, l);
      for (let i = 1; i + 1 < curve.length; i++) for (const c of [a.p, curve[i], curve[i + 1]]) vert(B, [...c, ROAD_Y], C_ROAD);
      const cn = normals(curve).map((m): Pt => (m[0] * n[0] + m[1] * n[1] < 0 ? [-m[0], -m[1]] : m));
      for (let i = 0; i + 1 < curve.length; i++) {
        const p0 = curve[i], p1 = curve[i + 1], q0 = off(p0, cn[i], SIDE), q1 = off(p1, cn[i + 1], SIDE);
        quad(B, [...p0, KERB], [...p1, KERB], [...q1, KERB], [...q0, KERB], C_WALK);
        quad(B, [...p0, ROAD_Y], [...p1, ROAD_Y], [...p1, KERB], [...p0, KERB], C_KERB);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  geo.computeVertexNormals();
  // Fisica: il piano dei marciapiedi. Le pareti dei cordoli (15 cm) non servono: le ruote del kit toccano a raggio
  // verticale e salgono sul piano; la scocca sta più in alto. Con le pareti erano 3 triangoli su 4 (memoria di Jolt).
  const solid = oneFace(B.solid, false);
  return { geometry: geo, solid, asphalt: Float32Array.from(B.road), lamps, parked };
}

/** Triangoli per le collisioni di Jolt, che ignora le facce girate: quelli orizzontali girati verso l'alto (uno solo),
 *  le pareti in tutti e due i versi (l'avvolgimento qui dipende dal lato della strada), o tolte con walls = false. */
export function oneFace(t: ArrayLike<number>, walls = true) {
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i + 3] - t[i], ay = t[i + 4] - t[i + 1], az = t[i + 5] - t[i + 2], bx = t[i + 6] - t[i], by = t[i + 7] - t[i + 1], bz = t[i + 8] - t[i + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, flat = Math.abs(ny) > 0.5 * Math.hypot(nx, ny, nz);
    const fwd = [t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 4], t[i + 5], t[i + 6], t[i + 7], t[i + 8]];
    const back = [t[i], t[i + 1], t[i + 2], t[i + 6], t[i + 7], t[i + 8], t[i + 3], t[i + 4], t[i + 5]];
    if (!flat) { if (walls) out.push(...fwd, ...back); }
    else out.push(...(ny > 0 ? fwd : back));
  }
  return Float32Array.from(out);
}

// Curva quadratica da a a b con controllo nell'incrocio delle due linee dei cordoli; dritta se non si incontrano davanti.
function cornerCurve(a: { p: Pt; d: Pt }, b: { p: Pt; d: Pt }, chord: number): Pt[] {
  const den = a.d[0] * b.d[1] - a.d[1] * b.d[0];
  const s = Math.abs(den) < 1e-3 ? -1 : ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / den;
  const t = Math.abs(den) < 1e-3 ? -1 : ((b.p[0] - a.p[0]) * a.d[1] - (b.p[1] - a.p[1]) * a.d[0]) / den;
  if (!(s > 0 && t > 0 && s < 2 * chord && t < 2 * chord)) return [a.p, b.p];
  const c = off(a.p, a.d, s), k = Math.min(4, Math.max(2, Math.round(chord / 2)));
  return Array.from({ length: k + 1 }, (_, i): Pt => {
    const u = i / k, v = 1 - u;
    return [v * v * a.p[0] + 2 * u * v * c[0] + u * u * b.p[0], v * v * a.p[1] + 2 * u * v * c[1] + u * u * b.p[1]];
  });
}

function sidewalk(B: Builder, pts: Pt[], o0: number, o1: number) {
  strip(B, pts, o0, o1, KERB, C_WALK);
  wall(B, pts, o0, C_KERB);
  const ns = normals(pts);
  for (const i of [0, pts.length - 1]) { // testate, per non vedere la lastra "sospesa"
    const a = off(pts[i], ns[i], o0), b = off(pts[i], ns[i], o1);
    quad(B, [...a, ROAD_Y], [...b, ROAD_Y], [...b, KERB], [...a, KERB], C_KERB);
  }
}

type V3 = [number, number, number];
type RGB = [number, number, number];
const vert = (B: Builder, p: V3, c: RGB) => {
  B.pos.push(p[0], p[2], p[1]); B.col.push(c[0], c[1], c[2]);
  if (c === C_WALK || c === C_KERB) B.solid.push(p[0], p[2], p[1]); // marciapiedi e cordoli sono anche fisica
  else if (c === C_ROAD) B.road.push(p[0], p[2], p[1]); // asfalto degli incroci: fisica sul pendio
};

type Builder = { pos: number[]; col: number[]; solid: number[]; road: number[] };
const builder = (): Builder => ({ pos: [], col: [], solid: [], road: [] });

// V3 = [x, z, y]: i punti arrivano dal piano della mappa più un'altezza.
function quad(B: Builder, a: V3, b: V3, c: V3, d: V3, col: RGB) {
  vert(B, a, col); vert(B, b, col); vert(B, c, col); vert(B, a, col); vert(B, c, col); vert(B, d, col);
}
function strip(B: Builder, pts: Pt[], o0: number, o1: number, y: number, color: RGB) {
  const ns = normals(pts);
  for (let i = 0; i + 1 < pts.length; i++)
    quad(B, [...off(pts[i], ns[i], o0), y], [...off(pts[i + 1], ns[i + 1], o0), y], [...off(pts[i + 1], ns[i + 1], o1), y], [...off(pts[i], ns[i], o1), y], color);
}
function wall(B: Builder, pts: Pt[], o: number, color: RGB) {
  const ns = normals(pts);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = off(pts[i], ns[i], o), b = off(pts[i + 1], ns[i + 1], o);
    quad(B, [...a, ROAD_Y], [...b, ROAD_Y], [...b, KERB], [...a, KERB], color);
  }
}

const off = (p: Pt, n: Pt, o: number): Pt => [p[0] + n[0] * o, p[1] + n[1] * o];
function unitNormal(a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return [-dz / l, dx / l];
}
// Stessa normale media di city.ts, così marciapiedi e asfalto combaciano.
const normals = (pts: Pt[]) => pts.map((_, i) => unitNormal(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]));
const length = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

// Il pezzo di polilinea tra le distanze s0 e s1 dall'inizio.
function cut(pts: Pt[], s0: number, s1: number): Pt[] {
  const out: Pt[] = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l > 0) {
      const t0 = (s0 - acc) / l, t1 = (s1 - acc) / l;
      const at = (t: number): Pt => [ax + (bx - ax) * t, az + (bz - az) * t];
      // tolleranza: un taglio a s = lunghezza totale non deve cadere fuori per errore di arrotondamento
      if (t1 >= 0 && t0 <= 1 + 1e-9) { if (!out.length) out.push(at(Math.min(1, Math.max(0, t0)))); out.push(at(Math.min(1, t1))); }
    }
    acc += l;
  }
  return out;
}
function resample(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

// Toglie i punti in mezzo ai tratti dritti (li aveva aggiunti resample solo per il test di sovrapposizione).
function straighten(pts: Pt[]): Pt[] {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 0.02 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1])) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// "Questo punto è sulla carreggiata di un'altra strada?" con una griglia di celle da 25 m.
function ribbonTest(roads: Road[]) {
  const CELL = 25, grid = new Map<string, [Pt, Pt, number, number][]>();
  roads.forEach((r, id) => {
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], h = r.w / 2;
      for (let cx = Math.floor((Math.min(a[0], b[0]) - h) / CELL); cx <= Math.floor((Math.max(a[0], b[0]) + h) / CELL); cx++)
        for (let cz = Math.floor((Math.min(a[1], b[1]) - h) / CELL); cz <= Math.floor((Math.max(a[1], b[1]) + h) / CELL); cz++) {
          const k = cx + ',' + cz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k)!.push([a, b, h, id]);
        }
    }
  });
  return (p: Pt, skip: number) => (grid.get(Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL)) ?? []).some(([a, b, h, id]) => {
    if (id === skip) return false;
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2;
    return t >= 0 && t <= 1 && Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / Math.sqrt(l2) <= h;
  });
}

// Guscio convesso (monotone chain) di punti etichettati.
function convexHull<T extends { p: Pt }>(pts: T[]): T[] {
  const s = [...pts].sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1]);
  const cross = (o: T, a: T, b: T) => (a.p[0] - o.p[0]) * (b.p[1] - o.p[1]) - (a.p[1] - o.p[1]) * (b.p[0] - o.p[0]);
  const lo: T[] = [], hi: T[] = [];
  for (const q of s) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of s.reverse()) { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
