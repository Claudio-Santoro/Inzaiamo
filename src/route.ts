// Percorsi di gara sul grafo delle strade OSM: il giro passa per alcuni punti d'ancoraggio (strada + x), uniti dal
// percorso più breve; vicoli e strade di servizio costano il triplo e le strade di quartiere il 40% in più, così si resta sui viali. Poi porte ogni ~150 m.
import type { CityData } from './city';

type Pt = [number, number];
export type Route = { pts: Pt[]; gates: { p: Pt; dir: Pt }[]; length: number };

export const ANELLO_FARDELLA: [string, number][] = [['Fardella', -450], ['Fardella', -86], ['Virgilio', -38], ['Virgilio', -380]];
// Lungomare Dante Alighieri (mare a nord) e ritorno da Via Fardella: 2,2 km, 15 porte.
export const ANELLO_LUNGOMARE: [string, number][] = [['Lungomare Dante', -640], ['Lungomare Dante', -90], ['Fardella', -90], ['Fardella', -600]];

// Centro storico: porto (Viale Regina Elena), Via Roma, Via Libertà, Corso Vittorio Emanuele, Viale Duca d'Aosta: 1,7 km, 11 porte.
export const ANELLO_CENTRO: [string, number][] = [['Regina Elena', -1850], ['Regina Elena', -1420], ['Libertà', -1360], ['Corso Vittorio', -1900], ['Duca', -1950]];

/** Punto e direzione a `s` metri dal traguardo lungo il giro; `s` negativo = prima del traguardo (partenza lanciata). */
export function pointAt(route: Route, s: number): [Pt, Pt] {
  const P = route.pts, N = P.length;
  s = ((s % route.length) + route.length) % route.length;
  for (let i = 0; ; i = (i + 1) % N) {
    const a = P[i], b = P[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l && l > 0) return [[a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l], [(b[0] - a[0]) / l, (b[1] - a[1]) / l]];
    s -= l;
  }
}

export function buildRoute(data: CityData, anchors: [string, number][], gateEvery = 150): Route {
  const key = (p: Pt) => p.join();
  const nodes = new Map<string, Pt>(), adj = new Map<string, [string, number][]>();
  for (const r of data.roads) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], w = Math.hypot(b[0] - a[0], b[1] - a[1]) * (r.w < 7 ? 3 : r.w < 9 ? 1.4 : 1);
    for (const [p, q] of [[a, b], [b, a]] as const) {
      nodes.set(key(p), p);
      (adj.get(key(p)) ?? adj.set(key(p), []).get(key(p))!).push([key(q), w]);
    }
  }
  const anchor = ([name, x]: [string, number]) => {
    let best: Pt | null = null;
    for (const r of data.roads) if (r.name.includes(name)) for (const p of r.pts) if (!best || Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
    return key(best!);
  };
  const ks = anchors.map(anchor);
  const pts: Pt[] = [];
  for (let i = 0; i < ks.length; i++) {
    const leg = shortest(adj, ks[i], ks[(i + 1) % ks.length]).map((k) => nodes.get(k)!);
    pts.push(...(i ? leg.slice(1) : leg));
  }
  pts.pop(); // il giro si chiude sul primo punto
  // Porte a passo regolare lungo il giro chiuso.
  const gates: Route['gates'] = [];
  let acc = 0, next = 0, length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= acc + l && l > 0) {
      const t = (next - acc) / l;
      gates.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] });
      next += gateEvery;
    }
    acc += l; length = acc;
  }
  if (length - (next - gateEvery) < gateEvery * 0.5) gates.pop(); // l'ultima troppo vicina al traguardo
  return { pts, gates, length };
}

// Dijkstra con un heap binario minimo.
function shortest(adj: Map<string, [string, number][]>, from: string, to: string) {
  const dist = new Map([[from, 0]]), prev = new Map<string, string>(), heap: [number, string][] = [[0, from]];
  const push = (e: [number, string]) => {
    heap.push(e);
    for (let i = heap.length - 1; i > 0; ) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, k] = pop();
    if (k === to) break;
    if (d > (dist.get(k) ?? Infinity)) continue;
    for (const [n, w] of adj.get(k) ?? []) if (d + w < (dist.get(n) ?? Infinity)) { dist.set(n, d + w); prev.set(n, k); push([d + w, n]); }
  }
  const path = [to];
  while (path[0] !== from) { const p = prev.get(path[0]); if (!p) throw new Error(`percorso: ${from} → ${to} non collegati`); path.unshift(p); }
  return path;
}
