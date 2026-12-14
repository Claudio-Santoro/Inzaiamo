// Strade da OSM in 3D: carreggiate, incroci, marciapiedi con cordolo, banchine, mezzeria, strisce pedonali, e dove
// mettere l'arredo (lampioni sui marciapiedi, auto parcheggiate lungo le strade di quartiere).
// Ogni strada arriva con la sua linea 3D (roadnet.ts) e viene spezzata agli incroci e accorciata di un raggio libero:
// lì finiscono carreggiata, marciapiedi e mezzeria, e l'incrocio diventa un poligono a sé (guscio convesso delle
// bocche, sul piano dell'incrocio), con il marciapiede sugli angoli. Tutto quello che sta accanto a una strada
// prende la quota dalla sua linea: la sezione è piana in traverso, tranne vicino a un incrocio inclinato (ticket 33),
// dove alla bocca ha la pendenza trasversale del piano e torna piana in XF metri.
// Sulle strade in salita (hill) i pezzi vanno in un builder a parte (con fisica) e i bordi esterni diventano le
// catene da cui partono le scarpate (roadnet.ts, embankments).
import * as THREE from 'three/webgpu';
import { SIDE, sideWidth, roadWidth, junctionRadius, type P3, type Chain, type Edge } from './roadnet';

type Pt = [number, number];
type Road = { name: string; w: number; pts: P3[]; alley?: 1; surf?: 'p' | 'c' }; // alley: vicolo senza marciapiedi

const KERB = 0.15; // altezza del cordolo
const ROAD_Y = 0.03, PAINT_Y = 0.05, SHOULDER_Y = 0.01; // banchina: 2 cm sotto l'asfalto, mai sotto il suolo
const DASH = 3, GAP = 6; // mezzeria
const XF = 15; // metri in cui la pendenza trasversale della bocca di un incrocio inclinato torna a zero (ticket 33)
const rgb = (hex: string) => new THREE.Color(hex).toArray() as RGB;
export const ROAD_COLOR = '#524f4b'; // grigio caldo: sotto il cielo un grigio freddo vira al blu
// Ticket 32: pietra più calda e meno chiara (sotto il sole la pietra chiara bruciava in bianco-azzurro). Basolato e
// selciato restano poco saturi (croma lineare < 0,06): ground.ts li riconosce dal colore.
const C_ROAD = rgb(ROAD_COLOR), C_BASOLATO = rgb('#8d8a82'), C_ERICE_PAVE = rgb('#89847b');
const C_WALK = rgb('#a99f90'), C_MEDIAN = rgb('#6b6a45'), C_KERB = rgb('#c8c1b3'), C_PAINT = rgb('#ecebe6'), C_SHOULDER = rgb('#8c8577');
/** Tipi di triangolo (per la verifica della rete). */
export const CAT = { road: 1, junction: 2, walk: 3, kerb: 4, shoulder: 5, paint: 6 } as const;

// Classifica la pavimentazione reale per strada (0 = asfalto, 1 = basolato centro storico, 2 = acciottolato Erice).
const ASPHALT_PERIMETER = /Lungomare|Dante Alighieri|Ammiraglio Staiti|Regina Elena|XXX Gennaio|Vittorio Emanuele.*Piazza|Piazza Vittorio Emanuele|Regina Margherita|Fardella/i;
/** Viali alberati: spartitraffico in aiuola con Washingtonia fitte su Corso Mattarella (video dell'utente del 2026-12-08,
 *  ticket 35) e ficus a chioma tonda su Via Fardella (foto Commons 2013-2016 e OSM, ticket 71). */
export const VIALI_ALBERATI = /Giovanbattista Fardella|Piersanti Mattarella/;
const VIALI_A_FICUS = /Giovanbattista Fardella/;
/** Marciapiede nord con i platani (Corso Mattarella) e con la siepe potata lungo il cordolo (Via Manzoni): video, ticket 35. */
const PLATANI = /Corso Piersanti Mattarella/, SIEPI = /Via Alessandro Manzoni/;
const HISTORIC_PAVED = /Corso Vittorio Emanuele|Via Torrearsa|Via Giuseppe Garibaldi|Mercato del Pesce|Saturno|San Francesco|Badiella|Botteghelle|Cassaretto|Via Cuba|Via Tintori|Via Judica/i;
function roadSurface(r: Road, isBare: boolean): 0 | 1 | 2 {
  if (isBare || !r.pts.length) return 0;
  const m = r.pts[Math.floor(r.pts.length / 2)];
  const [mx, mz, my] = m;
  // Borgo medievale di Erice: tutto selciato/acciottolato dentro le mura (tranne SP31 che è `bare`).
  if (r.surf === 'c' || (mx > 4750 && my > 580)) return 2;
  if (ASPHALT_PERIMETER.test(r.name)) return 0;
  // Centro storico di Trapani: tag OSM `surface=paving_stones|sett` oppure vie del nucleo storico.
  if (r.surf === 'p' || (mx < -1020 && (HISTORIC_PAVED.test(r.name) || (mz > 95 && mz < 525)))) return 1;
  return 0;
}

/** builtUp(p): c'è un abitato attorno? Fuori niente marciapiedi, lampioni né sosta; bare(id): strada sempre senza
 *  (le provinciali che salgono a Erice); hill[id]: strada in salita. */
export function streetDetails(roads: Road[], hill: boolean[] = [], builtUp: (p: Pt) => boolean = () => true, bare: (id: number) => boolean = () => false) {
  // Pavimentazione per strada (0 = asfalto, 1 = basolato centro storico, 2 = acciottolato Erice).
  const roadSurf: (0 | 1 | 2)[] = roads.map((r, id) => roadSurface(r, bare(id)));
  const surfColor = (s: 0 | 1 | 2) => (s === 1 ? C_BASOLATO : s === 2 ? C_ERICE_PAVE : C_ROAD);

  // Incroci: nodi toccati da due o più strade. Raggio libero = carreggiata più larga + marciapiede.
  const use = new Map<string, { n: number; hw: number }>(), nk = (p: P3 | Pt) => p[0] + ',' + p[1];
  for (const r of roads) {
    const rw = roadWidth(r);
    for (const p of r.pts) {
      const u = use.get(nk(p)) ?? { n: 0, hw: 0 };
      u.n++; u.hw = Math.max(u.hw, rw / 2);
      use.set(nk(p), u);
    }
  }
  const node = (p: P3) => use.get(nk(p))!;
  const radius = (p: P3) => (node(p).n > 1 ? junctionRadius(node(p).hw) : 0);

  // Tratti tra un incrocio e l'altro.
  const edges: { id: number; w: number; pts: P3[]; s0: number }[] = [];
  const alley = (id: number) => !!roads[id].alley;
  roads.forEach((r, id) => {
    const rw = roadWidth(r);
    let a = 0, s0 = 0;
    for (let i = 1; i < r.pts.length; i++) if (i === r.pts.length - 1 || node(r.pts[i]).n > 1) {
      const pts = r.pts.slice(a, i + 1);
      edges.push({ id, w: rw, pts, s0 }); a = i; s0 += length(pts);
    }
  });
  const E = edges.length; // proprietari: tratto = indice, incrocio = E + indice

  // Pendenza del piano di ogni incrocio (ticket 33; in salita gli incroci sono inclinati, roadnet.ts), dalle quote delle
  // bocche, che stanno sul piano: due strade non allineate la danno esatta, strade allineate solo lungo di loro.
  const tilt = new Map<string, Pt>(), acc = new Map<string, number[]>();
  for (const e of edges) {
    const L = length(e.pts);
    for (const pts of [e.pts, [...e.pts].reverse()]) {
      const j = pts[0];
      if (node(j).n < 2) continue;
      const d = Math.min(radius(j), L), c = cut(pts, d, d)[0], dx = c[0] - j[0], dz = c[1] - j[1], dy = c[2] - j[2], t = acc.get(nk(j)) ?? [0, 0, 0, 0, 0];
      t[0] += dx * dx; t[1] += dx * dz; t[2] += dz * dz; t[3] += dx * dy; t[4] += dz * dy; acc.set(nk(j), t);
    }
  }
  for (const [k, [a, b, d, ex, ez]] of acc) {
    if (!ex && !ez) continue;
    const det = a * d - b * b;
    if (det > 0.05 * ((a + d) / 2) ** 2) { tilt.set(k, [(ex * d - ez * b) / det, (ez * a - ex * b) / det]); continue; }
    const th = 0.5 * Math.atan2(2 * b, a - d), ux = Math.cos(th), uz = Math.sin(th), pp = ux * ux * a + 2 * ux * uz * b + uz * uz * d;
    if (pp > 1e-6) { const g = (ux * ex + uz * ez) / pp; tilt.set(k, [g * ux, g * uz]); }
  }
  /** Quota sul piano dell'incrocio k nel punto (x, z), partendo da un punto del piano. */
  const plane = (k: string, base: P3, x: number, z: number) => { const g = tilt.get(k); return base[2] + (g ? g[0] * (x - base[0]) + g[1] * (z - base[1]) : 0); };
  const xfall = (k: string, n: Pt) => { const g = tilt.get(k); return g ? g[0] * n[0] + g[1] * n[1] : 0; }; // quota per metro lungo n

  const onRoad = ribbonTest(roads), onSide = sideTest(roads, bare);
  const atNode = new Map<string, Set<number>>(); // nodo d'incrocio → strade che vi arrivano
  roads.forEach((r, id) => { for (const p of r.pts) if (node(p).n > 1) { const k = nk(p); if (!atNode.has(k)) atNode.set(k, new Set()); atNode.get(k)!.add(id); } });
  const F = builder(), A = builder(), H = builder(); // dettagli in piano, asfalto in piano, tutto in salita
  // Arredo: [x, z, rotazione attorno a y, quota]. Lampione: braccio (+x locale) verso la strada. Auto: muso (+z locale) lungo la strada.
  const lamps: [number, number, number, number][] = [], parked: [number, number, number, number][] = [], medians: [number, number, number][] = [], planes: Pt[] = [], hedges: [number, number, number, number][] = [];
  const guardSpans: { pts: P3[]; ns: Pt[]; side: number; hw: number; sideW: number }[] = [];
  type End = { p: P3; d: Pt; sn: Pt; src: number; eid: number; side: number; start: boolean; hill: boolean };
  const ends = new Map<string, End[]>(); // per incrocio: gli angoli delle bocche, con la direzione verso il centro
  const chains: Chain[] = [];
  // bordo esterno dei tratti in salita alle bocche (per gli angoli): `${eid},${lato},${inizio}` → sezione e tipo
  const mouth = new Map<string, { e: Edge; walk: boolean }>();
  let src = 0;

  edges.forEach((e, eid) => {
    const hw = e.w / 2, L = length(e.pts), up = !!hill[e.id], B = up ? H : F, BA = up ? H : A;
    for (const fromStart of [true, false]) {
      const pts = fromStart ? e.pts : [...e.pts].reverse(), j = pts[0];
      if (node(j).n < 2) continue;
      const r = radius(j), d = Math.min(r, L);
      const cc = cut(pts, d, Math.min(L, d + 0.5));
      const n = unitNormal(cc[0], cc[cc.length - 1]), c = cut(pts, d, d)[0], dir: Pt = [-n[1], n[0]]; // dir: dalla bocca verso il nodo
      const list = ends.get(nk(j)) ?? [];
      // gli angoli della bocca, e gli stessi spostati fino al nodo: nelle curve strette il nodo sta fuori dal poligono
      // delle sole bocche, e con loro l'asfalto arriva fino allo spigolo esterno
      for (const sg of [1, -1]) {
        const p0 = off(c, n, sg * hw), p: P3 = [p0[0], p0[1], plane(nk(j), c, p0[0], p0[1])], sn: Pt = [n[0] * sg, n[1] * sg], side = (fromStart ? 1 : -1) * sg;
        const pn: Pt = [p[0] + dir[0] * d, p[1] + dir[1] * d];
        list.push({ p, d: dir, sn, src, eid, side, start: fromStart, hill: up }, { p: [pn[0], pn[1], plane(nk(j), c, pn[0], pn[1])], d: dir, sn, src: -1 - src * 2 - (sg > 0 ? 0 : 1), eid: -1, side, start: fromStart, hill: up });
      }
      ends.set(nk(j), list); src++;
      // Strisce pedonali sugli incroci veri (tre o più strade) dell'abitato, sulle strade asfaltate larghe e non troppo corte,
      // e non dove finirebbero sopra un'altra strada (incroci ammucchiati). Niente strisce verniciate sul basolato storico/Erice.
      if (roadSurf[e.id] === 0 && node(j).n >= 3 && !alley(e.id) && L > r + 8 && !bare(e.id) && builtUp([j[0], j[1]])) {
        const z = cut(pts, r - 3, r - 0.5), zm = cut(pts, r - 1.75, r - 1.75)[0];
        if (![-hw + 1, 0, hw - 1].some((o) => onRoad(off(zm, n, o), e.id))) {
          const ez0 = edOf(z), xf = xfall(nk(j), n), ez: Ed = xf ? (i, o) => { const q = ez0(i, o); return [q[0], q[1], q[2] + xf * o]; } : ez0;
          for (let o = -hw + 0.6; o + 0.5 <= hw - 0.4; o += 1) strip(B, ez, z.length, o, o + 0.5, PAINT_Y, C_PAINT, CAT.paint, eid);
          // Linea trasversale di arresto prima delle strisce pedonali; in salita con la pendenza trasversale della bocca,
          // che lì (0,6 m dentro la strada) è quasi tutta quella del piano dell'incrocio (ticket 68).
          if (L > r + 9) {
            const sb = cut(pts, r + 0.4, r + 0.85), sb0 = edOf(sb), xs0 = xf * (1 - 0.6 / XF);
            strip(B, xs0 ? (i, o) => { const q = sb0(i, o); return [q[0], q[1], q[2] + xs0 * o]; } : sb0, sb.length, -hw + 0.35, hw - 0.35, PAINT_Y, C_PAINT, CAT.paint, eid);
          }
        }
      }
    }
  });

  // Poligoni degli incroci (prima dei lati: un lato o un angolo non entra nell'asfalto di un altro incrocio).
  const hulls = new Map<string, End[]>();
  for (const [k, list] of ends) if (list.length >= 8) hulls.set(k, convexHull(list));
  const inHull = hullTest(hulls);

  edges.forEach((e, eid) => {
    const hw = e.w / 2, L = length(e.pts), up = !!hill[e.id], B = up ? H : F, BA = up ? H : A;
    const own = [nk(e.pts[0]), nk(e.pts[e.pts.length - 1])]; // i suoi incroci
    const r0 = radius(e.pts[0]), r1 = radius(e.pts[e.pts.length - 1]);
    if (L < r0 + r1 + 0.01) return; // tratto tutto dentro gli incroci (es. l'attraversamento di uno spartitraffico)
    let trimmed = cut(e.pts, r0, L - r1);
    const tl = L - r0 - r1;
    // ai capi la normale della bocca (la stessa dell'incrocio), non quella della corda fino alla stazione dopo
    const tangent = (c: P3[]) => unitNormal(c[0], c[c.length - 1]);
    const nA = tangent(cut(trimmed, 0, Math.min(0.5, tl))), nB = tangent(cut(trimmed, Math.max(0, tl - 0.5), tl));
    // pendenza trasversale alle bocche (incroci inclinati), che si annulla in XF metri: lì stazioni fitte,
    // perché il quadrilatero torto tra due stazioni si piega sulla diagonale (passo qui sotto)
    const xA = up ? xfall(own[0], nA) : 0, xB = up ? xfall(own[1], nB) : 0;
    const xl = xA && xB && tl < 2 * XF ? tl : Math.min(XF, tl); // tra due bocche inclinate vicine: da una all'altra, lineare
    // Il quadrilatero torto tra due stazioni a d metri si piega al centro di |x|·d·hw / (2·xl): passo per 3 cm di piega,
    // mai sotto 1,5 m (12% di traverso: ~1,7 m come prima). Ticket 68: con l'1-2% degli incroci urbani quasi piani
    // le stazioni ogni 1,5 m raddoppiavano i triangoli della città.
    const xStep = (x: number) => Math.max(1.5, Math.min(xl, (0.06 * xl) / (Math.abs(x) * hw)));
    const dA = xStep(xA), dB = xStep(xB);
    const extra = [...(xA ? Array.from({ length: Math.ceil(xl / dA) }, (_, k) => (k + 1) * dA) : []), ...(xB ? Array.from({ length: Math.ceil(xl / dB) }, (_, k) => tl - (k + 1) * dB) : [])]
      .filter((sv) => sv > 0.3 && sv < tl - 0.3).sort((a, b) => a - b);
    // le stazioni di prima (senza quelle fitte): lampioni e auto in sosta restano dove erano
    const baseAt = arcs(resample(trimmed, up ? 20 : 10));
    if (extra.length) { const out: P3[] = []; let a = 0; for (const sv of [...extra, tl]) { if (sv - a < 0.3 && sv < tl) continue; out.push(...cut(trimmed, a, sv).slice(out.length ? 1 : 0)); a = sv; } trimmed = out; }
    // Stazioni ogni 10 m (più i punti della linea): in salita carreggiata, lati e scarpate hanno le stesse, con le
    // stesse normali, così combaciano.
    const t = resample(trimmed, up ? 20 : 10), ns = normals(t), every = up ? 2 : 4; // lampioni ogni 40 m
    ns[0] = nA; ns[ns.length - 1] = nB;
    const at0 = arcs(t);
    // pezzo di prima di cui il pezzo i contiene il punto medio (-1: nessuno)
    const baseOf = (i: number) => { for (let b = 0; b + 1 < baseAt.length; b++) { const m = (baseAt[b] + baseAt[b + 1]) / 2; if (m >= at0[i] - 1e-6 && m < at0[i + 1] - 1e-6) return b; } return -1; };
    const xs = at0.map((sv) => xA * Math.max(0, 1 - sv / xl) + xB * Math.max(0, 1 - (tl - sv) / xl)); // quota per metro di scostamento
    const surf = roadSurf[e.id], rCol = surfColor(surf);
    const E0 = edOf(t, ns, up ? hw : 0); // tutti i bordi in salita da qui: stessi punti per carreggiata, lati e scarpate
    const E: Ed = xA || xB ? (i, o) => { const q = E0(i, o); return [q[0], q[1], q[2] + xs[i] * o]; } : E0;
    if (up) strip(H, E, t.length, -hw, hw, ROAD_Y, rCol, CAT.road, eid); else strip(A, edOf(trimmed), trimmed.length, -hw, hw, ROAD_Y, rCol, CAT.road, eid); // carreggiata
    if (surf === 0 && e.w >= 6) for (const d of dashes(trimmed, tl)) strip(B, edOf(d), d.length, -0.07, 0.07, PAINT_Y, C_PAINT, CAT.paint, eid);
    if (alley(e.id) && !up) return;

    // Lati: a pezzi di 10 m. Marciapiede nell'abitato; in salita, fuori dall'abitato, banchina; niente dove il pezzo
    // cadrebbe su un'altra strada.
    const sw = sideWidth(bare(e.id));
    for (const s of [1, -1]) {
      // in salita il lato non entra nemmeno nei lati delle altre strade, né in un'altra gamba della stessa (tornanti)
      const st = [0];
      for (let i = 1; i < t.length; i++) st.push(st[i - 1] + Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]));
      const medW: number[] = [];
      const kind = t.slice(1).map((_, i) => {
        const m = mid(t[i], t[i + 1]), nm = mid2(ns[i], ns[i + 1]);
        // accanto alla bocca di un incrocio il lato tocca per forza le strade che vi arrivano (l'angolo lo raccorda):
        // quelle non contano, le altre sì; la loro carreggiata però sì (incroci obliqui con strade larghe, ticket 51)
        const ex = new Set<number>([...(st[i] < 4 && node(e.pts[0]).n > 1 ? atNode.get(nk(e.pts[0]))! : []), ...(st[st.length - 1] - st[i + 1] < 4 && node(e.pts[e.pts.length - 1]).n > 1 ? atNode.get(nk(e.pts[e.pts.length - 1]))! : [])]);
        if ([m, t[i], t[i + 1]].some((p, k) => [0.5, 1.5].some((f) => inHull(off(p, k ? ns[i + k - 1] : nm, s * (hw + f)), own)))) return 0;
        // 3: spartitraffico di un viale alberato (oltre il lato c'è l'altra carreggiata con lo stesso nome), anche dove OSM
        // non ha case; largo quanto lo spazio fra le due carreggiate, al più quanto un marciapiede
        const name = roads[e.id].name, twin = (id: number) => roads[id].name === name;
        if (!up && !bare(e.id) && VIALI_ALBERATI.test(name) && onRoad(off(m, nm, s * (hw + 4)), e.id, twin)) {
          const gap = [sw, 1.75, 1.5, 1.25, 1, 0.75, 0.5].find((f) => [t[i], m, t[i + 1]].every((p) => !onRoad(off(p, nm, s * (hw + f)), e.id, twin)));
          if (gap) { medW[i] = gap; return 3; }
        }
        if (up ? [[t[i], ns[i], st[i]], [m, nm, (st[i] + st[i + 1]) / 2], [t[i + 1], ns[i + 1], st[i + 1]]].some(([p, n, sv]) => [0.5, 1].some((f) => onSide(off(p as P3, n as Pt, s * (hw + sw * f)), e.id, e.s0 + r0 + (sv as number), 0.5, ex) || (ex.size > 0 && onRoad(off(p as P3, n as Pt, s * (hw + sw * f)), e.id))))
          : [[t[i], ns[i]], [m, nm], [t[i + 1], ns[i + 1]]].some(([p, n]) => [0.3, 1, 2].some((f) => onRoad(off(p as P3, n as Pt, s * (hw + f)), e.id)))) return up ? 4 : 0;
        // 1 marciapiede, 2 banchina, 4 (in salita) un'altra strada o l'altra rampa del tornante subito accanto: niente lato,
        // muro di sostegno (roadnet.ts, embankments) e la riga di bordo (ticket 37)
        // vicolo nell'abitato: niente lato, le facciate stanno sul bordo dell'asfalto
        return !bare(e.id) && !alley(e.id) && builtUp([m[0], m[1]]) ? 1 : up && !(alley(e.id) && builtUp([m[0], m[1]])) ? 2 : 0;
      });
      let i0 = -1; // inizio del tratto di marciapiede (o di spartitraffico)
      const flush = (i1: number) => {
        const med = kind[i0] === 3, c = med ? C_MEDIAN : C_WALK, w = med ? Math.min(...medW.slice(i0, i1)) : sw;
        if (i0 >= 0 && i1 > i0) { const run = t.slice(i0, i1 + 1); if (up) sidewalk(B, sub(E, i0), run.length, s * hw, s * (hw + w), eid, c); else { const st = straighten(run); sidewalk(B, edOf(st), st.length, s * hw, s * (hw + w), eid, c); } }
        i0 = -1;
      };
      for (let i = 0; i + 1 < t.length; i++) {
        if (kind[i] !== 1 && kind[i] !== 3) { flush(i); continue; }
        if (i0 >= 0 && kind[i] !== kind[i0]) flush(i);
        const m = mid(t[i], t[i + 1]), nm = mid2(ns[i], ns[i + 1]);
        if (kind[i] === 3) { // spartitraffico: niente lampioni, a metà fra le due carreggiate palme o ficus (vegetation.ts)
          for (const f of [0.25, 0.75]) { // pezzi da ~10 m: un punto ogni ~5 m
            const q = [t[i][0] + (t[i + 1][0] - t[i][0]) * f, t[i][1] + (t[i + 1][1] - t[i][1]) * f];
            medians.push([q[0] + nm[0] * s * (hw + medW[i] * 0.5), q[1] + nm[1] * s * (hw + medW[i] * 0.5), VIALI_A_FICUS.test(roads[e.id].name) ? 1 : 0]);
          }
          if (i0 < 0) i0 = i;
          continue;
        }
        if (!up && s * nm[1] < 0) { // marciapiede verso nord (z = −nord)
          const name = roads[e.id].name, at = (f: number, o: number): Pt => { const q = off([t[i][0] + (t[i + 1][0] - t[i][0]) * f, t[i][1] + (t[i + 1][1] - t[i][1]) * f, 0], nm, s * o); return [q[0], q[1]]; };
          if (PLATANI.test(name)) planes.push(at(0.25, hw + 0.9)); // a un quarto del pezzo: il lampione sta a metà
          if (SIEPI.test(name)) { // aiuola di ~8 m lungo il cordolo, varchi di 2 m
            const [x, z] = at(0.5, hw + 0.75), dx = t[i + 1][0] - t[i][0], dz = t[i + 1][1] - t[i][1];
            hedges.push([x, z, Math.atan2(-dz, dx), Math.hypot(dx, dz) - 2]);
          }
        }
        const bi = extra.length ? baseOf(i) : i; // con le stazioni fitte delle bocche inclinate: il pezzo di prima
        if (bi >= 0 && (bi + (s > 0 ? 0 : every / 2)) % every === 0) { // un lampione ogni 40 m per lato, sfalsati
          const p = off(m, nm, s * (hw + sw - 0.45));
          lamps.push([p[0], p[1], Math.atan2(s * nm[1], -s * nm[0]), p[2] + KERB + ((xs[i] + xs[i + 1]) / 2) * s * (hw + sw - 0.45)]);
        }
        // Auto in sosta sui viali (da 9 m: restano due corsie libere), circa una piazzola su due (pseudo-casuale fisso).
        if (e.w >= 9 && bi >= 0 && ((e.id * 7919 + bi * 104729 + (s > 0 ? 1 : 0) * 15485863) >>> 0) % 100 < 45) {
          const p = off(m, nm, s * (hw - 1.15)), dx = t[i + 1][0] - t[i][0], dz = t[i + 1][1] - t[i][1];
          parked.push([p[0], p[1], Math.atan2(dx, dz) + (s > 0 ? 0 : Math.PI), p[2] + ((xs[i] + xs[i + 1]) / 2) * s * (hw - 1.15)]);
        }
        if (i0 < 0) i0 = i;
      }
      flush(t.length - 1);
      if (!up) continue;
      // Banchine e riga di bordo (e raccolta tratti banchina su provinciali/regionali per i guardrail del ticket 21).
      let gStart = -1;
      const gp = (a: number, b?: number) => t.slice(a, b).map((p, k): P3 => [p[0], p[1], p[2] + xs[a + k] * s * (hw + sw)]);
      for (let i = 0; i + 1 < t.length; i++) {
        if (kind[i] === 4) strip(H, sub(E, i), 2, s * (hw - 0.45), s * (hw - 0.3), PAINT_Y, C_PAINT, CAT.paint, eid);
        if (kind[i] === 2) {
          shoulder(H, sub(E, i), 2, s * hw, s * (hw + sw), eid);
          strip(H, sub(E, i), 2, s * (hw - 0.45), s * (hw - 0.3), PAINT_Y, C_PAINT, CAT.paint, eid);
          if (bare(e.id) && gStart < 0) gStart = i;
        } else if (gStart >= 0) {
          guardSpans.push({ pts: gp(gStart, i + 1), ns: ns.slice(gStart, i + 1), side: s, hw, sideW: sw });
          gStart = -1;
        }
      }
      if (gStart >= 0) guardSpans.push({ pts: gp(gStart), ns: ns.slice(gStart), side: s, hw, sideW: sw });
      // Catene del bordo esterno per le scarpate: un punto per stazione, sul bordo del lato (o della carreggiata, se
      // il lato non c'è) e alla sua quota; due dove il lato cambia.
      let ch: Edge[] = [];
      const top = (k: number) => (k === 1 ? KERB : k === 2 ? SHOULDER_Y : ROAD_Y);
      const at = (i: number, k: number): Edge => { const o = s * (k && k !== 4 ? hw + sw : hw), p = E(i, o); return { o: [p[0], p[1], t[i][2] + xs[i] * o + top(k)], n: [ns[i][0] * s, ns[i][1] * s] }; };
      const close = () => { if (ch.length > 1) chains.push({ pts: ch, own: [] }); ch = []; };
      for (let i = 0; i + 1 < t.length; i++) {
        if (!ch.length || kind[i - 1] !== kind[i]) ch.push(at(i, kind[i]));
        ch.push(at(i + 1, kind[i]));
        if (i === 0) mouth.set(`${eid},${s},1`, { e: ch[0], walk: kind[0] === 1 });
        if (i + 2 === t.length) mouth.set(`${eid},${s},0`, { e: ch[ch.length - 1], walk: kind[i] === 1 });
      }
      close();
    }
    // Vicolo cieco in salita: la scarpata gira attorno alla testata.
    if (up) for (const atStart of [true, false]) {
      if (node(atStart ? e.pts[0] : e.pts[e.pts.length - 1]).n > 1) continue;
      const i = atStart ? 0 : t.length - 1, nb = t[atStart ? 1 : i - 1], ol = Math.hypot(t[i][0] - nb[0], t[i][1] - nb[1]) || 1;
      const out: Pt = [(t[i][0] - nb[0]) / ol, (t[i][1] - nb[1]) / ol]; // verso l'esterno, lungo la strada
      const n = ns[i], edge = (o: number, nn: Pt, dy: number): Edge => { const p = off(t[i], n, o), l = Math.hypot(nn[0], nn[1]); return { o: [p[0], p[1], t[i][2] + dy], n: [nn[0] / l, nn[1] / l] }; };
      const rim = (o: number) => ROAD_Y + xs[i] * o;
      const side = (s: number) => mouth.get(`${eid},${s},${atStart ? 1 : 0}`);
      const L1 = side(1), R1 = side(-1);
      const pts: Edge[] = [
        ...(L1 ? [L1.e, edge(hw + SIDE, [n[0] + out[0], n[1] + out[1]], L1.e.o[2] - t[i][2])] : []),
        edge(hw, out, rim(hw)), edge(-hw, out, rim(-hw)),
        ...(R1 ? [edge(-hw - SIDE, [-n[0] + out[0], -n[1] + out[1]], R1.e.o[2] - t[i][2]), R1.e] : []),
      ];
      chains.push({ pts, own: [] });
    }
  });

  // Incroci: poligono convesso delle bocche; dove due bocche diverse si toccano c'è un angolo di marciapiede (o di
  // banchina, se le due strade non hanno marciapiede).
  let jid = 0;
  for (const [k, list] of ends) {
    if (list.length < 8) continue; // almeno due bocche
    const up = list.some((m) => m.hill), B = up ? H : F, BA = up ? H : A, own = E + jid++;
    const h = hulls.get(k)!;
    // Pavimentazione incrocio: se tutte le strade che vi arrivano sono in basolato/acciottolato, anche l'incrocio è in pietra.
    const inc = [...(atNode.get(k) ?? [])];
    let jSurf: 0 | 1 | 2 = 0;
    if (inc.length && inc.every((rid) => roadSurf[rid] !== 0)) {
      jSurf = inc.some((rid) => roadSurf[rid] === 2) ? 2 : 1;
    }
    const jCol = surfColor(jSurf);
    for (let i = 1; i < h.length - 1; i++) tri(BA, h[0].p, h[i + 1].p, h[i].p, ROAD_Y, jCol, CAT.junction, own); // carreggiata incrocio, a ventaglio
    const [cx, cz] = k.split(',').map(Number);
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length];
      if (a.src === b.src) continue; // bocca della strada: niente cordolo
      const ma = mouth.get(`${a.eid},${a.side},${a.start ? 1 : 0}`), mb = mouth.get(`${b.eid},${b.side},${b.start ? 1 : 0}`);
      const dx = b.p[0] - a.p[0], dz = b.p[1] - a.p[1], l = Math.hypot(dx, dz);
      if (l < 0.5) { if (up && ma && mb) chains.push({ pts: [ma.e, mb.e], own: [] }); continue; }
      let n: Pt = [-dz / l, dx / l];
      if ((a.p[0] - cx) * n[0] + (a.p[1] - cz) * n[1] < 0) n = [-n[0], -n[1]]; // verso l'esterno dell'incrocio
      const m = mid(a.p, b.p);
      if (onRoad([m[0] + n[0], m[1] + n[1]], -1) || inHull([m[0] + n[0], m[1] + n[1]], [k])) continue;
      // Angolo arrotondato: curva tra le due bocche con il vertice dove si incontrerebbero i due cordoli.
      // L'asfalto tra la corda e la curva si aggiunge a ventaglio.
      const curve = cornerCurve(a, b, l).map((p): P3 => [p[0], p[1], plane(k, a.p, p[0], p[1])]);
      for (let i = 1; i + 1 < curve.length; i++) tri(BA, a.p, curve[i], curve[i + 1], ROAD_Y, jCol, CAT.junction, own);
      const cn = normals(curve).map((m): Pt => (m[0] * n[0] + m[1] * n[1] < 0 ? [-m[0], -m[1]] : m));
      // agli estremi la normale è quella del lato della strada che arriva, così l'angolo combacia con il suo lato
      const endN = (e: End, me?: { e: Edge }): Pt => (me ? [me.e.n[0], me.e.n[1]] : e.sn);
      cn[0] = endN(a, ma); cn[cn.length - 1] = endN(b, mb);
      // tra due strade che si separano ad angolo acuto l'angolo è una cuspide in mezzo alla carreggiata: lì niente
      // cordolo, una banchina a raso (ci si passa sopra senza urti)
      const gore = a.d[0] * b.d[0] + a.d[1] * b.d[1] > Math.cos((40 * Math.PI) / 180);
      const walk = !gore && (!up || (!!ma?.walk && !!mb?.walk));
      // bordo esterno: la curva spostata di SIDE; dove si ripiega (angoli stretti) la corda tra i due capi
      const q = curve.map((p, i) => off(p, cn[i], SIDE)), N = q.length - 1;
      const qx = q[N][0] - q[0][0], qz = q[N][1] - q[0][1], pr = (p: P3) => (p[0] - q[0][0]) * qx + (p[1] - q[0][1]) * qz;
      if (q.some((p, i) => i > 0 && pr(p) < pr(q[i - 1])))
        for (let i = 1; i < N; i++) q[i] = [q[0][0] + qx * (i / N), q[0][1] + qz * (i / N), 0];
      for (const p of q) p[2] = plane(k, a.p, p[0], p[1]);
      for (let i = 0; i < N; i++) {
        const p0 = curve[i], p1 = curve[i + 1], q0 = q[i], q1 = q[i + 1];
        if (walk) {
          quad(B, lift(p0, KERB), lift(p1, KERB), lift(q1, KERB), lift(q0, KERB), C_WALK, CAT.walk, own);
          quad(B, lift(p0, ROAD_Y), lift(p1, ROAD_Y), lift(p1, KERB), lift(p0, KERB), C_KERB, CAT.kerb, own);
        } else quad(B, lift(p0, ROAD_Y), lift(p1, ROAD_Y), lift(q1, SHOULDER_Y), lift(q0, SHOULDER_Y), C_SHOULDER, CAT.shoulder, own);
      }
      if (up) chains.push({
        pts: [...(ma ? [ma.e] : []), ...q.map((p, i): Edge => ({ o: [p[0], p[1], p[2] + (walk ? KERB : SHOULDER_Y)], n: cn[i] })), ...(mb ? [mb.e] : [])],
        own: [],
      });
    }
  }

  const geometry = (b: Builder) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeVertexNormals();
    return g;
  };
  // Fisica: il piano dei marciapiedi. Le pareti dei cordoli (15 cm) non servono: le ruote del kit toccano a raggio
  // verticale e salgono sul piano; la scocca sta più in alto. Con le pareti erano 3 triangoli su 4 (memoria di Jolt).
  const solid = oneFace([...F.solid, ...H.solid], false);
  return {
    geometry: geometry(F), asphalt: geometry(A), lamps, parked, medians, planes, hedges, solid, chains, guardSpans,
    /** In salita: geometria (con colori), fisica dell'asfalto e delle banchine, tipo e proprietario di ogni triangolo. */
    hill: { pos: H.pos, col: H.col, road: Float32Array.from(H.road), cat: H.cat, own: H.own },
    /** Tutti i pezzi per la verifica della rete (in piano: dettagli e asfalto). */
    parts: [H, F, A] as const,
  };
}

/** Triangoli per le collisioni di Jolt, che ignora le facce girate: quelli orizzontali girati verso l'alto (uno solo),
 *  le pareti in tutti e due i versi (l'avvolgimento qui dipende dal lato della strada), o tolte con walls = false. */
export function oneFace(t: ArrayLike<number>, walls = true) {
  const out: number[] = [];
  const f = Math.fround;
  for (let i = 0; i < t.length; i += 9) {
    // differenze sui valori già in float32, come li vedrà Jolt
    const ax = f(t[i + 3]) - f(t[i]), ay = f(t[i + 4]) - f(t[i + 1]), az = f(t[i + 5]) - f(t[i + 2]), bx = f(t[i + 6]) - f(t[i]), by = f(t[i + 7]) - f(t[i + 1]), bz = f(t[i + 8]) - f(t[i + 2]);
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, flat = Math.abs(ny) > 0.5 * Math.hypot(nx, ny, nz);
    if (nx * nx + ny * ny + nz * nz < 1e-10) continue; // degenere: Jolt rifiuta l'intera mesh (soglia sua 1e-12, qui con margine)
    const fwd = [t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 4], t[i + 5], t[i + 6], t[i + 7], t[i + 8]];
    const back = [t[i], t[i + 1], t[i + 2], t[i + 6], t[i + 7], t[i + 8], t[i + 3], t[i + 4], t[i + 5]];
    if (!flat) { if (walls) out.push(...fwd, ...back); }
    else out.push(...(ny > 0 ? fwd : back));
  }
  return Float32Array.from(out);
}

// Curva quadratica da a a b con controllo nell'incrocio delle due linee dei cordoli; dritta se non si incontrano davanti.
// La quota passa da quella di a a quella di b (chi la usa la rimette sul piano dell'incrocio).
function cornerCurve(a: { p: P3; d: Pt }, b: { p: P3; d: Pt }, chord: number): P3[] {
  const den = a.d[0] * b.d[1] - a.d[1] * b.d[0];
  const s = Math.abs(den) < 1e-3 ? -1 : ((b.p[0] - a.p[0]) * b.d[1] - (b.p[1] - a.p[1]) * b.d[0]) / den;
  const t = Math.abs(den) < 1e-3 ? -1 : ((b.p[0] - a.p[0]) * a.d[1] - (b.p[1] - a.p[1]) * a.d[0]) / den;
  if (!(s > 0 && t > 0 && s < 2 * chord && t < 2 * chord)) return [a.p, b.p];
  const c = off(a.p, a.d, s), k = Math.min(4, Math.max(2, Math.round(chord / 2)));
  return Array.from({ length: k + 1 }, (_, i): P3 => {
    const u = i / k, v = 1 - u;
    return [v * v * a.p[0] + 2 * u * v * c[0] + u * u * b.p[0], v * v * a.p[1] + 2 * u * v * c[1] + u * u * b.p[1], a.p[2] + (b.p[2] - a.p[2]) * u];
  });
}

function sidewalk(B: Builder, ed: Ed, n: number, o0: number, o1: number, own: number, top = C_WALK) {
  strip(B, ed, n, o0, o1, KERB, top, CAT.walk, own);
  wall(B, ed, n, o0, C_KERB, own);
  for (const i of [0, n - 1]) { // testate, per non vedere la lastra "sospesa"
    const a = ed(i, o0), b = ed(i, o1);
    quad(B, lift(a, ROAD_Y), lift(b, ROAD_Y), lift(b, KERB), lift(a, KERB), C_KERB, CAT.kerb, own);
  }
}
// Banchina: dal bordo della carreggiata scende di 2 cm fino al bordo esterno.
function shoulder(B: Builder, ed: Ed, n: number, o0: number, o1: number, own: number) {
  for (let i = 0; i + 1 < n; i++)
    quad(B, lift(ed(i, o0), ROAD_Y), lift(ed(i + 1, o0), ROAD_Y), lift(ed(i + 1, o1), SHOULDER_Y), lift(ed(i, o1), SHOULDER_Y), C_SHOULDER, CAT.shoulder, own);
}

type V3 = [number, number, number]; // x, z, quota
type RGB = [number, number, number];
const lift = (p: P3, dy: number): V3 => [p[0], p[1], p[2] + dy];

type Builder = { pos: number[]; col: number[]; solid: number[]; road: number[]; cat: number[]; own: number[] };
const builder = (): Builder => ({ pos: [], col: [], solid: [], road: [], cat: [], own: [] });
// Un triangolo: posizione e colore; marciapiedi e cordoli vanno nella fisica dei marciapiedi, asfalto e banchine in
// quella delle strade in salita (in piano basta il suolo).
function tri3(B: Builder, a: V3, b: V3, c: V3, col: RGB, cat: number, own: number) {
  for (const p of [a, b, c]) {
    B.pos.push(p[0], p[2], p[1]); B.col.push(col[0], col[1], col[2]);
    if (cat === CAT.walk || cat === CAT.kerb) B.solid.push(p[0], p[2], p[1]);
    else if (cat === CAT.road || cat === CAT.junction || cat === CAT.shoulder) B.road.push(p[0], p[2], p[1]);
  }
  B.cat.push(cat); B.own.push(own);
}
const tri = (B: Builder, a: P3, b: P3, c: P3, dy: number, col: RGB, cat: number, own: number) => tri3(B, lift(a, dy), lift(b, dy), lift(c, dy), col, cat, own);
function quad(B: Builder, a: V3, b: V3, c: V3, d: V3, col: RGB, cat: number, own: number) {
  tri3(B, a, b, c, col, cat, own); tri3(B, a, c, d, col, cat, own);
}
function strip(B: Builder, ed: Ed, n: number, o0: number, o1: number, y: number, color: RGB, cat: number, own: number) {
  for (let i = 0; i + 1 < n; i++)
    quad(B, lift(ed(i, o0), y), lift(ed(i + 1, o0), y), lift(ed(i + 1, o1), y), lift(ed(i, o1), y), color, cat, own);
}
function wall(B: Builder, ed: Ed, n: number, o: number, color: RGB, own: number) {
  for (let i = 0; i + 1 < n; i++) {
    const a = ed(i, o), b = ed(i + 1, o);
    quad(B, lift(a, ROAD_Y), lift(b, ROAD_Y), lift(b, KERB), lift(a, KERB), color, CAT.kerb, own);
  }
}

const off = (p: P3 | Pt, n: Pt, o: number): P3 => [p[0] + n[0] * o, p[1] + n[1] * o, p[2] ?? 0];
// Bordo a distanza o dalla linea, punto per stazione. Sul lato interno di una curva più stretta di o (tornanti) i
// punti tornerebbero indietro e l'asfalto si sovrapporrebbe a sé stesso a quote diverse: lì si fondono in uno (i capi
// restano fermi, combaciano con gli incroci). Un bordo si calcola una volta: carreggiata, lati e scarpate lo
// condividono.
type Ed = (i: number, o: number) => P3;
function edOf(pts: P3[], ns: Pt[] = normals(pts), hw = 0): Ed {
  const memo = new Map<number, P3[]>();
  const n = pts.length;
  const asphaltEdge = (sgn: number): P3[] => {
    const key = sgn * hw;
    let q = memo.get(key);
    if (q) return q;
    q = unfold(pts, pts.map((p, i) => off(p, ns[i], key)));
    memo.set(key, q);
    return q;
  };
  return (i, o) => {
    let q = memo.get(o);
    if (!q) {
      const ao = Math.abs(o), sgn = o >= 0 ? 1 : -1;
      if (hw > 0 && ao > 0.1 && Math.abs(ao - hw) < 1e-4) {
        q = asphaltEdge(sgn);
      } else if (hw > 0 && ao > 0.1 && ao < hw - 1e-4) {
        // Linee bianche di bordo: interpolate tra asse e bordo asfalto svolto → mai fuori carreggiata.
        const edge = asphaltEdge(sgn), frac = ao / hw;
        q = pts.map((p, k): P3 => [p[0] + (edge[k][0] - p[0]) * frac, p[1] + (edge[k][1] - p[1]) * frac, p[2] + (edge[k][2] - p[2]) * frac]);
        memo.set(o, q);
      } else if (hw > 0 && ao > hw + 1e-4) {
        // Banchina / marciapiede esterno: parte dal bordo asfalto svolto, con larghezza attenuata sui tornanti interni
        // stretti così non attraversa mai la carreggiata e resta complanare al bordo asfalto.
        const edge = asphaltEdge(sgn), d = ao - hw;
        const raw = edge.map((e, k) => {
          let de = d;
          if (k > 0 && k < n - 1) {
            const a = edge[k - 1], c = edge[k + 1];
            const v1x = e[0] - a[0], v1z = e[1] - a[1], v2x = c[0] - e[0], v2z = c[1] - e[1];
            const l1 = Math.hypot(v1x, v1z), l2 = Math.hypot(v2x, v2z);
            if (l1 > 0.15 && l2 > 0.15) {
              const cross = v1x * v2z - v1z * v2x;
              if (cross * sgn > 0) { // lato concavo (interno del tornante)
                const ang = Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1z * v2z) / (l1 * l2))));
                const R = ang > 0.05 ? Math.hypot(c[0] - a[0], c[1] - a[1]) / (2 * Math.sin(ang)) : Infinity;
                if (R < d * 1.4) de = Math.max(0.35, Math.min(d, R * 0.65));
              }
            }
          }
          return [e[0] + ns[k][0] * sgn * de, e[1] + ns[k][1] * sgn * de, e[2]] as P3;
        });
        q = unfold(edge, raw, true);
        memo.set(o, q);
      } else {
        q = unfold(pts, pts.map((p, k) => off(p, ns[k], o)));
        memo.set(o, q);
      }
    }
    return q[i];
  };
}
const sub = (ed: Ed, k: number): Ed => (i, o) => ed(i + k, o);
function unfold(ref: P3[], init: P3[], keepY = false): P3[] {
  const q = init.map((p): P3 => [p[0], p[1], p[2]]), n = q.length, same = (a: P3, b: P3) => a[0] === b[0] && a[1] === b[1];
  for (let it = 0; it < n; it++) {
    let i = 1;
    for (; i < n; i++) {
      const dx = q[i][0] - q[i - 1][0], dz = q[i][1] - q[i - 1][1];
      if (dx * dx + dz * dz > 1e-8 && dx * (ref[i][0] - ref[i - 1][0]) + dz * (ref[i][1] - ref[i - 1][1]) < 0) break;
    }
    if (i === n) break;
    let a = i - 1, b = i;
    while (a > 0 && same(q[a - 1], q[a])) a--;
    while (b < n - 1 && same(q[b + 1], q[b])) b++;
    const mx = a === 0 ? q[0][0] : b === n - 1 ? q[n - 1][0] : q.slice(a, b + 1).reduce((t, p) => t + p[0], 0) / (b - a + 1);
    const mz = a === 0 ? q[0][1] : b === n - 1 ? q[n - 1][1] : q.slice(a, b + 1).reduce((t, p) => t + p[1], 0) / (b - a + 1);
    const my = a === 0 ? q[0][2] : b === n - 1 ? q[n - 1][2] : q.slice(a, b + 1).reduce((t, p) => t + p[2], 0) / (b - a + 1);
    for (let k = a; k <= b; k++) q[k] = [mx, mz, keepY ? init[k][2] : my];
  }
  return q;
}
const mid = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const mid2 = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function unitNormal(a: P3 | Pt, b: P3 | Pt): Pt {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return [-dz / l, dx / l];
}
// Normale bisettrice (media delle due normali unitarie adiacenti): se un rettilineo lungo incontra una curva corta,
// la sezione resta ortogonale alla bisettrice invece di torcersi verso il segmento più lungo.
function normals(pts: (P3 | Pt)[]): Pt[] {
  return pts.map((_, i) => {
    if (i === 0) return unitNormal(pts[0], pts[Math.min(1, pts.length - 1)]);
    if (i === pts.length - 1) return unitNormal(pts[Math.max(0, i - 1)], pts[i]);
    const n1 = unitNormal(pts[i - 1], pts[i]), n2 = unitNormal(pts[i], pts[i + 1]);
    const nx = n1[0] + n2[0], nz = n1[1] + n2[1], l = Math.hypot(nx, nz);
    return l > 1e-4 ? [nx / l, nz / l] : n1;
  });
}
const arcs = (pts: P3[]) => pts.reduce<number[]>((a, p, i) => (a.push(i ? a[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), a), []);
const length = (pts: P3[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

// Il pezzo di polilinea tra le distanze s0 e s1 dall'inizio (la quota interpolata lungo la strada).
function cut(pts: P3[], s0: number, s1: number): P3[] {
  const out: P3[] = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az, ay] = pts[i - 1], [bx, bz, by] = pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l > 0) {
      const t0 = (s0 - acc) / l, t1 = (s1 - acc) / l;
      const at = (t: number): P3 => [ax + (bx - ax) * t, az + (bz - az) * t, ay + (by - ay) * t];
      // tolleranza: un taglio a s = lunghezza totale non deve cadere fuori per errore di arrotondamento
      if (t1 >= 0 && t0 <= 1 + 1e-9) { if (!out.length) out.push(at(Math.min(1, Math.max(0, t0)))); out.push(at(Math.min(1, t1))); }
    }
    acc += l;
  }
  return out;
}
// Trattini della mezzeria (DASH ogni DASH + GAP, da 1 m), in una passata sola.
function dashes(pts: P3[], L: number): P3[][] {
  const out: P3[][] = [];
  let i = 1, acc = 0;
  const at = (sv: number): [P3, number] => {
    while (i < pts.length - 1 && acc + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < sv) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); i++; }
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, Math.max(0, (sv - acc) / l));
    return [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], i];
  };
  for (let s = 1; s + DASH <= L - 1; s += DASH + GAP) {
    const [p0, i0] = at(s), [p1, i1] = at(s + DASH);
    out.push([p0, ...pts.slice(i0, i1), p1]);
  }
  return out;
}
function resample(pts: P3[], step: number): P3[] {
  const out: P3[] = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az, ay] = pts[i - 1], [bx, bz, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}

// Toglie i punti in mezzo ai tratti dritti (li aveva aggiunti resample solo per il test di sovrapposizione).
function straighten(pts: P3[]): P3[] {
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
  const CELL = 25, grid = new Map<string, [P3, P3, number, number][]>();
  roads.forEach((r, id) => {
    const h = roadWidth(r) / 2;
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i];
      for (let cx = Math.floor((Math.min(a[0], b[0]) - h) / CELL); cx <= Math.floor((Math.max(a[0], b[0]) + h) / CELL); cx++)
        for (let cz = Math.floor((Math.min(a[1], b[1]) - h) / CELL); cz <= Math.floor((Math.max(a[1], b[1]) + h) / CELL); cz++) {
          const k = cx + ',' + cz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k)!.push([a, b, h, id]);
        }
    }
  });
  return (p: P3 | Pt, skip: number, only?: (id: number) => boolean) => (grid.get(Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL)) ?? []).some(([a, b, h, id]) => {
    if (id === skip || (only && !only(id))) return false;
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2;
    return t >= 0 && t <= 1 && Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / Math.sqrt(l2) <= h;
  });
}

// "Questo punto è nella fascia (carreggiata + lato, con margine m) di un'altra strada, o di un'altra gamba della
// stessa (più di 25 m più in là lungo la strada)?" Celle da 25 m.
function sideTest(roads: Road[], bare: (id: number) => boolean) {
  const CELL = 25, grid = new Map<string, [P3, P3, number, number, number][]>();
  roads.forEach((r, id) => {
    let s = 0;
    const h = roadWidth(r) / 2 + sideWidth(bare(id));
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let cx = Math.floor((Math.min(a[0], b[0]) - h - 1) / CELL); cx <= Math.floor((Math.max(a[0], b[0]) + h + 1) / CELL); cx++)
        for (let cz = Math.floor((Math.min(a[1], b[1]) - h - 1) / CELL); cz <= Math.floor((Math.max(a[1], b[1]) + h + 1) / CELL); cz++) {
          const k = cx + ',' + cz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k)!.push([a, b, h, id, s + l / 2]);
        }
      s += l;
    }
  });
  return (p: P3, id: number, s: number, m: number, except?: Set<number>) => (grid.get(Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL)) ?? []).some(([a, b, h, j, sm]) => {
    if (j !== id && except?.has(j)) return false;
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
    // la stessa strada più vicina di 25 m: conta solo l'altra rampa di un tornante (oltre 8 m lungo la strada e a
    // un'altra quota), dove i lati si sovrapponevano sospesi l'uno sull'altro (ticket 37)
    if (j === id && Math.abs(sm - s) < 25 + l / 2 && (Math.abs(sm - l / 2 + t * l - s) < 8 || Math.abs(p[2] - a[2] - (b[2] - a[2]) * t) < 0.5)) return false;
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) <= h + m;
  });
}

// "Questo punto è dentro il poligono di un incrocio (tranne quelli in `except`)?" Celle da 25 m.
function hullTest(hulls: Map<string, { p: P3 }[]>) {
  const CELL = 25, grid = new Map<string, [string, { p: P3 }[]][]>();
  for (const [k, h] of hulls) {
    const xs = h.map((q) => q.p[0]), zs = h.map((q) => q.p[1]);
    for (let cx = Math.floor(Math.min(...xs) / CELL); cx <= Math.floor(Math.max(...xs) / CELL); cx++)
      for (let cz = Math.floor(Math.min(...zs) / CELL); cz <= Math.floor(Math.max(...zs) / CELL); cz++) {
        const g = cx + ',' + cz; if (!grid.has(g)) grid.set(g, []); grid.get(g)!.push([k, h]);
      }
  }
  return (p: P3 | Pt, except: string[]) => (grid.get(Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL)) ?? []).some(([k, h]) => {
    if (except.includes(k)) return false;
    let sg = 0; // convesso: dentro se dalla stessa parte di tutti i lati
    for (let i = 0; i < h.length; i++) {
      const a = h[i].p, b = h[(i + 1) % h.length].p, c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(c) < 1e-9) continue;
      if (!sg) sg = Math.sign(c); else if (Math.sign(c) !== sg) return false;
    }
    return sg !== 0;
  });
}

// Guscio convesso (monotone chain) di punti etichettati.
function convexHull<T extends { p: P3 }>(pts: T[]): T[] {
  const s = [...pts].sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1]);
  const cross = (o: T, a: T, b: T) => (a.p[0] - o.p[0]) * (b.p[1] - o.p[1]) - (a.p[1] - o.p[1]) * (b.p[0] - o.p[0]);
  const lo: T[] = [], hi: T[] = [];
  for (const q of s) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of s.reverse()) { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
