// Verifica della rete stradale costruita, su tutta la rete (non a campione). Ogni difetto ha tipo e coordinate.
// Superfici della fisica: terreno (campo di altezza, con il suolo a 0 sotto la città), strade in salita (asfalto,
// banchine, scarpate e raccordi) e piani dei marciapiedi.
// - sospeso: il bordo libero di un pezzo di strada (carreggiata, incrocio, marciapiede, banchina, scarpata) non ha
//   niente sotto entro 30 cm appena fuori dal bordo, a 2 cm (si vedrebbe una lastra sottile sospesa);
// - terreno: terreno, o la scarpata di un'altra strada, più di 5 cm sopra una carreggiata, un incrocio, un
//   marciapiede o una banchina;
// - gradino: tra due superfici di marcia (carreggiate e incroci) che si toccano, più di 5 cm; dentro un incrocio
//   (un piano, inclinato in salita: ticket 33) un punto più di 5 cm fuori dal piano;
// - cordolo: un cordolo non è 15 cm sopra la sua carreggiata (12 cm sopra l'asfalto, che sta 3 cm sopra);
// - arredo: la base di un lampione o di un albero non tocca la superficie (±5 cm);
// - ostacolo: un lampione sull'asfalto, o un marciapiede sopra l'asfalto di un'altra strada;
// - interrotta: lungo la linea di una strada manca la carreggiata, o qualcosa la copre (strada che finisce nel nulla).
import { triIndex } from '../src/roadnet';
import { CAT } from '../src/streets';

type Part = { pos: number[]; cat: number[]; own: number[] };
type P3 = [number, number, number];
export type Debug = {
  net: { lines: P3[][]; hill: boolean[] };
  parts: readonly Part[];
  soft: { pos: Float32Array };
  lamps: [number, number, number, number][];
  trees: [number, number, number][];
  hillSolid: Float32Array;
  walkTops: number[];
  H: (x: number, z: number) => number;
};
export type Defect = { type: string; x: number; z: number; y: number; v: number };

export function verifyNet(d: Debug, area?: [number, number, number, number]) {
  const inArea = (x: number, z: number) => !area || (x >= area[0] && x <= area[2] && z >= area[1] && z <= area[3]);
  // fisica: strade in salita + piani di tutti i marciapiedi
  const walk: number[] = [];
  for (const P of d.parts) for (let t = 0; t < P.cat.length; t++) if (P.cat[t] === CAT.walk) for (let k = 0; k < 9; k++) walk.push(P.pos[t * 9 + k]);
  const phys = triIndex(Float32Array.from([...d.hillSolid, ...walk]));
  const soft = triIndex(d.soft.pos);
  // superfici di marcia (asfalto di carreggiate e incroci), con tipo e proprietario
  const drive: number[] = [], driveOwn: number[] = [];
  for (const P of d.parts) for (let t = 0; t < P.cat.length; t++) if (P.cat[t] === CAT.road || P.cat[t] === CAT.junction) { for (let k = 0; k < 9; k++) drive.push(P.pos[t * 9 + k]); driveOwn.push(P.cat[t] * 1e7 + P.own[t]); }
  const road = triIndex(Float32Array.from(drive), driveOwn);
  const ground = (x: number, z: number) => d.H(x, z); // il suolo della città sta a 0, il terreno mai sotto
  /** superficie più alta sotto `cap` in (x, z): fisica e terreno */
  const below = (x: number, z: number, cap: number) => {
    let best = ground(x, z);
    if (best > cap) best = -Infinity;
    for (const [y] of phys.all(x, z)) if (y <= cap && y > best) best = y;
    return best;
  };
  const out: Defect[] = [];
  const add = (type: string, x: number, z: number, y: number, v: number) => out.push({ type, x, z, y, v });

  // Bordi liberi: lato di triangolo non condiviso con un altro (vertici al mm, in float32 come nella GPU: le scarpate
  // sono Float32Array, l'asfalto no, e a x ≈ 5000 l'arrotondamento al mm poteva cadere diverso)
  const edgeCount = new Map<string, number>(), q = (v: number) => Math.round(Math.fround(v) * 1000);
  const ek = (a: number[], b: number[]) => { const ka = `${q(a[0])},${q(a[1])},${q(a[2])}`, kb = `${q(b[0])},${q(b[1])},${q(b[2])}`; return ka < kb ? ka + '|' + kb : kb + '|' + ka; };
  type T = { v: number[][]; kind: number };
  const tris: T[] = [];
  for (const P of d.parts) for (let t = 0; t < P.cat.length; t++) {
    const c = P.cat[t];
    if (c === CAT.paint) continue;
    const v = [0, 1, 2].map((i) => [P.pos[t * 9 + i * 3], P.pos[t * 9 + i * 3 + 1], P.pos[t * 9 + i * 3 + 2]]);
    if (!inArea(v[0][0], v[0][2])) continue;
    tris.push({ v, kind: c });
  }
  for (let t = 0; t < d.soft.pos.length; t += 9) {
    const p = d.soft.pos, v = [0, 1, 2].map((i) => [p[t + i * 3], p[t + i * 3 + 1], p[t + i * 3 + 2]]);
    if (inArea(v[0][0], v[0][2])) tris.push({ v, kind: 0 });
  }
  for (const T of tris) for (let i = 0; i < 3; i++) { const k = ek(T.v[i], T.v[(i + 1) % 3]); edgeCount.set(k, (edgeCount.get(k) ?? 0) + 1); }

  for (const T of tris) {
    const [a, b, c] = T.v;
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const vertical = Math.abs(ny) < 0.3 * Math.hypot(nx, ny, nz);
    if (vertical) {
      // Cordolo: parete verticale; sopra il marciapiede, sotto l'asfalto della sua strada.
      if (T.kind !== CAT.kerb) continue;
      // coppie di vertici sulla stessa verticale: 12 cm (dall'asfalto, 3 cm sopra la carreggiata, ai 15 cm)
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
        const p = T.v[i], r = T.v[j];
        if (Math.hypot(p[0] - r[0], p[2] - r[2]) > 0.001) continue;
        const h = Math.abs(p[1] - r[1]);
        if (Math.abs(h - 0.12) > 0.01) add('cordolo', p[0], p[2], Math.min(p[1], r[1]), h);
      }
      continue;
    }
    for (let i = 0; i < 3; i++) {
      const p = T.v[i], r = T.v[(i + 1) % 3], o = T.v[(i + 2) % 3];
      if (edgeCount.get(ek(p, r))! > 1) continue;
      const dx = r[0] - p[0], dz = r[2] - p[2], l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      let ox = -dz / l, oz = dx / l;
      if ((o[0] - p[0]) * ox + (o[2] - p[2]) * oz > 0) { ox = -ox; oz = -oz; } // verso fuori dal triangolo
      for (const f of [0.1, 0.5, 0.9]) {
        // 2 cm fuori: in cima a un muro di sostegno (8:1, ticket 50) a 5 cm c'erano già 40 cm di salto
        const x = p[0] + dx * f + ox * 0.02, z = p[2] + dz * f + oz * 0.02, y = p[1] + (r[1] - p[1]) * f;
        const s = Math.max(ground(x, z), phys.top(x, z) ?? -Infinity);
        if (s < y - 0.3) { add('sospeso' + T.kind, x, z, y, y - s); break; }
      }
    }
    // Terreno o scarpate sopra le superfici dure.
    if (T.kind === 0 || T.kind === CAT.kerb) continue;
    const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
    for (const f of [0, 1, 2, 3]) {
      const v = f < 3 ? T.v[f] : [cx, (a[1] + b[1] + c[1]) / 3, cz];
      const x = v[0] + (cx - v[0]) * 0.05, z = v[2] + (cz - v[2]) * 0.05, y = v[1] + (((a[1] + b[1] + c[1]) / 3) - v[1]) * 0.05;
      const g = ground(x, z);
      if (g > y + 0.05) { add('terreno' + T.kind, x, z, y, g - y); break; }
      const s = soft.top(x, z);
      if (s !== null && s > y + 0.05) { add('scarpata' + T.kind, x, z, y, s - y); break; }
    }
  }

  // Gradini tra superfici di marcia che si toccano, e quota comune negli incroci.
  for (const P of d.parts) {
    const jy = new Map<number, number[][]>(); // vertici di ogni incrocio
    for (let t = 0; t < P.cat.length; t++) {
      if (P.cat[t] !== CAT.road && P.cat[t] !== CAT.junction) continue;
      const v = [0, 1, 2].map((i) => [P.pos[t * 9 + i * 3], P.pos[t * 9 + i * 3 + 1], P.pos[t * 9 + i * 3 + 2]]);
      if (!inArea(v[0][0], v[0][2])) continue;
      if (P.cat[t] === CAT.junction) { const j = jy.get(P.own[t]) ?? []; j.push(...v); jy.set(P.own[t], j); }
      for (let i = 0; i < 3; i++) {
        const p = v[i], r = v[(i + 1) % 3], o = v[(i + 2) % 3], dx = r[0] - p[0], dz = r[2] - p[2], l = Math.hypot(dx, dz);
        if (l < 0.05) continue;
        let ox = -dz / l, oz = dx / l;
        if ((o[0] - p[0]) * ox + (o[2] - p[2]) * oz > 0) { ox = -ox; oz = -oz; }
        const x = (p[0] + r[0]) / 2 + ox * 0.03, z = (p[2] + r[2]) / 2 + oz * 0.03, y = (p[1] + r[1]) / 2;
        const ys = road.all(x, z).map(([yy]) => yy).filter((yy) => Math.abs(yy - y) < 1);
        if (ys.length && Math.min(...ys.map((yy) => Math.abs(yy - y))) > 0.05) add('gradino', x, z, y, Math.min(...ys.map((yy) => Math.abs(yy - y))));
      }
    }
    for (const [, vs] of jy) { // piano ai minimi quadrati, poi lo scarto peggiore
      const n = vs.length, mx = vs.reduce((t, p) => t + p[0], 0) / n, my = vs.reduce((t, p) => t + p[1], 0) / n, mz = vs.reduce((t, p) => t + p[2], 0) / n;
      let a = 0, b = 0, d = 0, ex = 0, ez = 0;
      for (const [x, y, z] of vs) { const dx = x - mx, dz = z - mz, dy = y - my; a += dx * dx; b += dx * dz; d += dz * dz; ex += dx * dy; ez += dz * dy; }
      const det = a * d - b * b, gx = det > 1e-9 ? (ex * d - ez * b) / det : 0, gz = det > 1e-9 ? (ez * a - ex * b) / det : 0;
      const w = vs.reduce((best, p) => { const e = Math.abs(p[1] - my - gx * (p[0] - mx) - gz * (p[2] - mz)); return e > best[0] ? [e, p[0], p[2], p[1]] : best; }, [0, 0, 0, 0]);
      if (w[0] > 0.05) add('gradino', w[1], w[2], w[3], w[0]);
    }
  }

  // Arredo: la base tocca la superficie.
  for (const [x, z, , y] of d.lamps) if (inArea(x, z)) { const s = below(x, z, y + 0.2); if (Math.abs(s - y) > 0.05) add('arredo', x, z, y, y - s); }
  for (const [x, z, y] of d.trees) if (inArea(x, z)) { const s = below(x, z, y + 0.2); if (Math.abs(s - y) > 0.05) add('arredo', x, z, y, y - s); }

  // Ostacoli in carreggiata: lampioni sull'asfalto, marciapiedi (pezzi di cordolo) sopra l'asfalto di un'altra strada.
  for (const [x, z, , y] of d.lamps) if (inArea(x, z) && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([dx, dz]) => road.all(x + dx, z + dz).some(([yy]) => Math.abs(yy - y) < 1))) add('ostacolo', x, z, y, 1);
  for (const P of d.parts) for (let t = 0; t < P.cat.length; t++) {
    if (P.cat[t] !== CAT.walk) continue;
    const o = t * 9, x = (P.pos[o] + P.pos[o + 3] + P.pos[o + 6]) / 3, y = (P.pos[o + 1] + P.pos[o + 4] + P.pos[o + 7]) / 3, z = (P.pos[o + 2] + P.pos[o + 5] + P.pos[o + 8]) / 3;
    if (inArea(x, z) && road.all(x, z).some(([yy, tt]) => Math.abs(yy - y) < 1 && driveOwn[tt / 9] % 1e7 !== P.own[t])) add('ostacolo', x, z, y, 0);
  }

  // Collegamenti: lungo ogni linea, ogni 2 m, c'è l'asfalto alla quota della linea e niente sopra.
  d.net.lines.forEach((line) => {
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ay] = line[i - 1], [bx, bz, by] = line[i], l = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < l; s += 2) {
        const x = ax + (bx - ax) * s / l, z = az + (bz - az) * s / l, y = ay + (by - ay) * s / l + 0.03;
        if (!inArea(x, z)) continue;
        const r = road.all(x, z).map(([yy]) => yy);
        const ok = r.some((yy) => Math.abs(yy - y) < 0.05);
        const covered = ground(x, z) > y + 0.05 || (soft.top(x, z) ?? -Infinity) > y + 0.05;
        if (!ok || covered) { add('interrotta', x, z, y, ok ? 1 : 0); break; } // uno per tratto
      }
    }
  });

  // Raggruppa i difetti dello stesso tipo entro 5 m.
  const groups: (Defect & { n: number })[] = [];
  const G = new Map<string, (Defect & { n: number })[]>();
  for (const f of out) {
    const k = f.type + Math.floor(f.x / 10) + ',' + Math.floor(f.z / 10);
    let hit: (Defect & { n: number }) | undefined;
    for (let dx = -1; dx <= 1 && !hit; dx++) for (let dz = -1; dz <= 1 && !hit; dz++)
      hit = G.get(f.type + (Math.floor(f.x / 10) + dx) + ',' + (Math.floor(f.z / 10) + dz))?.find((g) => Math.hypot(g.x - f.x, g.z - f.z) < 5);
    if (hit) { hit.n++; hit.v = Math.max(hit.v, f.v); continue; }
    const g = { ...f, n: 1 };
    groups.push(g); (G.get(k) ?? G.set(k, []).get(k)!).push(g);
  }
  const counts: Record<string, number> = {};
  for (const g of groups) counts[g.type] = (counts[g.type] ?? 0) + 1;
  return { defects: groups, counts, raw: out.length };
}
