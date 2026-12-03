// Strade in salita come nei giochi di guida su terreno vero. Tre passi:
// 1. Linea d'asse levigata in pianta (Taubin: niente spigoli OSM, le curve non si stringono), con incroci ed estremi fermi
//    così il grafo stradale resta collegato.
// 2. Profilo levigato lungo la strada (±17 m circa) sul rilievo naturale; agli incroci le strade si accordano su una
//    quota comune e la correzione si spegne in 30 m.
// 3. Fuori dall'abitato la sezione diventa geometria: carreggiata, banchina, scarpata di scavo (1:1) o di riporto (1:1,5)
//    fino al terreno naturale, e una fascia di raccordo larga una diagonale di cella sul terreno naturale. Il terreno
//    sotto viene solo abbassato (terrain.ts): la strada non è mai sepolta e il suo bordo non fa gradini. Grafica e fisica
//    usano gli stessi triangoli.
import * as THREE from 'three/webgpu';

type Pt = [number, number];
type Road = { name: string; w: number; pts: Pt[] };
export type HillRoads = ReturnType<typeof buildHillRoads>;

const STEP = 2.5, SHOULDER = 1.5, FEATHER = 15, SLOPE_MAX = 30, CUT = 1, FILL = 1.5, JOIN = 30;
const C_ROAD = new THREE.Color('#4a4846'), C_SHOULDER = new THREE.Color('#8c8577'), C_CUT = new THREE.Color('#6e624f'), C_FILL = new THREE.Color('#77784c'), C_PAINT = new THREE.Color('#ecebe6');

export function buildHillRoads(roads: Road[], Hn: (x: number, z: number) => number, builtUp: (p: Pt) => boolean, colorAt: (x: number, z: number, c: THREE.Color) => THREE.Color) {
  const key = (p: Pt) => p[0] + ',' + p[1];
  const uses = new Map<string, number>();
  for (const r of roads) for (const p of r.pts) uses.set(key(p), (uses.get(key(p)) ?? 0) + 1);

  // 1-2. Pianta e profilo delle strade in salita (le altre restano com'erano: Trapani non cambia).
  const kind: ('flat' | 'bench' | 'band')[] = [], pts: Pt[][] = [], ys: number[][] = [], pinned: boolean[][] = [];
  roads.forEach((r, ri) => {
    if (!r.pts.some(([x, z]) => Hn(x, z) > 0.05) && !segmentsTouchRelief(r.pts, Hn)) { kind[ri] = 'flat'; pts[ri] = r.pts; ys[ri] = []; pinned[ri] = []; return; }
    const p = resample(r.pts, STEP), pin = p.map((q, i) => i === 0 || i === p.length - 1 || (uses.get(key(q)) ?? 0) > 1);
    for (let it = 0; it < 12; it++) for (const lam of [0.5, -0.53]) { // Taubin: liscia senza restringere
      const nx = p.map((q, i) => (pin[i] ? q[0] : q[0] + lam * ((p[i - 1][0] + p[i + 1][0]) / 2 - q[0])));
      const nz = p.map((q, i) => (pin[i] ? q[1] : q[1] + lam * ((p[i - 1][1] + p[i + 1][1]) / 2 - q[1])));
      p.forEach((q, i) => { q[0] = nx[i]; q[1] = nz[i]; });
    }
    let y = p.map(([x, z]) => Hn(x, z));
    for (let pass = 0; pass < 3; pass++) y = y.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 4); k <= Math.min(y.length - 1, i + 4); k++) { s += y[k]; n++; } return s / n; });
    pts[ri] = p; ys[ri] = y; pinned[ri] = pin;
    const along = p.filter((q) => builtUp(q)).length / p.length;
    kind[ri] = along > 0.5 ? 'bench' : 'band';
  });
  // Incroci: quota comune (media delle strade in salita che ci arrivano), raccordata su JOIN metri.
  const J = new Map<string, number[]>();
  roads.forEach((_, ri) => { if (kind[ri] !== 'flat') pinned[ri].forEach((pn, i) => { if (pn) { const k = key(pts[ri][i]); (J.get(k) ?? J.set(k, []).get(k)!).push(ys[ri][i]); } }); });
  roads.forEach((_, ri) => {
    if (kind[ri] === 'flat') return;
    const p = pts[ri], y = ys[ri], s = arc(p), fix = new Array(y.length).fill(0);
    pinned[ri].forEach((pn, i) => {
      if (!pn) return;
      const vals = J.get(key(p[i]))!, d = vals.reduce((a, b) => a + b, 0) / vals.length - y[i];
      for (let k = 0; k < y.length; k++) fix[k] += d * Math.max(0, 1 - Math.abs(s[k] - s[i]) / JOIN);
    });
    ys[ri] = y.map((v, i) => Math.max(0, v + fix[i]));
  });

  // 3. Sezioni delle strade fuori dall'abitato.
  const pos: number[] = [], col: number[] = [], solid: number[] = [];
  const tris: number[] = []; // per la ricerca della quota: x,y,z ×3 (anche la fascia di raccordo)
  const tri = (a: number[], b: number[], d: number[], ca: THREE.Color, cb: THREE.Color, cd: THREE.Color, phys: boolean) => {
    // girato verso l'alto (Jolt ignora le facce girate)
    const up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0;
    const [p1, p2, c1, c2] = up ? [b, d, cb, cd] : [d, b, cd, cb];
    pos.push(...a, ...p1, ...p2); col.push(ca.r, ca.g, ca.b, c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    tris.push(...a, ...p1, ...p2);
    if (phys) solid.push(...a, ...p1, ...p2);
  };
  const collide = ([a, b, d]: number[][]) => { // solo fisica, girato verso l'alto
    const up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0;
    solid.push(...a, ...(up ? b : d), ...(up ? d : b));
  };
  const quad = (a: number[], b: number[], d: number[], e: number[], ca: THREE.Color, cb: THREE.Color, cd: THREE.Color, ce: THREE.Color, phys: boolean) => {
    tri(a, b, d, ca, cb, cd, phys); tri(a, d, e, ca, cd, ce, phys);
  };
  // Corridoi di tutte le strade (carreggiata + banchina), per gli incroci: una sezione non entra nella carreggiata di
  // un'altra strada, e le sue scarpate e raccordi che ci passano sopra vanno sotto quella strada.
  const SEG = 20, segs = new Map<number, number[][]>(), sk = (x: number, z: number) => (Math.floor(x / SEG) + 4096) * 8192 + Math.floor(z / SEG) + 4096;
  roads.forEach((r, ri) => {
    const p = pts[ri], y = kind[ri] === 'flat' ? null : ys[ri], half = r.w / 2 + SHOULDER;
    for (let i = 1; i < p.length; i++) {
      const sg = [p[i - 1][0], p[i - 1][1], y ? y[i - 1] : 0, p[i][0], p[i][1], y ? y[i] : 0, half, ri, r.w / 2];
      for (let x = Math.floor((Math.min(sg[0], sg[3]) - half) / SEG); x <= Math.floor((Math.max(sg[0], sg[3]) + half) / SEG); x++)
        for (let z = Math.floor((Math.min(sg[1], sg[4]) - half) / SEG); z <= Math.floor((Math.max(sg[1], sg[4]) + half) / SEG); z++) {
          const k = (x + 4096) * 8192 + z + 4096; (segs.get(k) ?? segs.set(k, []).get(k)!).push(sg);
        }
    }
  });
  // La strada più bassa (diversa da ri) il cui corridoio contiene (x, z): [quota, distanza dall'asse, mezza carreggiata].
  const other = (x: number, z: number, ri: number): [number, number, number] | null => {
    let best: [number, number, number] | null = null;
    for (const [ax, az, ay, bx, bz, by, half, rj, hw] of segs.get(sk(x, z)) ?? []) {
      if (rj === ri) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d <= half) { const yy = ay + (by - ay) * t; if (!best || yy < best[0]) best = [yy, d, hw]; }
    }
    return best;
  };
  roads.forEach((r, ri) => {
    if (kind[ri] !== 'band') return;
    const p = pts[ri], y = ys[ri], s = arc(p), hw = r.w / 2, n = p.length;
    const joins = pinned[ri].map((pn, k) => (pn && (uses.get(key(p[k])) ?? 0) > 1 ? s[k] : NaN)).filter((v) => v === v);
    const nearJoin = (i: number) => joins.some((sj) => Math.abs(sj - s[i]) < 25);
    // sezioni: ogni 8 m, più fitte dove la strada gira, tutte vicino agli incroci; sempre sugli incroci e sugli estremi
    const keep: number[] = [0];
    for (let i = 1; i < n - 1; i++) {
      const last = keep[keep.length - 1], turn = Math.abs(angle(p[last], p[Math.min(n - 1, last + 1)], p[i], p[i + 1]));
      if (pinned[ri][i] || joins.some((sj) => Math.abs(sj - s[i]) < 12) || s[i] - s[last] >= 8 || turn > 0.07) keep.push(i);
    }
    keep.push(n - 1);
    type Side = { o: number[]; h: number[]; c: THREE.Color[] }; // offset, quota, colore dei punti: bordo, banchina, ciglio, metà raccordo, fine
    const sections = keep.map((i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, yc = y[i];
      // raggio di curvatura (±5 m): il lato interno non può andare oltre il centro della curva
      const a2 = p[Math.max(0, i - 2)], b2 = p[Math.min(n - 1, i + 2)], dth = angle(a2, p[i], p[i], b2), R = dth > 1e-3 ? Math.max(4, (s[Math.min(n - 1, i + 2)] - s[Math.max(0, i - 2)]) / dth) : Infinity;
      const inner = cross(a2, p[i], b2) > 0 ? 1 : -1; // +1: la curva gira verso la normale
      // Prima passata: dove la scarpata incontra il terreno naturale (scavo 1:1, riporto 1:1,5).
      const side = (sg: number) => {
        const lim = sg === inner ? R * 0.85 : Infinity;
        const at = (o: number): Pt => [p[i][0] + nx * o * sg, p[i][1] + nz * o * sg];
        const o1 = Math.min(hw, lim * 0.6), o2 = Math.min(hw + SHOULDER, lim * 0.7), yS = yc - 0.05;
        const cut = Hn(...at(o2 + 1)) > yS;
        let o3 = o2 + SLOPE_MAX;
        for (let t = 1; t <= SLOPE_MAX; t++) {
          const g = Hn(...at(o2 + t)), ys = yS + (cut ? t / CUT : -t / FILL);
          if (cut ? ys >= g : ys <= g) { o3 = o2 + t; break; }
        }
        if (nearJoin(i) && cut) o3 = Math.min(o3, o2 + 2); // agli incroci niente scarpate che salgono sopra l'altra strada
        return { lim, at, o1, o2, o3, cut, yS };
      };
      return { i, x: p[i][0], z: p[i][1], nx, nz, y: yc, raw: [side(1), side(-1)], L: null as unknown as Side, Rt: null as unknown as Side };
    });
    // Seconda passata: l'ampiezza delle scarpate si leviga lungo la strada (media su 7 sezioni), se no il loro ciglio
    // va a denti di sega; poi i vertici, con quota e colore del terreno naturale al piede e al raccordo.
    for (const [si, key2] of [[0, 'L'], [1, 'Rt']] as const) {
      const o3s = sections.map((_, k) => { let s2 = 0, n2 = 0; for (let q = Math.max(0, k - 3); q <= Math.min(sections.length - 1, k + 3); q++) { s2 += sections[q].raw[si].o3; n2++; } return s2 / n2; });
      sections.forEach((S, k) => {
        const r = S.raw[si], o3 = Math.max(r.o2 + 0.5, Math.min(o3s[k], r.lim * 0.85)), o4 = Math.min(o3 + FEATHER, Math.max(o3 + 1, r.lim)), om = (o3 + o4) / 2;
        const o = [r.o1, r.o2, o3, om, o4], h = [S.y, r.yS, Hn(...r.at(o3)), Hn(...r.at(om)), Hn(...r.at(o4))];
        // banchina, scarpata e raccordo sopra la carreggiata di un'altra strada: sotto di lei (gli incroci restano liberi)
        for (let j = 1; j < 5; j++) { const q = r.at(o[j]), u = other(q[0], q[1], ri); if (u && h[j] > u[0] - 0.15) h[j] = u[0] - 0.15; }
        const c = [C_ROAD, C_SHOULDER, ...[2, 3, 4].map((j) => colorAt(...r.at(o[j]), new THREE.Color()))];
        c[2].lerp(r.cut ? C_CUT : C_FILL, 0.75); c[3].lerp(r.cut ? C_CUT : C_FILL, 0.3); // terra e calcare scoperti
        S[key2] = { o, h, c };
      });
    }
    // dentro la carreggiata di un'altra strada (incrocio) non si costruisce: c'è già la sua
    const inside = sections.map((S) => { const u = other(S.x, S.z, ri); return !!u && u[1] < u[2]; });
    for (let k = 0; k + 1 < sections.length; k++) {
      if (inside[k] && inside[k + 1]) continue;
      const A = sections[k], B = sections[k + 1];
      const v = (S: typeof A, sg: number, j: number, dy = 0) => { const sd = sg > 0 ? S.L : S.Rt; return [S.x + S.nx * sd.o[j] * sg, sd.h[j] + dy, S.z + S.nz * sd.o[j] * sg]; };
      // carreggiata
      quad(v(A, 1, 0, 0.03), v(B, 1, 0, 0.03), v(B, -1, 0, 0.03), v(A, -1, 0, 0.03), C_ROAD, C_ROAD, C_ROAD, C_ROAD, true);
      for (const sg of [1, -1]) {
        const sa = sg > 0 ? A.L : A.Rt, sb = sg > 0 ? B.L : B.Rt;
        quad(v(A, sg, 0, 0.03), v(B, sg, 0, 0.03), v(B, sg, 1), v(A, sg, 1), C_SHOULDER, C_SHOULDER, C_SHOULDER, C_SHOULDER, true); // banchina
        quad(v(A, sg, 1), v(B, sg, 1), v(B, sg, 2), v(A, sg, 2), sa.c[2], sb.c[2], sb.c[2], sa.c[2], true); // scarpata, tutta del suo colore
        quad(v(A, sg, 2), v(B, sg, 2), v(B, sg, 3), v(A, sg, 3), sa.c[2], sb.c[2], sb.c[3], sa.c[3], false); // raccordo, in due fasce: segue
        quad(v(A, sg, 3), v(B, sg, 3), v(B, sg, 4), v(A, sg, 4), sa.c[3], sb.c[3], sb.c[4], sa.c[4], false); // meglio il terreno
        for (const t of [[v(A, sg, 2), v(B, sg, 2), v(B, sg, 4)], [v(A, sg, 2), v(B, sg, 4), v(A, sg, 4)]]) collide(t); // fisica: una fascia sola
      }
      // linee di bordo continue
      for (const [o0, o1] of [[hw - 0.45, hw - 0.3], [-(hw - 0.3), -(hw - 0.45)]]) {
        const m = (S: typeof A, o: number) => [S.x + S.nx * o, S.y + 0.06, S.z + S.nz * o];
        quad(m(A, o0), m(B, o0), m(B, o1), m(A, o1), C_PAINT, C_PAINT, C_PAINT, C_PAINT, false);
      }
    }
    // mezzeria tratteggiata (3 m su 9) sulla linea fitta, fuori dagli incroci
    for (let i = 0; i + 1 < n; i++) {
      if (s[i] % 9 > 3 || joins.some((sj) => Math.abs(sj - s[i]) < hw + 3)) continue;
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * 0.07, nz = (b[0] - a[0]) / l * 0.07;
      const P = (k: number, sg: number) => [p[k][0] + nx * sg, y[k] + 0.07, p[k][1] + nz * sg];
      quad(P(i, 1), P(i + 1, 1), P(i + 1, -1), P(i, -1), C_PAINT, C_PAINT, C_PAINT, C_PAINT, false);
    }
  });

  // Ricerca della quota della sezione (la più alta, se due si sovrappongono) con una griglia di celle da 10 m.
  const CELL = 10, grid = new Map<number, number[]>(), gk = (x: number, z: number) => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096;
  for (let t = 0; t < tris.length; t += 9) {
    const x0 = Math.min(tris[t], tris[t + 3], tris[t + 6]), x1 = Math.max(tris[t], tris[t + 3], tris[t + 6]);
    const z0 = Math.min(tris[t + 2], tris[t + 5], tris[t + 8]), z1 = Math.max(tris[t + 2], tris[t + 5], tris[t + 8]);
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const k = (x + 4096) * 8192 + z + 4096; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t);
    }
  }
  const bandY = (x: number, z: number): number | null => {
    let best: number | null = null;
    for (const t of grid.get(gk(x, z)) ?? []) {
      const y = baryY(tris, t, x, z);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  };
  // Pianta per il resto del gioco (dettagli, traffico, percorsi): la linea levigata sfoltita, con gli incroci e i punti
  // dove gira più di 2°, al massimo ogni 25 m. La sezione qui sopra usa quella fitta.
  const sparse = pts.map((p, ri) => {
    if (kind[ri] === 'flat') return p;
    const out: Pt[] = [p[0]];
    let turn = 0, last = 0;
    for (let i = 1; i < p.length - 1; i++) {
      turn += Math.abs(angle(p[i - 1], p[i], p[i], p[i + 1]));
      if (pinned[ri][i] || turn > 0.035 || arc([p[last], p[i]])[1] > 25) { out.push(p[i]); turn = 0; last = i; }
    }
    out.push(p[p.length - 1]);
    return out;
  });
  return { kind, pts, sparse, ys, band: { pos, col, solid, tris }, bandY };
}

function segmentsTouchRelief(p: Pt[], Hn: (x: number, z: number) => number) {
  for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let s = 10; s < l; s += 10) if (Hn(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * s / l, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * s / l) > 0.05) return true; }
  return false;
}
// Quota nel triangolo t (coordinate baricentriche sul piano x-z), null se il punto è fuori.
export function baryY(v: ArrayLike<number>, t: number, x: number, z: number): number | null {
  const ax = v[t], az = v[t + 2], bx = v[t + 3], bz = v[t + 5], cx = v[t + 6], cz = v[t + 8];
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-9) return null;
  const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
  return l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6 ? l1 * v[t + 1] + l2 * v[t + 4] + l3 * v[t + 7] : null;
}
const arc = (p: Pt[]) => p.reduce<number[]>((s, q, i) => (s.push(i ? s[i - 1] + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), s), []);
const cross = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
// angolo tra le direzioni a→b e c→d
function angle(a: Pt, b: Pt, c: Pt, d: Pt) {
  const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(d[1] - c[1], d[0] - c[0]);
  return Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1));
}
function resample(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k < n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    out.push([bx, bz]); // il vertice originale esatto: gli incroci si riconoscono dalle coordinate
  }
  return out;
}
