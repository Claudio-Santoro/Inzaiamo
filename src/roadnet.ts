// Rete stradale in 3D: un solo sistema per tutte le strade, in piano e in salita.
// 1. Linea e profilo. Ogni strada ha la sua linea 3D [x, z, quota]. In piano la quota è 0 e la linea è quella OSM.
//    Vicino al rilievo la linea è levigata in pianta (Taubin, incroci ed estremi fermi) e la quota segue il rilievo
//    naturale levigato (±10 m).
// 2. Incroci. Ogni incrocio (o gruppo di incroci vicini) ha una quota comune: la media delle strade che ci arrivano.
//    Ogni strada ci arriva in piano su tutto il raggio dell'incrocio (più 1 m) e si raccorda al suo profilo in 30 m.
//    Così bocche e incrocio stanno alla stessa quota, senza gradini.
// 3. Scarpate (embankments): dal bordo esterno di marciapiedi e banchine, scavo 1:1 o riporto 1:1,5 fino al terreno
//    naturale, poi 15 m di raccordo sul terreno. Le quote vengono da una sola funzione del punto, ground(): il terreno
//    naturale stretto tra i coni di scavo e di riporto di tutte le strade vicine. Due scarpate che si sovrappongono
//    coincidono, e una scarpata si ferma sul bordo di un'altra strada.
import * as THREE from 'three/webgpu';

type Pt = [number, number];
export type P3 = [number, number, number]; // x, z, quota
type Road = { name: string; w: number; pts: Pt[] };
type Hfn = (x: number, z: number) => number;

export const SIDE = 2; // marciapiede o banchina in piano/abitato (m)
/** Larghezza realistica delle provinciali di montagna (SP31 9 m, SP3 Ericina 6,5 m) invece degli 11 m generici OSM.
 *  SP3: nei tornanti fra le porte 13 e 17 le rampe corrono parallele a 7-9 m l'una dall'altra; a 8 m si
 *  sovrapponevano a quote diverse (bordi sospesi, gradini in corsia: ticket 37). Quella vera è larga ~6 m. */
export const roadWidth = (r: { name: string; w: number }) =>
  /Strada Provinciale 3\b/.test(r.name) ? Math.min(r.w, 6.5)
  : /Strada (Provinciale|Regionale)/.test(r.name) ? Math.min(r.w, 9)
  : /Corso Piersanti Mattarella/.test(r.name) ? Math.min(r.w, 7) // carreggiate a 9,4 m: con 11 m coprivano lo spartitraffico (ticket 35)
  : r.w;
export const sideWidth = (isBare: boolean) => (isBare ? 1.2 : SIDE);
export const junctionRadius = (hw: number) => hw + SIDE + 0.5;
const FADE = 0.12; // pendenza che il raccordo con un incrocio aggiunge al più a quella naturale
/** Raggio minimo dei raccordi verticali (m): sui dossi l'auto si stacca oltre √(9,81·R_V) (150 m → ~138 km/h). */
export const R_V = 150;
const STEP = 2.5, JOIN = 30, CUT = 1, FILL = 1.5, SLOPE_MAX = 30, FEATHER = 15, REACH = 48;
const key = (x: number, z: number) => x + ',' + z;
const sm = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/** Linee 3D di tutte le strade. hill[ri]: la strada tocca il rilievo o sale (ha scarpate e fisica propria). */
// Strade affiancate (carreggiate separate, rampe accanto alla strada): dove corrono parallele e vicine prendono la
// stessa quota (la media), piena dove le carreggiate si toccano, che svanisce 3 m più in là.
function sideBySide(roads: Road[], line: Pt[][], nat: number[][], on: boolean[], pin?: boolean[][]) {
  const CELL = 25, grid = new Map<string, [number, number][]>();
  roads.forEach((_, ri) => { if (on[ri]) line[ri].forEach((p, i) => { if (i) { const k = Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push([ri, i]); } }); });
  // con gli altipiani degli incroci fermi la correzione svanisce in JOIN metri verso ciascuno: niente scalini
  const fade = roads.map((_, ri) => {
    const P = line[ri], f = P.map(() => 1);
    if (!on[ri] || !pin?.[ri]?.length) return f;
    const s = [0];
    for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    let last = -Infinity;
    for (let i = 0; i < P.length; i++) { if (pin[ri][i]) last = s[i]; f[i] = Math.min(f[i], sm((s[i] - last) / JOIN)); }
    last = Infinity;
    for (let i = P.length - 1; i >= 0; i--) { if (pin[ri][i]) last = s[i]; f[i] = Math.min(f[i], sm((last - s[i]) / JOIN)); }
    return f;
  });
  // vicine di ogni punto (non cambiano tra un passo e l'altro): [strada, tratto, peso, t]
  const nb = roads.map((ra, ri) => !on[ri] ? [] : line[ri].map((p, i, P) => {
    const tx = P[Math.min(P.length - 1, i + 1)][0] - P[Math.max(0, i - 1)][0], tz = P[Math.min(P.length - 1, i + 1)][1] - P[Math.max(0, i - 1)][1], tl = Math.hypot(tx, tz) || 1;
    const cx = Math.floor(p[0] / CELL), cz = Math.floor(p[1] / CELL), out: [number, number, number, number][] = [];
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) for (const [rj, j] of grid.get(gx + ',' + gz) ?? []) {
      if (rj === ri) continue;
      const a = line[rj][j - 1], b = line[rj][j], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const par = sm((Math.abs(dx * tx + dz * tz) / (Math.sqrt(l2) * tl) - 0.8) / 0.1); // parallele, senza soglie nette
      if (par <= 0) continue;
      const tr = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2, t = Math.max(0, Math.min(1, tr)), d = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
      // di fianco, non oltre il capo (una strada che continua l'altra in un nodo non le sta accanto)
      const beyond = Math.abs(tr - t) * Math.sqrt(l2), touch = roadWidth(ra) / 2 + roadWidth(roads[rj]) / 2;
      const w = (1 - sm((d - touch) / 3)) * par * (1 - sm(beyond / 2)); // carreggiate che si toccano; i tornanti no
      if (w > 0) out.push([rj, j, w, t]);
    }
    return out;
  }));
  for (let pass = 0; pass < 2; pass++) {
    const next = nat.map((y) => y.slice());
    roads.forEach((_, ri) => {
      if (!on[ri]) return;
      nb[ri].forEach((list, i) => {
        if (!list.length) return;
        // per ogni altra strada: peso = il più alto dei suoi tratti, quota = media dei tratti pesata (tutto continuo)
        let sw = 1, sy = nat[ri][i];
        const best = new Map<number, [number, number, number]>(); // strada → [peso max, Σ peso·quota, Σ peso]
        for (const [rj, j, w, t] of list) {
          const o = best.get(rj) ?? [0, 0, 0];
          o[0] = Math.max(o[0], w); o[1] += w * (nat[rj][j - 1] + (nat[rj][j] - nat[rj][j - 1]) * t); o[2] += w;
          best.set(rj, o);
        }
        for (const [, [w, wy, ws]] of best) { sw += w; sy += (w * wy) / ws; }
        next[ri][i] = nat[ri][i] + (sy / sw - nat[ri][i]) * fade[ri][i];
      });
    });
    nat.forEach((y, ri) => { if (on[ri]) next[ri].forEach((v, i) => (y[i] = v)); });
  }
}

export function roadNet(roads: Road[], Hn: Hfn) {
  const use = new Map<string, { n: number; hw: number }>();
  for (const r of roads) {
    const rw = roadWidth(r);
    for (const p of r.pts) {
      const k = key(p[0], p[1]), u = use.get(k) ?? { n: 0, hw: 0 };
      u.n++; u.hw = Math.max(u.hw, rw / 2); use.set(k, u);
    }
  }
  const node = (p: Pt) => use.get(key(p[0], p[1])) ?? { n: 0, hw: 0 };
  const relief = roads.map((r) => touchesRelief(r, Hn));
  // Linee fitte (2,5 m) e profilo naturale; in piano la linea OSM e quota 0.
  const line: Pt[][] = [], nat: number[][] = [];
  const densify = (ri: number, smooth: boolean) => {
    const p = resample(roads[ri].pts, STEP), pin = p.map((q, i) => i === 0 || i === p.length - 1 || node(q).n > 1);
    const orig = p.map((q): Pt => [q[0], q[1]]);
    if (smooth) {
      // Taubin 24 passi: arrotonda gli spigoli OSM senza restringere le curve né spostare gli incroci (pin).
      for (let it = 0; it < 24; it++) for (const lam of [0.5, -0.53]) {
        const nx = p.map((q, i) => (pin[i] ? q[0] : q[0] + lam * ((p[i - 1][0] + p[i + 1][0]) / 2 - q[0])));
        const nz = p.map((q, i) => (pin[i] ? q[1] : q[1] + lam * ((p[i - 1][1] + p[i + 1][1]) / 2 - q[1])));
        p.forEach((q, i) => { q[0] = nx[i]; q[1] = nz[i]; });
      }
      // Apertura morbida dei tornanti stretti con campana a 5 punti (arco a U, mai punta a V) entro 2 m dalla linea OSM.
      const rMin = roadWidth(roads[ri]) / 2 + 1.5, maxDrift = 2.0;
      const ker = [0.15, 0.25, 0.4, 0.25, 0.15];
      for (let it = 0; it < 12; it++) {
        const dx = new Float64Array(p.length), dz = new Float64Array(p.length);
        for (let i = 2; i < p.length - 2; i++) {
          if (pin[i]) continue;
          const a = p[i - 2], b = p[i], c = p[i + 2];
          const v1x = b[0] - a[0], v1z = b[1] - a[1], v2x = c[0] - b[0], v2z = c[1] - b[1];
          const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
          if (l1 < 0.5 || l2 < 0.5) continue;
          const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1z * v2z) / (l1 * l2)));
          const ang = Math.acos(cos);
          if (ang < 0.18) continue;
          const chord = Math.hypot(c[0] - a[0], c[1] - a[1]);
          const R = chord / (2 * Math.sin(ang));
          if (R >= rMin) continue;
          const ox = b[0] - (a[0] + c[0]) / 2, oz = b[1] - (a[1] + c[1]) / 2, ol = Math.hypot(ox, oz) || 1;
          const push = Math.min(0.28, (rMin - R) * 0.06);
          for (let k = -2; k <= 2; k++) {
            const j = i + k;
            if (j > 0 && j < p.length - 1 && !pin[j]) {
              dx[j] += (ox / ol) * push * ker[k + 2];
              dz[j] += (oz / ol) * push * ker[k + 2];
            }
          }
        }
        for (let i = 1; i < p.length - 1; i++) {
          if (pin[i]) continue;
          let nx = p[i][0] + dx[i], nz = p[i][1] + dz[i];
          const d0x = nx - orig[i][0], d0z = nz - orig[i][1], d0 = Math.hypot(d0x, d0z);
          if (d0 > maxDrift) { nx = orig[i][0] + (d0x / d0) * maxDrift; nz = orig[i][1] + (d0z / d0) * maxDrift; }
          p[i][0] = nx; p[i][1] = nz;
        }
        for (const lam of [0.45, -0.47]) {
          const nx = p.map((q, i) => (pin[i] ? q[0] : q[0] + lam * ((p[i - 1][0] + p[i + 1][0]) / 2 - q[0])));
          const nz = p.map((q, i) => (pin[i] ? q[1] : q[1] + lam * ((p[i - 1][1] + p[i + 1][1]) / 2 - q[1])));
          p.forEach((q, i) => { q[0] = nx[i]; q[1] = nz[i]; });
        }
      }
    }
    let y = p.map(([x, z]) => Hn(x, z));
    // media mobile simmetrica (±5 campioni, 5 passate): elimina i gradini del DEM 10 m sulle pareti ripide
    // lasciando ai capi la quota vera così due strade che si incontrano arrivano alla stessa quota.
    for (let pass = 0; pass < 5; pass++) y = y.map((_, i) => { const h = Math.min(5, i, y.length - 1 - i); let s = 0; for (let k = i - h; k <= i + h; k++) s += y[k]; return s / (2 * h + 1); });
    line[ri] = p; nat[ri] = y;
  };
  roads.forEach((r, ri) => { if (relief[ri]) densify(ri, true); else { line[ri] = r.pts; nat[ri] = r.pts.map(() => 0); } });
  sideBySide(roads, line, nat, relief);

  // Incroci lungo ogni strada (ascissa, nodo) e gruppi di incroci vicini (union-find): stessa quota.
  const occ = roads.map((_, ri) => { const s = arc(line[ri]); return line[ri].flatMap((p, i) => (node(p).n > 1 ? [{ s: s[i], k: key(p[0], p[1]), r: junctionRadius(node(p).hw), y: nat[ri][i] }] : [])); });
  const parent = new Map<string, string>(), find = (k: string): string => { const p = parent.get(k) ?? k; if (p === k) return k; const q = find(p); parent.set(k, q); return q; };
  for (const list of occ) for (let i = 1; i < list.length; i++) if (list[i].s - list[i - 1].s < list[i].r + list[i - 1].r + 3) {
    const a = find(list[i].k), b = find(list[i - 1].k); if (a !== b) parent.set(a, b);
  }
  // e incroci vicini in pianta (carreggiate separate, rampe): stessa quota anche se su strade diverse
  const jn = [...new Set(occ.flat().map((o) => o.k))].map((k) => { const [x, z] = k.split(',').map(Number); return { k, x, z, r: junctionRadius(use.get(k)!.hw) }; });
  for (let i = 0; i < jn.length; i++) for (let j = i + 1; j < jn.length; j++) {
    const a = jn[i], b = jn[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r + 2 * SIDE + 3) { const fa = find(a.k), fb = find(b.k); if (fa !== fb) parent.set(fa, fb); }
  }
  const sum = new Map<string, [number, number]>();
  for (const list of occ) for (const o of list) { const c = find(o.k), v = sum.get(c) ?? [0, 0]; v[0] += o.y; v[1]++; sum.set(c, v); }
  const hc = new Map<string, number>();
  for (const [c, [s, n]] of sum) hc.set(c, s / n);
  // Pendenza massima tra incroci vicini sulla stessa strada: tra i due altipiani la strada sale con un raccordo
  // (pendenza di punta 1,5 volte la media), quindi la media resta entro GRADE e le quote degli incroci si
  // avvicinano quanto serve (metà ciascuno; un incrocio in piano resta a terra). Il rilievo a 10 m ha salti che
  // nessuna strada vera fa (Via Pola: 7 m in 17 m). Un incrocio si sposta al più di SHIFT metri.
  const GRADE = 0.15, SHIFT = 5, links: [string, string, number][] = [];
  for (const list of occ) for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i], ca = find(a.k), cb = find(b.k);
    if (ca !== cb) links.push([ca, cb, Math.max(1, b.s - a.s - a.r - b.r - 2)]);
  }
  for (let it = 0; it < 200; it++) {
    let worst = 0;
    for (const [ca, cb, gap] of links) {
      const ha = hc.get(ca)!, hb = hc.get(cb)!, e = Math.abs(ha - hb) - GRADE * gap;
      if (e <= 0.001) continue;
      worst = Math.max(worst, e);
      const fa = ha > 0 ? (hb > 0 ? 0.5 : 1) : 0, fb = hb > 0 ? 1 - fa : 0, sg = Math.sign(hb - ha);
      if (!fa && !fb) continue;
      // al più SHIFT dalla quota naturale: spostare un incrocio sposta i vicini, e a catena scaverebbe la collina
      const lim = (c: string, v: number) => { const [t, m] = sum.get(c)!; return Math.max(0, Math.min(t / m + SHIFT, Math.max(t / m - SHIFT, v))); };
      hc.set(ca, lim(ca, ha + sg * e * fa)); hc.set(cb, lim(cb, hb - sg * e * fb));
    }
    if (worst < 0.01) break;
  }
  const height = (k: string) => hc.get(find(k))!;
  // Incroci inclinati (ticket 33): ogni gruppo di incroci è un piano per la sua quota, con la pendenza delle strade che
  // ci arrivano (minimi quadrati sul profilo naturale entro il raggio + 10 m), al più JTILT. Piatti, sulle strade al
  // 13-21% della SP31 davano un colpo da 8-16 g sul bordo. Le bocche prendono la pendenza trasversale del piano
  // (streets.ts). Strade passanti allineate: nessuna pendenza di traverso (ridge).
  // JTILT: pendenza massima del piano; XTILT: pendenza trasversale massima alla bocca di ogni strada che ci arriva (le
  // bocche torte fanno i difetti, la pendenza lungo la strada no; con 8% a Sant'Anna sud restava un urto da 15 g)
  const JTILT = 0.16, XTILT = 0.12, tilt = new Map<string, [number, number, number, number]>(); // centro x, z, pendenza x, z
  const nodes = new Map<string, number[]>();
  for (const j of jn) { const c = find(j.k), v = nodes.get(c) ?? [0, 0, 0]; v[0] += j.x; v[1] += j.z; v[2]++; nodes.set(c, v); }
  for (const [c, v] of nodes) tilt.set(c, [v[0] / v[2], v[1] / v[2], 0, 0]);
  const lsq = new Map<string, number[]>(); // Σdx², Σdx·dz, Σdz², Σdx·dy, Σdz·dy, campioni
  const dirs = new Map<string, number[][]>(); // strade agli incroci di ogni gruppo: direzione x, z e pendenza naturale
  occ.forEach((list, ri) => { for (const o of list) {
    const c = find(o.k), [cx, cz] = tilt.get(c)!, [nx, nz] = o.k.split(',').map(Number), t = lsq.get(c) ?? [0, 0, 0, 0, 0, 0];
    for (const sg of [1, -1]) { // le due uscite della strada dal nodo (una sola se finisce lì)
      const i0 = line[ri].findIndex(([x, z]) => x === nx && z === nz);
      let i = i0 + sg;
      while (i >= 0 && i < line[ri].length && Math.hypot(line[ri][i][0] - nx, line[ri][i][1] - nz) < o.r + 10) i += sg;
      if (i0 < 0 || i < 0 || i >= line[ri].length) continue;
      const [fx, fz] = line[ri][i], l = Math.hypot(fx - nx, fz - nz);
      dirs.set(c, [...(dirs.get(c) ?? []), [(fx - nx) / l, (fz - nz) / l, (nat[ri][i] - nat[ri][i0]) / l]]);
    }
    line[ri].forEach(([x, z], i) => {
      if (Math.hypot(x - nx, z - nz) > o.r + 10) return;
      const dx = x - cx, dz = z - cz, dy = nat[ri][i] - hc.get(c)!;
      t[0] += dx * dx; t[1] += dx * dz; t[2] += dz * dz; t[3] += dx * dy; t[4] += dz * dy; t[5]++;
    });
    lsq.set(c, t);
  } });
  // Incroci a meno di JOIN l'uno dall'altro lungo una strada: un piano comune (due piani diversi su un raccordo corto
  // fanno un gradino tra i due), con la pendenza di tutte le loro strade e le quote spostate sul piano tenendo la media.
  // Se il grappolo è largo più di SPAN o un incrocio si sposterebbe più di MOVE, resta piatto come prima.
  const SPAN = 40, MOVE = 1.5, sup = new Map<string, string>();
  const root = (c: string): string => { const p = sup.get(c); return p ? root(p) : c; };
  for (const [a, b, gap] of links) if (gap < JOIN) { const x = root(a), y = root(b); if (x !== y) sup.set(x, y); }
  const members = new Map<string, string[]>();
  for (const c of tilt.keys()) { const k = root(c); members.set(k, [...(members.get(k) ?? []), c]); }
  const shared = new Set<string>(); // radici dei grappoli con piano comune
  const hc0 = new Map(hc);
  /** Piani dei grappoli; fit(ms) dà la pendenza [gx, gz] di un grappolo (null: piatto). */
  const planes = (fit: (ms: string[]) => [number, number] | null) => {
  shared.clear();
  for (const [c, h] of hc0) hc.set(c, h);
  for (const q of tilt.values()) q[2] = q[3] = 0;
  for (const [k, ms] of members) {
    if (ms.some((c) => !hc.get(c))) continue; // in piano: piatti
    // due strade che escono a cuneo (meno di 40°) con pendenze diverse (più di 6 punti) salgono affiancate a quote
    // diverse: nessun piano le tiene (Via Pola e la strada al 18% a 2438,-379: gradino di 70 cm), piatti
    const ds = ms.flatMap((c) => dirs.get(c) ?? []);
    if (ds.some((u, i) => ds.some((v, j) => j > i && u[0] * v[0] + u[1] * v[1] > Math.cos((40 * Math.PI) / 180) && Math.abs(u[2] - v[2]) > 0.06))) continue;
    const gg = fit(ms);
    if (!gg) continue;
    let [gx, gz] = gg;
    const g = Math.hypot(gx, gz);
    if (g > JTILT) { gx *= JTILT / g; gz *= JTILT / g; }
    const xmax = Math.max(0, ...ms.flatMap((c) => dirs.get(c) ?? []).map(([ux, uz]) => Math.abs(-gx * uz + gz * ux)));
    if (xmax > XTILT) { gx *= XTILT / xmax; gz *= XTILT / xmax; }
    if (ms.length > 1) {
      const cm = ms.map((c) => tilt.get(c)!), mx = cm.reduce((u, q) => u + q[0], 0) / ms.length, mz = cm.reduce((u, q) => u + q[1], 0) / ms.length;
      const hm = ms.reduce((u, c) => u + hc.get(c)!, 0) / ms.length, nh = cm.map((q) => hm + gx * (q[0] - mx) + gz * (q[1] - mz));
      if (cm.some((q) => Math.hypot(q[0] - mx, q[1] - mz) > SPAN) || ms.some((c, i) => Math.abs(nh[i] - hc.get(c)!) > MOVE || nh[i] <= 0)) continue;
      ms.forEach((c, i) => hc.set(c, nh[i]));
      shared.add(k);
    }
    for (const c of ms) { const q = tilt.get(c)!; q[2] = gx; q[3] = gz; }
  }
  };
  // primo giro: la pendenza del rilievo naturale attorno agli incroci (minimi quadrati, ridge 5 m² per campione)
  planes((ms) => {
    const t = [0, 0, 0, 0, 0, 0];
    for (const c of ms) lsq.get(c)?.forEach((v, i) => (t[i] += v));
    const [a, b, d, ex, ez, m] = t;
    if (m < 3) return null;
    const A = a + 5 * m, D = d + 5 * m, det = A * D - b * b;
    return [(ex * D - ez * b) / det, (ez * A - ex * b) / det];
  });
  /** I due incroci stanno sullo stesso piano comune: la strada tra i due parte dal piano. */
  const samePlane = (k1: string, k2: string) => { const a = root(find(k1)); return shared.has(a) && a === root(find(k2)); };
  const planeY = (k: string, x: number, z: number) => { const c = find(k), [cx, cz, gx, gz] = tilt.get(c)!; return Math.max(0, hc.get(c)! + gx * (x - cx) + gz * (z - cz)); };
  // In piano ma con un incrocio sopra lo zero (attacco della salita): linea fitta, senza levigarla.
  const hill = roads.map((_, ri) => relief[ri] || occ[ri].some((o) => height(o.k) !== 0));
  roads.forEach((_, ri) => { if (hill[ri] && !relief[ri]) densify(ri, false); });

  // Profili: sul piano dell'incrocio fino al raggio + 1 m, raccordo di JOIN metri col profilo naturale.
  const build = () => {
  const prof = roads.map((r, ri) => {
    if (!hill[ri]) return null;
    let p = line[ri], y = nat[ri], s = arc(p);
    const L = s[s.length - 1], s0 = s, p0 = p;
    const posAt = (sv: number): Pt => { let i = 1; while (i < s0.length - 1 && s0[i] < sv) i++; const t = Math.max(0, Math.min(1, (sv - s0[i - 1]) / (s0[i] - s0[i - 1] || 1))); return [p0[i - 1][0] + (p0[i][0] - p0[i - 1][0]) * t, p0[i - 1][1] + (p0[i][1] - p0[i - 1][1]) * t]; };
    // altipiano: [inizio, fine, quota all'inizio, quota alla fine, incrocio]
    const plat: [number, number, number, number, string][] = [];
    for (const o of occ[ri]) {
      const a = Math.max(0, o.s - o.r - 1), b = Math.min(L, o.s + o.r + 1), last = plat[plat.length - 1];
      if (last && a <= last[1]) last[1] = Math.max(last[1], b); else plat.push([a, b, 0, 0, o.k]);
    }
    for (const q of plat) { q[2] = planeY(q[4], ...posAt(q[0])); q[3] = planeY(q[4], ...posAt(q[1])); }
    // punti esatti sui bordi degli altipiani: lì la quota è esattamente quella dell'incrocio
    const cuts = plat.flatMap(([a, b]) => [a, b]).filter((c) => c > 1e-6 && c < L - 1e-6);
    if (cuts.length) {
      const np: Pt[] = [], ny: number[] = [];
      let c = 0;
      for (let i = 0; i < p.length; i++) {
        while (c < cuts.length && i > 0 && cuts[c] < s[i] - 1e-6) {
          if (cuts[c] > s[i - 1] + 1e-6) { const t = (cuts[c] - s[i - 1]) / (s[i] - s[i - 1]); np.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]); ny.push(y[i - 1] + (y[i] - y[i - 1]) * t); }
          c++;
        }
        np.push(p[i]); ny.push(y[i]);
      }
      p = np; y = ny; s = arc(p);
    }
    const natAt = (sv: number) => { let i = 1; while (i < s.length - 1 && s[i] < sv) i++; const t = (sv - s[i - 1]) / (s[i] - s[i - 1] || 1); return y[i - 1] + (y[i] - y[i - 1]) * Math.max(0, Math.min(1, t)); };
    const yy = s.map((sv, i) => {
      let L0: (typeof plat)[number] | null = null, R0: (typeof plat)[number] | null = null;
      for (const q of plat) { if (sv >= q[0] - 1e-9 && sv <= q[1] + 1e-9) return planeY(q[4], ...p[i]); if (q[1] < sv) L0 = q; else if (!R0 && q[0] > sv) R0 = q; }
      const cL = L0 ? L0[3] - natAt(L0[1]) : 0, cR = R0 ? R0[2] - natAt(R0[0]) : 0;
      // tra due incroci sullo stesso piano comune: sul piano (non fermo: le strade affiancate la possono spostare)
      if (L0 && R0 && samePlane(L0[4], R0[4])) return planeY(L0[4], ...p[i]);
      // tra due altipiani vicini: dall'uno all'altro, in piano agli estremi
      if (L0 && R0 && R0[0] - L0[1] < 2 * JOIN) return Math.max(0, L0[3] + (R0[2] - L0[3]) * sm((sv - L0[1]) / (R0[0] - L0[1])));
      // altrimenti il profilo naturale spostato per arrivare alla quota dell'altipiano, e accanto all'altipiano lo
      // scarto da quella quota che cresce piano (pendenza zero sul bordo: niente spigolo nel cambio di pendenza)
      const uL = L0 ? sv - L0[1] : Infinity, uR = R0 ? R0[0] - sv : Infinity;
      const base = y[i] + (L0 ? cL * (1 - sm(uL / JOIN)) : 0) + (R0 ? cR * (1 - sm(uR / JOIN)) : 0);
      const near = uL < uR ? L0 : R0, u = Math.min(uL, uR), hn = uL < uR ? L0?.[3] ?? 0 : R0?.[2] ?? 0;
      return Math.max(0, near && u < JOIN ? hn + (base - hn) * sm(u / JOIN) : base);
    });
    const flat = s.map((sv) => plat.some((q) => sv >= q[0] - 1e-9 && sv <= q[1] + 1e-9));
    // Raccordo con l'altipiano: lo scarto dal profilo naturale (c) cambia al più di FADE per metro, così il raccordo
    // aggiunge al più FADE alla pendenza naturale. Gli altipiani restano fermi; uno scarto grande si richiude in più
    // metri invece che in JOIN (es. Via Sant'Anna: 14 m in 20 m davano l'83%).
    const c = yy.map((v, i) => v - y[i]), lo = s.map(() => -Infinity), hi = s.map(() => Infinity);
    for (const dir of [1, -1]) {
      let pin = -1;
      for (let k = 0; k < s.length; k++) {
        const i = dir > 0 ? k : s.length - 1 - k;
        if (flat[i]) pin = i;
        if (pin < 0) continue;
        const d = Math.abs(s[i] - s[pin]) * FADE;
        lo[i] = Math.max(lo[i], c[pin] - d); hi[i] = Math.min(hi[i], c[pin] + d);
      }
    }
    // dove i coni di due altipiani non si toccano (scarti troppo diversi per la distanza) si sta a metà
    const clampC = (i: number, v: number) => (lo[i] > hi[i] ? (lo[i] + hi[i]) / 2 : Math.min(hi[i], Math.max(lo[i], v)));
    let c2 = c.map((v, i) => (flat[i] ? v : clampC(i, v)));
    for (const dir of [1, -1]) for (let k = 1; k < s.length; k++) {
      const i = dir > 0 ? k : s.length - 1 - k, j = i - dir;
      if (flat[i]) continue;
      const d = Math.abs(s[i] - s[j]) * FADE;
      c2[i] = clampC(i, Math.min(c2[j] + d, Math.max(c2[j] - d, c2[i])));
    }
    // media corta solo tra i campioni fuori dagli altipiani (dentro lo scarto cambia col terreno sotto), poi di nuovo
    // nel cono
    for (let pass = 0; pass < 2; pass++) c2 = c2.map((v, i) => { if (flat[i]) return v; let t = 0, m = 0; for (let k = Math.max(0, i - 2); k <= Math.min(s.length - 1, i + 2); k++) if (!flat[k]) { t += c2[k]; m++; } return clampC(i, t / m); });
    yy.splice(0, yy.length, ...c2.map((v, i) => (flat[i] ? yy[i] : Math.max(0, y[i] + v))));
    // Tornanti (ticket 37): il bordo d'asfalto (mezza carreggiata lungo la normale bisettrice, come in streets.ts)
    // sul lato interno è più corto del centro, e nella punta di un tornante stretto si riduce a meno di un metro; se
    // lì il centro sale come sulle rampe, l'asfalto fra bordo interno e centro arrivava al 100-136% (una fascia scura
    // di traverso alla corsia). kin[i]: lunghezza del bordo più corto sul tratto i-1 → i rispetto al centro; il limite
    // di pendenza vale per quel bordo.
    const hwr = roadWidth(r) / 2;
    const nrm = p.map((_, i): Pt => {
      const u = (a: number, b: number): Pt => { const dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
      if (i === 0) return u(0, 1);
      if (i === p.length - 1) return u(i - 1, i);
      const a = u(i - 1, i), b = u(i, i + 1), l = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return l > 1e-4 ? [(a[0] + b[0]) / l, (a[1] + b[1]) / l] : a;
    });
    const kin = p.map((_, i) => {
      if (i === 0) return 1;
      const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], d2 = dx * dx + dz * dz;
      if (d2 < 1e-6) return 1;
      let k = 1;
      for (const sg of [1, -1]) {
        const ex = p[i][0] + nrm[i][0] * sg * hwr - p[i - 1][0] - nrm[i - 1][0] * sg * hwr, ez = p[i][1] + nrm[i][1] * sg * hwr - p[i - 1][1] - nrm[i - 1][1] * sg * hwr;
        k = Math.min(k, (ex * dx + ez * dz) / d2); // ripiegato: negativo
      }
      return Math.max(0.05, k);
    });
    return { p, s, yy, cuts, flat, kin };
  });
  // di nuovo le strade affiancate, con i profili finiti (gli altipiani degli incroci restano fermi)
  sideBySide(roads, prof.map((q, ri) => q?.p ?? line[ri]), prof.map((q, ri) => q?.yy ?? nat[ri]), hill, prof.map((q) => q?.flat ?? []));
  // Limitatore di pendenza longitudinale reale + raccordo verticale morbido dopo sideBySide:
  // elimina i muri al 40-89% ai bordi degli incroci restando aderente al terreno naturale (evita sospesi).
  const MAX_GRADE = 0.18;
  for (const q of prof) {
    if (!q) continue;
    const { s, yy, flat, kin } = q, n = yy.length;
    const grade = (MAX_GRADE: number) => {
      let changed = false;
      for (const dir of [1, -1]) {
        for (let k = 1; k < n; k++) {
          const i = dir > 0 ? k : n - 1 - k, j = i - dir;
          const ds = Math.abs(s[i] - s[j]);
          if (ds < 1e-4) continue;
          const lim = MAX_GRADE * ds * kin[Math.max(i, j)], diff = yy[i] - yy[j];
          if (Math.abs(diff) <= lim + 1e-4) continue;
          const target = Math.sign(diff) * lim;
          if (!flat[i] && !flat[j]) {
            const half = (diff - target) * 0.5;
            yy[i] = Math.max(0, yy[i] - half);
            yy[j] = Math.max(0, yy[j] + half);
            changed = true;
          } else if (!flat[i]) {
            yy[i] = Math.max(0, yy[j] + target);
            changed = true;
          } else if (!flat[j]) {
            yy[j] = Math.max(0, yy[i] - target);
            changed = true;
          }
        }
      }
      return changed;
    };
    for (let pass = 0; pass < 24 && grade(MAX_GRADE); pass++);
    // Raccordo verticale dolce (2 passi) sui punti fuori dagli altipiani: elimina i "trampolini" senza scostare dal DEM.
    for (let pass = 0; pass < 2; pass++) {
      const next = yy.slice();
      for (let i = 1; i < n - 1; i++) {
        if (flat[i]) continue;
        const d0 = Math.max(0.1, s[i] - s[i - 1]), d1 = Math.max(0.1, s[i + 1] - s[i]);
        const interp = (yy[i - 1] * d1 + yy[i + 1] * d0) / (d0 + d1);
        next[i] = Math.max(0, yy[i] * 0.55 + interp * 0.45);
      }
      for (let i = 0; i < n; i++) yy[i] = next[i];
    }
    // Raccordo verticale con raggio minimo R_V (ticket 30): la pendenza cambia al più di 1/R_V per metro, sui dossi e
    // nelle conche. Prima, ai bordi degli altipiani e nei tratti ripidi, saltava fino a 20 punti % in 4 m (urti oltre
    // 8 g a 70 km/h) e su alcuni dossi l'auto si staccava già a 89 km/h. Sui dossi ora si stacca oltre √(g·R_V).
    // Si spostano solo i punti fuori dagli altipiani, ciascuno al più quanto serve a stare nel limite; sul bordo di un
    // altipiano (punto fermo) si sposta il vicino libero. A ogni passata prima la pendenza massima (da solo, il raccordo
    // all'incrocio con Via Sant'Anna portava la SP31 al 31%). Dove una strada ripida entra in un incrocio piatto R_V non
    // ci sta (Sant'Anna, 3313,-2336: 13-21% da tutti e due i lati): lì si stringe a 60 e poi a 25 m, sempre meglio dello
    // spigolo su un punto solo. ponytail: incroci inclinati se ne restano troppi (servono bocche con pendenza trasversale).
    for (const R of [R_V, 60, 25]) for (let pass = 0; pass < 600; pass++) {
      let worst = grade(MAX_GRADE) ? 1 : 0;
      for (let i = 1; i < n - 1; i++) {
        const d0 = s[i] - s[i - 1], d1 = s[i + 1] - s[i];
        if (d0 < 0.05 || d1 < 0.05) continue;
        const interp = (yy[i - 1] * d1 + yy[i + 1] * d0) / (d0 + d1), k = (2 * (interp - yy[i])) / (d0 * d1); // y''
        if (Math.abs(k) <= 1 / R) continue;
        const fix = interp - yy[i] - (Math.sign(k) * d0 * d1) / (2 * R); // di quanto è da spostare yy[i] (o −interp)
        if (!flat[i]) yy[i] = Math.max(0, yy[i] + fix);
        else if (!flat[i + 1] && flat[i - 1]) yy[i + 1] = Math.max(0, yy[i + 1] - (fix * (d0 + d1)) / d0);
        else if (!flat[i - 1] && flat[i + 1]) yy[i - 1] = Math.max(0, yy[i - 1] - (fix * (d0 + d1)) / d1);
        else continue;
        worst = Math.max(worst, Math.abs(k) - 1 / R);
      }
      if (worst < 1e-5) break;
    }
  }
  return prof;
  };
  let prof = build();
  // Secondo giro (ticket 33): la pendenza del piano dalle strade finite, appena fuori dall'altipiano (tra r + 6 e
  // r + 20 m dal nodo), così la strada entra nell'incrocio senza cambiare pendenza. Il rilievo naturale dava l'8-10% a
  // Sant'Anna sud, dove la SP31 sale al 18%.
  const exits = new Map<string, number[][]>(); // [ux, uz, pendenza] per gruppo
  occ.forEach((list, ri) => { const q = prof[ri]; if (q) for (const o of list) {
    const [nx, nz] = o.k.split(',').map(Number), i0 = q.p.findIndex(([x, z]) => x === nx && z === nz);
    if (i0 < 0) continue;
    for (const sg of [1, -1]) {
      const d = (i: number) => Math.hypot(q.p[i][0] - nx, q.p[i][1] - nz);
      let a = i0; while (a >= 0 && a < q.p.length && d(a) < o.r + 6) a += sg;
      let b = a; while (b >= 0 && b < q.p.length && d(b) < o.r + 20) b += sg;
      if (a < 0 || a >= q.p.length || b < 0 || b >= q.p.length || a === b) continue;
      const l = Math.hypot(q.p[b][0] - q.p[a][0], q.p[b][1] - q.p[a][1]), u = Math.hypot(q.p[a][0] - nx, q.p[a][1] - nz);
      const c = find(o.k);
      exits.set(c, [...(exits.get(c) ?? []), [(q.p[a][0] - nx) / u, (q.p[a][1] - nz) / u, (q.yy[b] - q.yy[a]) / Math.abs(q.s[b] - q.s[a] || l)]]);
    }
  } });
  planes((ms) => { // minimi quadrati su G·u = pendenza di ogni uscita (ridge piccolo per le strade allineate)
    let a = 0.05, b = 0, d = 0.05, ex = 0, ez = 0, m = 0;
    for (const c of ms) for (const [ux, uz, g] of exits.get(c) ?? []) { a += ux * ux; b += ux * uz; d += uz * uz; ex += ux * g; ez += uz * g; m++; }
    if (!m) return null;
    const det = a * d - b * b;
    return [(ex * d - ez * b) / det, (ez * a - ex * b) / det];
  });
  prof = build();
  const lines: P3[][] = roads.map((r, ri) => {
    const q = prof[ri];
    if (!q) return r.pts.map(([x, z]): P3 => [x, z, 0]);
    const { p, s, yy, cuts } = q;
    // Stazioni: incroci, estremi e bordi degli altipiani sempre; in mezzo la corda più lunga (≤ 20 m) che resta entro
    // 10 cm dalla linea in pianta e 2 cm in quota.
    const must = p.map((q, i) => i === 0 || i === p.length - 1 || node(q).n > 1 || cuts.some((c) => Math.abs(c - s[i]) < 1e-6));
    const keep = [0];
    for (let a = 0; a < p.length - 1;) {
      let b = a + 1;
      while (b + 1 < p.length && !must[b] && s[b + 1] - s[a] <= 20 && chordOk(p, yy, s, a, b + 1)) b++;
      keep.push(b); a = b;
    }
    return keep.map((i): P3 => [p[i][0], p[i][1], yy[i]]);
  });
  return { lines, hill };
}

function chordOk(p: Pt[], y: number[], s: number[], a: number, b: number) {
  const dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], l = Math.hypot(dx, dz) || 1;
  for (let k = a + 1; k < b; k++) {
    if (Math.abs((p[k][0] - p[a][0]) * dz - (p[k][1] - p[a][1]) * dx) / l > 0.04) return false;
    if (Math.abs(y[k] - (y[a] + (y[b] - y[a]) * (s[k] - s[a]) / (s[b] - s[a]))) > 0.02) return false;
  }
  return true;
}

// La strada o la sua fascia (carreggiata + marciapiede + 6 m) passa sul rilievo?
function touchesRelief(r: Road, Hn: Hfn) {
  const o = r.w / 2 + SIDE + 6;
  for (let i = 0; i < r.pts.length; i++) {
    const a = r.pts[Math.max(0, i - 1)], b = r.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = l ? -(b[1] - a[1]) / l : 0, nz = l ? (b[0] - a[0]) / l : 0;
    for (let s = 0; s <= l; s += 5) {
      const x = a[0] + (l ? (b[0] - a[0]) * s / l : 0), z = a[1] + (l ? (b[1] - a[1]) * s / l : 0);
      if (Hn(x, z) > 0 || Hn(x + nx * o, z + nz * o) > 0 || Hn(x - nx * o, z - nz * o) > 0) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------------
// Scarpate. Una sezione parte da un punto del bordo esterno di una strada (o di un angolo d'incrocio) e va verso
// l'esterno lungo n: [bordo, piede della scarpata, metà raccordo, fine raccordo], fermandosi se entra in un'altra
// strada. Le sezioni vicine formano una striscia.

/** Bordo esterno: punto (con la quota della superficie dura lì), direzione verso l'esterno, chi lo possiede. */
export type Edge = { o: P3; n: Pt };
export type Chain = { pts: Edge[]; own: number[] }; // own: proprietari della superficie dura da non considerare ostacolo

const C_CUT = new THREE.Color('#6e624f'), C_FILL = new THREE.Color('#77784c'), C_WALL = new THREE.Color('#8f877a'); // muro: pietra

/** hard: superficie dura più alta in (x, z) escludendo i proprietari dati (null se fuori). seg: segmenti 3D delle
 *  strade in salita con mezza larghezza dura, per i coni di scavo e riporto. */
export function embankments(chains: Chain[], hard: (x: number, z: number, skip: number[], eps?: number) => number | null,
  segs: [number, number, number, number, number, number, number][], Hn: Hfn, colorAt: (x: number, z: number, c: THREE.Color) => THREE.Color,
  walled: (x: number, z: number) => boolean = () => false) {
  // Ticket 50: nell'abitato le scarpate sono muri di sostegno: coni a 8:1 e raccordo corto (stesso algoritmo, quindi
  // stessa copertura). Il colore a pietra viene dalla regola dei 2:1 qui sotto. Fra due vie a quote diverse: muro sotto
  // quella alta, ripiano, muro sopra quella bassa (dove ci sono le case).
  // In scavo il muro arriva a WCAP m, poi pendio 1:2: nel borgo di Erice il terreno del modello sta ~9 m sopra le vie
  // (comprende le case) e fra due vicoli restava un cumulo.
  // Il muro cresce con continuità col dislivello (w: 0 sotto 1 m, 1 oltre 3 m): i muri bassi restano i pendii di prima
  // (agli angoli frastagliati delle bocche d'incrocio i muri bassi facevano denti di sega) e non c'è una soglia a scatto.
  const WALL = 8, WCAP = 3;
  const wOf = (x: number, z: number, drop: number) => (walled(x, z) ? THREE.MathUtils.smoothstep(drop, 1, 3) : 0);
  const fall = (w: number, d: number) => d * ((1 - w) / FILL + w * WALL); // discesa del cono di riporto a distanza d
  const rise = (w: number, d: number) => (1 - w) * d / CUT + w * Math.min(d * WALL, WCAP + d * 0.5); // salita del cono di scavo
  const SG = 25, grid = new Map<number, number[]>(), gk = (x: number, z: number) => (x + 4096) * 8192 + z + 4096;
  segs.forEach((g, i) => {
    for (let x = Math.floor((Math.min(g[0], g[3]) - REACH) / SG); x <= Math.floor((Math.max(g[0], g[3]) + REACH) / SG); x++)
      for (let z = Math.floor((Math.min(g[1], g[4]) - REACH) / SG); z <= Math.floor((Math.max(g[1], g[4]) + REACH) / SG); z++) {
        const k = gk(x, z); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
      }
  });
  /** Il terreno modellato dalle strade: il naturale stretto tra i coni di riporto (sotto) e di scavo (sopra) di tutti
   *  i tratti di strada entro REACH. Se due strade si contraddicono, a metà. */
  const ground = (x: number, z: number) => {
    let lo = -Infinity, hi = Infinity;
    const h = Hn(x, z), wl = walled(x, z);
    for (const i of grid.get(gk(Math.floor(x / SG), Math.floor(z / SG))) ?? []) {
      const [ax, az, ay, bx, bz, by, e] = segs[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d > REACH) continue;
      const y = ay + (by - ay) * t, dd = Math.max(0, d - e);
      const w = wl ? THREE.MathUtils.smoothstep(Math.abs(h - y), 1, 3) : 0;
      lo = Math.max(lo, y - fall(w, dd)); hi = Math.min(hi, y + rise(w, dd));
    }
    return lo <= hi ? Math.min(hi, Math.max(lo, h)) : (lo + hi) / 2;
  };

  const pos: number[] = [], col: number[] = [], outer: number[] = [], rail: number[] = [], railCol: number[] = [];
  type V = [number, number, number, number, number, number, number, number]; // x, z, quota, colore, in piano, bordo esterno
  type Sec = { t: number[]; p: V[]; rail: boolean };
  // Una sezione: fino a dove arriva (ostacolo o fine raccordo) e i suoi punti.
  const section = (E: Edge, own: number[], lim: number): Sec | null => {
    const [ox, oz, oy] = E.o, [nx, nz] = E.n;
    const at = (t: number): Pt => [ox + nx * t, oz + nz * t];
    // piede: dove il cono dal bordo incontra il terreno naturale
    const h1 = Hn(...at(1)), cut = h1 > oy, w = wOf(ox, oz, Math.abs(h1 - oy)), feather = FEATHER + (4 - FEATHER) * w, dt = w > 0 ? 0.25 : 1;
    let toe = SLOPE_MAX;
    for (let t = dt; t <= SLOPE_MAX; t += dt) { const g = Hn(...at(t)), ys = oy + (cut ? rise(w, t) : -fall(w, t)); if (cut ? ys >= g : ys <= g) { toe = t; break; } }
    let end = Math.min(lim, toe + feather), stop = false;
    // primo punto dentro un'altra superficie dura: lì la scarpata finisce, sul suo bordo
    // (dentro di 5 cm almeno: una sezione che sfiora il bordo di un'altra strada passa; poi il bordo esatto)
    for (let t = 0.5; t <= end; t += 0.5) if (hard(...at(t), own, 0.05) !== null) {
      let a = t - 0.5, b = t;
      for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (hard(...at(m), own, 0.05) !== null) b = m; else a = m; }
      a = Math.max(0, b - 0.1);
      for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (hard(...at(m), own) !== null) b = m; else a = m; }
      end = b; stop = true; break;
    }
    // Niente spazio per la scarpata (ticket 37): un'altra strada subito accanto a un'altra quota (rampe parallele dei
    // tornanti), o le sezioni accanto che si incrociano subito (lato interno dei tornanti). Invece del vuoto sotto il
    // bordo, un muro di sostegno fino alla quota dell'altra strada o del terreno.
    if (end < 0.05) end = 0.05;
    // a muro il piede può stare a 25 cm; ma se un'altra strada è a meno di 4 m, dritto fino a lei (niente fosso fino al
    // terreno fra le due: con i muri le sezioni accanto facevano denti di sega)
    const ts = stop && w > 0.5 && end < 4 ? [] : [0, ...(cut && w > 0.5 ? [WCAP / WALL, WCAP / WALL + 0.1] : []), toe > 8 ? toe / 2 : 0, toe, toe + feather].filter((t) => t > dt * 0.4 && t < end - dt * 0.4).sort((a, b) => a - b).filter((t, i, a) => !i || t > a[i - 1] + 0.05);
    const t = [0, ...ts, end], p = t.map((tt, i): V => {
      const [x, z] = at(tt);
      const y = i === 0 ? oy : i === t.length - 1 && stop ? hard(x, z, own) ?? ground(x, z) : ground(x, z);
      // colore del terreno, virato a terra o calcare dove la scarpata scava o riporta; piano: c'è già il suolo
      const h = Hn(x, z), d = y - h;
      colorAt(x, z, c).lerp(d < 0 ? C_CUT : C_FILL, THREE.MathUtils.smoothstep(Math.abs(d), 0.3, 2) * 0.75);
      // muro: più ripido di 2:1; in scavo solo fino alla cima del muro (poi il pendio 1:2 ha il colore del terreno)
      if (i > 0 && Math.abs(y - oy) > 0.3 && Math.abs(y - oy) > 2 * tt && !(cut && w > 0.5 && tt > WCAP / WALL + 0.01)) c.copy(C_WALL);
      return [x, z, y, c.r, c.g, c.b, y <= 0.02 && h <= 0 ? 1 : 0, i === t.length - 1 && !stop ? 1 : 0];
    });
    // parapetto: muro di riporto nell'abitato più alto di 1,5 m, con almeno mezzo metro prima di un'altra strada
    const rail = !cut && w > 0.5 && end > 0.5 && oy - Math.min(...p.map((v) => v[2])) > 1.5;
    return { t, p, rail };
  };
  const c = new THREE.Color();
  const tri = (a: V, b: V, d: V) => {
    if (a[6] && b[6] && d[6]) return; // piano: c'è il suolo
    const up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0; // girato verso l'alto
    for (const v of up ? [a, b, d] : [a, d, b]) { if (v[7]) outer.push(pos.length); pos.push(v[0], v[2], v[1]); col.push(v[3], v[4], v[5]); }
  };
  // Striscia tra due sezioni: si avanza sul lato con il prossimo punto più vicino al bordo.
  const strip = (A: Sec, B: Sec) => {
    const out: V[][] = [];
    let i = 0, j = 0;
    while (i < A.p.length - 1 || j < B.p.length - 1) {
      if (j >= B.p.length - 1 || (i < A.p.length - 1 && A.t[i + 1] <= B.t[j + 1])) { out.push([A.p[i], A.p[i + 1], B.p[j]]); i++; }
      else { out.push([A.p[i], B.p[j + 1], B.p[j]]); j++; }
    }
    return out;
  };
  // Fin dove può arrivare ogni sezione: prima di incrociare quella accanto (lato interno delle curve). Una sezione
  // condivisa da due catene (bocca di un incrocio: tratto e angolo) è una sola, con il limite più stretto.
  const limOf = new Map<Edge, number>(), secOf = new Map<Edge, Sec | null>();
  for (const ch of chains) {
    const E = ch.pts;
    for (const e of E) if (!limOf.has(e)) limOf.set(e, REACH);
    for (let k = 0; k + 1 < E.length; k++) {
      const a = E[k], b = E[k + 1], den = a.n[0] * b.n[1] - a.n[1] * b.n[0];
      if (Math.abs(den) < 1e-6) continue;
      const wx = b.o[0] - a.o[0], wz = b.o[1] - a.o[1], ta = (wx * b.n[1] - wz * b.n[0]) / den, tb = (wx * a.n[1] - wz * a.n[0]) / den;
      if (ta > 0 && tb > 0) { limOf.set(a, Math.min(limOf.get(a)!, ta * 0.9)); limOf.set(b, Math.min(limOf.get(b)!, tb * 0.9)); }
    }
  }
  for (const ch of chains) {
    let prev: Sec | null = null, prevE: Edge | null = null;
    for (const e of ch.pts) {
      if (!secOf.has(e)) secOf.set(e, section(e, ch.own, limOf.get(e)!));
      const S = secOf.get(e)!;
      if (S && prev && prevE) refine(prevE, prev, limOf.get(prevE)!, e, S, limOf.get(e)!, ch.own, 0);
      if (S?.rail && prev?.rail && prevE) parapet(prevE, e);
      prev = S; prevE = S ? e : null;
    }
  }
  /** Parapetto in pietra in cima al muro di riporto (ticket 50): alto 1 m, largo 30 cm, fondato 3,2 m sotto il bordo
   *  (dentro il muro 8:1 e la strada). Fuori da pos: la verifica della rete non lo conta come scarpata. */
  function parapet(A: Edge, B: Edge) {
    const c = (E: Edge, off: number, dy: number) => [E.o[0] + E.n[0] * off, E.o[2] + dy, E.o[1] + E.n[1] * off];
    const [ai0, ai1, ao1, ao0] = [c(A, 0, -3.2), c(A, 0, 1), c(A, 0.3, 1), c(A, 0.3, -3.2)];
    const [bi0, bi1, bo1, bo0] = [c(B, 0, -3.2), c(B, 0, 1), c(B, 0.3, 1), c(B, 0.3, -3.2)];
    for (const [a, b, d, e] of [[ai0, bi0, bi1, ai1], [ai1, bi1, bo1, ao1], [ao1, bo1, bo0, ao0], [ai0, ai1, ao1, ao0], [bi0, bi1, bo1, bo0]])
      for (const v of [a, b, d, a, d, e]) { rail.push(v[0], v[1], v[2]); railCol.push(C_WALL.r, C_WALL.g, C_WALL.b); }
  }
  // Dove due sezioni accanto finiscono a distanze molto diverse (un'altra strada di traverso), se ne aggiungono in mezzo.
  function refine(EA: Edge, A: Sec, la: number, EB: Edge, B: Sec, lb: number, own: number[], depth: number) {
    const ea = A.t[A.t.length - 1], eb = B.t[B.t.length - 1];
    const gap = Math.hypot(EA.o[0] - EB.o[0], EA.o[1] - EB.o[1]);
    if (depth < 5 && Math.abs(ea - eb) > 2 && gap > 0.4) {
      const n0 = EA.n[0] + EB.n[0], n1 = EA.n[1] + EB.n[1], l = Math.hypot(n0, n1);
      if (l > 1e-6) {
        const EM: Edge = { o: [(EA.o[0] + EB.o[0]) / 2, (EA.o[1] + EB.o[1]) / 2, (EA.o[2] + EB.o[2]) / 2], n: [n0 / l, n1 / l] };
        const lm = Math.min(la, lb), M = section(EM, own, lm);
        if (M) { refine(EA, A, la, EM, M, lm, own, depth + 1); refine(EM, M, lm, EB, B, lb, own, depth + 1); return; }
      }
    }
    for (const t of strip(A, B)) tri(t[0], t[1], t[2]);
  }
  return { outer, pos: Float32Array.from(pos), col: Float32Array.from(col), ground, rail: Float32Array.from(rail), railCol: Float32Array.from(railCol) };
}

const arc = (p: Pt[]) => p.reduce<number[]>((s, q, i) => (s.push(i ? s[i - 1] + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), s), []);
function resample(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k < n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    out.push([bx, bz]); // il vertice originale esatto: gli incroci si riconoscono dalle coordinate
  }
  return out;
}

/** Quota nel triangolo t (coordinate baricentriche sul piano x-z), null se il punto è fuori. */
export function baryY(v: ArrayLike<number>, t: number, x: number, z: number, eps = -1e-6): number | null {
  const ax = v[t], az = v[t + 2], bx = v[t + 3], bz = v[t + 5], cx = v[t + 6], cz = v[t + 8];
  if ((x < ax && x < bx && x < cx) || (x > ax && x > bx && x > cx) || (z < az && z < bz && z < cz) || (z > az && z > bz && z > cz)) return null; // fuori dal riquadro
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-9) return null;
  const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
  // eps > 0: dentro di almeno eps metri da ogni lato (distanza = l × doppia area / lato)
  const ok = eps > 0
    ? l1 * Math.abs(d) >= eps * Math.hypot(bx - cx, bz - cz) && l2 * Math.abs(d) >= eps * Math.hypot(cx - ax, cz - az) && l3 * Math.abs(d) >= eps * Math.hypot(ax - bx, az - bz)
    : l1 >= eps && l2 >= eps && l3 >= eps;
  return ok ? l1 * v[t + 1] + l2 * v[t + 4] + l3 * v[t + 7] : null;
}

/** Ricerca della superficie più alta tra molti triangoli (x,y,z ×3), con celle da 10 m. owner[t/9]: proprietario. */
export function triIndex(tris: ArrayLike<number>, owner?: ArrayLike<number>) {
  const CELL = 10, grid = new Map<number, number[]>(), gk = (x: number, z: number) => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096;
  for (let t = 0; t < tris.length; t += 9) {
    const x0 = Math.min(tris[t], tris[t + 3], tris[t + 6]), x1 = Math.max(tris[t], tris[t + 3], tris[t + 6]);
    const z0 = Math.min(tris[t + 2], tris[t + 5], tris[t + 8]), z1 = Math.max(tris[t + 2], tris[t + 5], tris[t + 8]);
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
      const k = (x + 4096) * 8192 + z + 4096; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t);
    }
  }
  return {
    /** quota più alta in (x, z), null se nessun triangolo; skip: proprietari da ignorare */
    top(x: number, z: number, skip?: number[], eps?: number) {
      let best: number | null = null;
      for (const t of grid.get(gk(x, z)) ?? []) {
        if (skip?.length && owner && skip.includes(owner[t / 9])) continue;
        const y = baryY(tris, t, x, z, eps);
        if (y !== null && (best === null || y > best)) best = y;
      }
      return best;
    },
    /** tutti i triangoli che coprono (x, z): [quota, indice] */
    all(x: number, z: number) {
      const out: [number, number][] = [];
      for (const t of grid.get(gk(x, z)) ?? []) { const y = baryY(tris, t, x, z); if (y !== null) out.push([y, t]); }
      return out;
    },
  };
}

/** Muri a piombo sotto i bordi liberi della salita (ticket 50). Il terreno a maglie di 10 m, per stare sotto l'asfalto e
 *  le scarpate, scende anche nei cunei che nessuna superficie copre (bocche d'incrocio inclinate, angoli saltati perché
 *  lì c'è un'altra strada): da lì si vedeva il bordo sospeso, fino a 10 m. Dove a 2 cm fuori da un bordo libero non c'è
 *  niente entro 30 cm (la stessa regola della verifica della rete), un muro fino a 15 cm dentro il terreno; tutte e
 *  due le facce, perché ci si può arrivare contro anche dal basso.
 *  hard: triangoli duri della salita (cat: il loro tipo, la vernice non conta), soft: le scarpate, H: il terreno finale. */
export function skirts(hard: ArrayLike<number>, cat: ArrayLike<number>, soft: ArrayLike<number>, H: (x: number, z: number) => number, paint: number) {
  const tris: number[] = [];
  for (let t = 0; t < cat.length; t++) if (cat[t] !== paint) for (let k = 0; k < 9; k++) tris.push(hard[t * 9 + k]);
  for (let i = 0; i < soft.length; i++) tris.push(soft[i]);
  const idx = triIndex(tris), q = (v: number) => Math.round(v * 1000), count = new Map<string, number>();
  const vk = (t: number, i: number) => `${q(tris[t + i * 3])},${q(tris[t + i * 3 + 1])},${q(tris[t + i * 3 + 2])}`;
  const ek = (t: number, i: number) => { const a = vk(t, i), b = vk(t, (i + 1) % 3); return a < b ? a + '|' + b : b + '|' + a; };
  for (let t = 0; t < tris.length; t += 9) for (let i = 0; i < 3; i++) count.set(ek(t, i), (count.get(ek(t, i)) ?? 0) + 1);
  const pos: number[] = [], col: number[] = [];
  for (let t = 0; t < tris.length; t += 9) {
    const v = [0, 1, 2].map((i) => [tris[t + i * 3], tris[t + i * 3 + 1], tris[t + i * 3 + 2]]);
    const [a, b, c] = v, ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(ny) < 0.3 * Math.hypot(nx, ny, nz)) continue; // pareti: la verifica non le guarda
    for (let i = 0; i < 3; i++) {
      if (count.get(ek(t, i))! > 1) continue;
      const p = v[i], r = v[(i + 1) % 3], o = v[(i + 2) % 3], dx = r[0] - p[0], dz = r[2] - p[2], l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      let ox = -dz / l, oz = dx / l;
      if ((o[0] - p[0]) * ox + (o[2] - p[2]) * oz > 0) { ox = -ox; oz = -oz; }
      const hangs = [0.1, 0.5, 0.9].some((f) => {
        const x = p[0] + dx * f + ox * 0.02, z = p[2] + dz * f + oz * 0.02, y = p[1] + (r[1] - p[1]) * f;
        return Math.max(H(x, z), idx.top(x, z) ?? -Infinity) < y - 0.3;
      });
      if (!hangs) continue;
      const pb = [p[0], Math.min(p[1], H(p[0], p[2]) - 0.15), p[2]], rb = [r[0], Math.min(r[1], H(r[0], r[2]) - 0.15), r[2]];
      for (const T of [[p, r, rb], [p, rb, pb], [p, rb, r], [p, pb, rb]]) for (const w of T) { pos.push(w[0], w[1], w[2]); col.push(C_WALL.r, C_WALL.g, C_WALL.b); }
    }
  }
  return { pos, col };
}
