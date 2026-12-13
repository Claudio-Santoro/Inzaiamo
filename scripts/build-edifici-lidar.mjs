// Altezze reali degli edifici dal LiDAR MASE PST-A 2 m (ticket 17):
// Legge le tessere DTM e DSM FIRST (float32 non compresso, EPSG:4326, CC BY 4.0) da ~/dati/lidar-trapani/tif/
// e calcola per ogni edificio di public/data/fardella.json l'nDSM (DSM FIRST − DTM) come 75° percentile dei pixel
// interni all'impronta (così alberi sporgenti/antenne non alzano il palazzo e i bordi stradali non lo abbassano).
// Dove il LiDAR non copre (Erice e fascia alta, NoData) lascia/rifinisce altezze coerenti col borgo medievale.
//
// Con --impronte aggiunge gli edifici che OSM non ha, su tutta la terraferma coperta dal LiDAR (ticket 35 su Mattarella,
// ticket 49 su tutta la città): celle da 1 m con nDSM ≥ 3 m e primo ≈ ultimo ritorno (non alberi), fuori da strade+2 m, da
// edifici OSM+1,5 m e dal mare; isolati spezzati dove la quota salta di 2,2 m; contorno esterno semplificato a 1,5 m (a 0,9 m
// erano 15,7 vertici a edificio, triangoli doppi degli OSM). Segnati `l: 1` e rigenerati a ogni passata (rifare dopo `npm run osm`).
// Con --ms <file.csv.gz> (Microsoft Global ML Building Footprints, ODbL: riga "Italy,122010203" di
// https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv, 8 MB) aggiunge,
// solo dove il LiDAR non ha dati (Casa Santa est, funivia, salita), le impronte che non toccano edifici né strade, con
// l'altezza stimata da Microsoft (6,5 m se manca). Segnate `m: 1` e rigenerate a ogni passata.
// Con --mappa <file.ppm> disegna la città dall'alto (2 m/pixel): strade, edifici OSM grigi, dal LiDAR rossi, Microsoft arancio.
//
// Uso:
//   node scripts/build-edifici-lidar.mjs [--dry-run] [--impronte] [--ms f.csv.gz] [--mappa f.ppm] [dir-tif]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const mapPath = opt('--mappa'), msPath = opt('--ms');
const tifDir = args.find((a) => !a.startsWith('-') && a !== mapPath && a !== msPath) ?? path.join(os.homedir(), 'dati/lidar-trapani/tif');

const dataPath = new URL('../public/data/fardella.json', import.meta.url);
const data = JSON.parse(readFileSync(dataPath, 'utf8'));
const ORIGIN = data.origin ?? { lat: 38.0193, lon: 12.5250 };
const mLat = 111320, mLon = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

// Parser GeoTIFF float32 strip non compresso (formato PST-A MASE 2x2).
function loadFloatTiff(file) {
  const b = readFileSync(file);
  const le = b.toString('ascii', 0, 2) === 'II';
  const u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const f64 = (o) => (le ? b.readDoubleLE(o) : b.readDoubleBE(o));
  const ifd = u32(4), tags = new Map();
  for (let i = 0; i < u16(ifd); i++) {
    const e = ifd + 2 + i * 12, type = u16(e + 2), cnt = u32(e + 4);
    const sz = ({ 3: 2, 4: 4, 12: 8 }[type] ?? 0) * cnt;
    const off = sz > 4 ? u32(e + 8) : e + 8;
    const vals = [];
    for (let k = 0; k < cnt; k++) vals.push(type === 3 ? u16(off + k * 2) : type === 4 ? u32(off + k * 4) : type === 12 ? f64(off + k * 8) : 0);
    tags.set(u16(e), vals);
  }
  const W = tags.get(256)[0], H = tags.get(257)[0];
  const comp = tags.get(259)[0], bps = tags.get(258)[0];
  if (comp !== 1 || bps !== 32) throw new Error(`TIFF inatteso ${file}: comp=${comp} bps=${bps}`);
  const rps = tags.get(278)[0];
  const offsets = tags.get(273);
  const scale = tags.get(33550), tie = tags.get(33922);
  const lon0 = tie[3], lat0 = tie[4], dx = scale[0], dy = scale[1];
  const px = new Float32Array(W * H);
  for (let s = 0; s < offsets.length; s++) {
    const row0 = s * rps, rows = Math.min(rps, H - row0);
    const off = offsets[s];
    for (let r = 0; r < rows; r++) {
      const dst = (row0 + r) * W, src = off + r * W * 4;
      for (let c = 0; c < W; c++) px[dst + c] = le ? b.readFloatLE(src + c * 4) : b.readFloatBE(src + c * 4);
    }
  }
  return { W, H, lon0, lat0, dx, dy, lon1: lon0 + W * dx, lat1: lat0 - H * dy, px };
}

// Carica tutte le coppie (DTM, DSMFirst) presenti nella cartella.
const files = readdirSync(tifDir);
const dtmFiles = files.filter((f) => f.endsWith('_DTM.tiff')).sort();
const tiles = [];
for (const f of dtmFiles) {
  const dsmName = f.replace('_DTM.tiff', '_DSMFirst.tiff');
  if (!files.includes(dsmName)) continue;
  const dtm = loadFloatTiff(path.join(tifDir, f));
  const dsm = loadFloatTiff(path.join(tifDir, dsmName));
  const lastName = f.replace('_DTM.tiff', '_DSMLast.tiff');
  const last = files.includes(lastName) ? loadFloatTiff(path.join(tifDir, lastName)) : null;
  tiles.push({ name: f.replace('_DTM.tiff', ''), dtm, dsm, last });
}
console.log(`Tessere LiDAR caricate: ${tiles.length}`);

function ndsmAt(lat, lon) {
  for (const t of tiles) {
    const { dtm, dsm } = t;
    if (lon < dtm.lon0 || lon >= dtm.lon1 || lat > dtm.lat0 || lat <= dtm.lat1) continue;
    const c = Math.floor((lon - dtm.lon0) / dtm.dx);
    const r = Math.floor((dtm.lat0 - lat) / dtm.dy);
    if (c < 0 || c >= dtm.W || r < 0 || r >= dtm.H) continue;
    const g = dtm.px[r * dtm.W + c], s = dsm.px[r * dsm.W + c];
    if (g < -1000 || s < -1000 || !Number.isFinite(g) || !Number.isFinite(s)) return null;
    return s - g;
  }
  return null;
}

/** [primo, ultimo] ritorno sopra il suolo, o null. */
function ndsm2At(lat, lon) {
  for (const { dtm, dsm, last } of tiles) {
    if (!last || lon < dtm.lon0 || lon >= dtm.lon1 || lat > dtm.lat0 || lat <= dtm.lat1) continue;
    const i = Math.floor((dtm.lat0 - lat) / dtm.dy) * dtm.W + Math.floor((lon - dtm.lon0) / dtm.dx), g = dtm.px[i];
    if (!(g > -1000) || !(dsm.px[i] > -1000) || !(last.px[i] > -1000)) return null;
    return [dsm.px[i] - g, last.px[i] - g];
  }
  return null;
}

function inPoly(x, z, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

if (args.includes('--impronte')) {
  const before = data.buildings.length;
  data.buildings = data.buildings.filter((b) => !b.l);
  const nuovi = impronte();
  data.buildings.push(...nuovi);
  console.log(`Impronte LiDAR: ${before - data.buildings.length + nuovi.length} tolte, ${nuovi.length} aggiunte`);
}

if (msPath) {
  const before = data.buildings.length;
  data.buildings = data.buildings.filter((b) => !b.m);
  const nuovi = microsoft(msPath);
  data.buildings.push(...nuovi);
  console.log(`Impronte Microsoft: ${before - data.buildings.length + nuovi.length} tolte, ${nuovi.length} aggiunte`);
}

function microsoft(file) {
  // indice a celle di 50 m per edifici e strade
  const C = 50, key = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`, idx = new Map();
  const put = (x0, z0, x1, z1, v) => { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) (idx.get(`${i},${j}`) ?? idx.set(`${i},${j}`, []).get(`${i},${j}`)).push(v); };
  for (const b of data.buildings) { const xs = b.pts.map((p) => p[0]), zs = b.pts.map((p) => p[1]); put(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), { b }); }
  for (const r of data.roads) for (let i = 1; i < r.pts.length; i++) { const [a, c] = [r.pts[i - 1], r.pts[i]], w = r.w / 2 + 1; put(Math.min(a[0], c[0]) - w, Math.min(a[1], c[1]) - w, Math.max(a[0], c[0]) + w, Math.max(a[1], c[1]) + w, { a, c, w }); }
  const segD = (x, z, a, c) => { const dx = c[0] - a[0], dz = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const hits = (x, z) => (idx.get(key(x, z)) ?? []).some((v) => (v.b ? inPoly(x, z, v.b.pts) : segD(x, z, v.a, v.c) < v.w));
  const land = data.land ?? [];
  const noBuildPolys = [...(data.greens ?? []).filter((g) => g.k === 'p').map((g) => g.pts), ...(data.villas ?? []).map((v) => v.pts), ...(data.pitches ?? []).map((p) => p.pts)];
  const out = [];
  for (const line of gunzipSync(readFileSync(file)).toString('utf8').split('\n')) {
    if (!line) continue;
    const f = JSON.parse(line), ring = f.geometry.coordinates[0];
    const pts = ring.slice(0, -1).map(([lon, lat]) => [+((lon - ORIGIN.lon) * mLon).toFixed(1), +(-(lat - ORIGIN.lat) * mLat).toFixed(1)]);
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    if (ndsm2At(ORIGIN.lat - cz / mLat, ORIGIN.lon + cx / mLon) || !land.some((l) => inPoly(cx, cz, l))) continue; // c'è il LiDAR, o è in mare
    if (noBuildPolys.some((poly) => inPoly(cx, cz, poly))) continue; // parchi, ville e campetti: niente falsi edifici (ticket 66)
    // centro e vertici portati al 70% verso il centro: nessuno deve cadere in un edificio o su una strada
    if ([[cx, cz], ...pts.map(([x, z]) => [cx + (x - cx) * 0.7, cz + (z - cz) * 0.7])].some(([x, z]) => hits(x, z))) continue;
    const ht = f.properties.height;
    out.push({ h: +(ht > 0 ? Math.min(30, Math.max(3, ht)) : 6.5).toFixed(1), pts, m: 1 });
  }
  return out;
}

/** Riempie in `m` le celle il cui centro cade nel poligono (pari-dispari, per righe). */
function fillPoly(m, g, pts, v = 1) {
  const { X0, Z0, S, W, H } = g;
  let z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  for (let r = Math.max(0, Math.floor((z0 - Z0) / S)); r <= Math.min(H - 1, Math.ceil((z1 - Z0) / S)); r++) {
    const z = Z0 + (r + 0.5) * S, xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i], [xj, zj] = pts[j];
      if (zi > z !== zj > z) xs.push(xi + ((z - zi) * (xj - xi)) / (zj - zi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let c = Math.max(0, Math.ceil((xs[k] - X0) / S - 0.5)); c <= Math.min(W - 1, Math.floor((xs[k + 1] - X0) / S - 0.5)); c++) m[r * W + c] = v;
  }
}

/** Area di lavoro: estensione delle strade del gioco (con `lidar`, solo dove c'è il LiDAR), celle da S metri. */
function grid(S, lidar = true) {
  let X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
  for (const r of data.roads) for (const [x, z] of r.pts) { X0 = Math.min(X0, x); X1 = Math.max(X1, x); Z0 = Math.min(Z0, z); Z1 = Math.max(Z1, z); }
  const xz = (lat, lon) => [(lon - ORIGIN.lon) * mLon, -(lat - ORIGIN.lat) * mLat];
  let LX0 = Infinity, LX1 = -Infinity, LZ0 = Infinity, LZ1 = -Infinity;
  for (const { dtm } of tiles) {
    const [a, b] = xz(dtm.lat0, dtm.lon0), [c, d] = xz(dtm.lat1, dtm.lon1);
    LX0 = Math.min(LX0, a); LX1 = Math.max(LX1, c); LZ0 = Math.min(LZ0, b); LZ1 = Math.max(LZ1, d);
  }
  if (lidar) { X0 = Math.max(X0, LX0); X1 = Math.min(X1, LX1); Z0 = Math.max(Z0, LZ0); Z1 = Math.min(Z1, LZ1); }
  X0 = Math.floor(X0); Z0 = Math.floor(Z0);
  return { X0, Z0, S, W: Math.ceil((X1 - X0) / S), H: Math.ceil((Z1 - Z0) / S) };
}

function impronte() {
  const SIDE = 2, g = grid(1), { X0, Z0, S, W, H } = g, N = W * H;
  const cx = (c) => X0 + (c + 0.5) * S, cz = (r) => Z0 + (r + 0.5) * S;
  const stamp = (m, a, b, rad) => { // celle entro rad dal segmento ab
    const c0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - rad - X0) / S)), c1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + rad - X0) / S));
    const r0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - rad - Z0) / S)), r1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1]) + rad - Z0) / S));
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = cx(c), z = cz(r), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < rad) m[r * W + c] = 1;
    }
  };
  const land = new Uint8Array(N), road = new Uint8Array(N), osm = new Uint8Array(N);
  for (const pts of data.land ?? []) fillPoly(land, g, pts);
  for (const r of data.roads) for (let i = 1; i < r.pts.length; i++) stamp(road, r.pts[i - 1], r.pts[i], r.w / 2 + (r.alley ? 0.5 : SIDE)); // vicoli: senza marciapiedi
  for (const b of data.buildings) {
    for (let i = 0; i < b.pts.length; i++) stamp(osm, b.pts[i], b.pts[(i + 1) % b.pts.length], 1.5);
    fillPoly(osm, g, b.pts);
  }
  // Parchi urbani, ville storiche e campetti: le chiome fitte dei ficus hanno primo ≈ ultimo ritorno e venivano scambiate per palazzi!
  for (const p of (data.greens ?? []).filter((x) => x.k === 'p')) fillPoly(osm, g, p.pts);
  for (const v of data.villas ?? []) fillPoly(osm, g, v.pts);
  for (const p of data.pitches ?? []) fillPoly(osm, g, p.pts);
  console.log(`Griglia ${W}×${H} m, terraferma ${(land.reduce((a, v) => a + v, 0) / 1e6).toFixed(1)} km²`);
  const h = new Float32Array(N), free = (i) => land[i] && !road[i] && !osm[i];
  let m = new Uint8Array(N);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c;
    if (!free(i)) continue;
    const v = ndsm2At(ORIGIN.lat - cz(r) / mLat, ORIGIN.lon + cx(c) / mLon);
    if (!v) continue;
    h[i] = v[0];
    m[i] = v[0] >= 3 && v[1] >= 2.5 && v[0] - v[1] < 1.5 ? 1 : 0;
  }
  // apertura 3×3: via bordi frastagliati e rami
  const morph = (src, full) => {
    const o = new Uint8Array(N);
    for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) n += src[(r + dr) * W + c + dc];
      o[r * W + c] = full ? +(n === 9) : +(n > 0);
    }
    return o;
  };
  m = morph(morph(m, true), false);
  for (let i = 0; i < N; i++) if (!free(i)) m[i] = 0;
  // componenti 4-connesse, spezzate dove la quota salta
  const lab = new Int32Array(N).fill(-1), comps = [];
  for (let s = 0; s < N; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    const id = comps.length, cells = [s];
    lab[s] = id;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k], r = (i / W) | 0, c = i % W;
      for (const [j, ok] of [[i - 1, c > 0], [i + 1, c < W - 1], [i - W, r > 0], [i + W, r < H - 1]])
        if (ok && m[j] && lab[j] < 0 && Math.abs(h[j] - h[i]) < 2.2) { lab[j] = id; cells.push(j); }
    }
    comps.push(cells);
  }
  const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return a / 2; };
  const dp = (p, tol) => { // Douglas-Peucker su una spezzata aperta
    if (p.length < 3) return p;
    const a = p[0], b = p.at(-1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    let best = -1, bi = 0;
    for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((p[i][0] - a[0]) * dz - (p[i][1] - a[1]) * dx) / l; if (d > best) { best = d; bi = i; } }
    return best > tol ? [...dp(p.slice(0, bi + 1), tol).slice(0, -1), ...dp(p.slice(bi), tol)] : [a, b];
  };
  const outline = (cells, id) => { // lati di cella sul confine, concatenati; vince l'anello più grande (niente cortili)
    const next = new Map(), V = (r, c) => r * (W + 1) + c;
    const add = (a, b) => (next.get(a) ?? next.set(a, []).get(a)).push(b);
    for (const i of cells) {
      const r = (i / W) | 0, c = i % W, own = (j, ok) => ok && lab[j] === id;
      if (!own(i - W, r > 0)) add(V(r, c), V(r, c + 1));
      if (!own(i + 1, c < W - 1)) add(V(r, c + 1), V(r + 1, c + 1));
      if (!own(i + W, r < H - 1)) add(V(r + 1, c + 1), V(r + 1, c));
      if (!own(i - 1, c > 0)) add(V(r + 1, c), V(r, c));
    }
    let ring = null;
    for (const start of [...next.keys()]) {
      if (!next.get(start)?.length) continue;
      const loop = [];
      let v = start;
      do { loop.push(v); const l = next.get(v), w = l.pop(); if (!l.length) next.delete(v); v = w; } while (v !== start && next.has(v));
      const pts = loop.map((k) => [X0 + (k % (W + 1)) * S, Z0 + Math.floor(k / (W + 1)) * S]);
      if (!ring || Math.abs(area(pts)) > Math.abs(area(ring))) ring = pts;
    }
    const d0 = (q) => Math.hypot(q[0] - ring[0][0], q[1] - ring[0][1]);
    let far = 0;
    for (let i = 1; i < ring.length; i++) if (d0(ring[i]) > d0(ring[far])) far = i;
    return [...dp(ring.slice(0, far + 1), 1.5).slice(0, -1), ...dp([...ring.slice(far), ring[0]], 1.5).slice(0, -1)].map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]);
  };
  const out = [];
  for (let id = 0; id < comps.length; id++) {
    const cells = comps[id];
    if (cells.length * S * S < 30) continue;
    const hs = cells.map((i) => h[i]).sort((a, b) => a - b), p75 = hs[Math.floor(hs.length * 0.75)];
    const pts = outline(cells, id);
    if (pts.length < 3 || Math.abs(area(pts)) < 25) continue;
    out.push(p75 > 5 ? { h: +Math.min(45, p75).toFixed(1), pts, k: 'r', l: 1 } : { h: +p75.toFixed(1), pts, l: 1 });
  }
  return out;
}

const zoneOf = (x) => (x < -1000 ? 'centro' : x <= 1200 ? 'fardella' : x <= 4200 ? 'casasanta' : 'erice');
const stats = {
  centro: { n: 0, lidar: 0, oldSum: 0, newSum: 0, min: Infinity, max: 0 },
  fardella: { n: 0, lidar: 0, oldSum: 0, newSum: 0, min: Infinity, max: 0 },
  casasanta: { n: 0, lidar: 0, oldSum: 0, newSum: 0, min: Infinity, max: 0 },
  erice: { n: 0, lidar: 0, oldSum: 0, newSum: 0, min: Infinity, max: 0 },
};

const STEP_M = 1.8; // passo campionamento ~2 m come il LiDAR
let updated = 0, skippedLow = 0, noCov = 0;

for (let idx = 0; idx < data.buildings.length; idx++) {
  const b = data.buildings[idx];
  const pts = b.pts;
  if (pts.length < 3) continue;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0, cz = 0;
  for (const [x, z] of pts) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
    cx += x; cz += z;
  }
  cx /= pts.length; cz /= pts.length;
  const zname = zoneOf(cx);
  const st = stats[zname];
  st.n++;
  st.oldSum += b.h;

  const vals = [];
  // Campiona sempre il centroide se interno + griglia 1.8 m sull'impronta
  if (inPoly(cx, cz, pts)) {
    const v = ndsmAt(ORIGIN.lat - cz / mLat, ORIGIN.lon + cx / mLon);
    if (v !== null) vals.push(v);
  }
  for (let x = x0 + 0.9; x < x1; x += STEP_M) {
    for (let z = z0 + 0.9; z < z1; z += STEP_M) {
      if (!inPoly(x, z, pts)) continue;
      const v = ndsmAt(ORIGIN.lat - z / mLat, ORIGIN.lon + x / mLon);
      if (v !== null) vals.push(v);
    }
  }

  let newH = b.h;
  if (vals.length >= 2) {
    vals.sort((a, c) => a - c);
    // 75° percentile: evita i vuoti di cortili/chiostrine interni e i picchi isolati di antenne/comignoli.
    const p75 = vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.75))];
    if (p75 >= 2.5) {
      newH = Math.max(3.0, Math.min(45.0, +p75.toFixed(1)));
      st.lidar++;
      updated++;
    } else {
      skippedLow++;
    }
  } else {
    noCov++;
    // Erice (fuori copertura LiDAR): altezze realistiche del borgo medievale (1-3 piani, 4.5-10.5 m, mai torri da 16 m).
    if (zname === 'erice' && b.h > 10.8 && b.h < 15) {
      const r = (((idx * 2654435761) >>> 0) % 1000) / 1000;
      newH = +(5.5 + r * 4.5).toFixed(1);
    }
  }

  if (!dryRun) b.h = newH;
  st.newSum += newH;
  if (newH < st.min) st.min = newH;
  if (newH > st.max) st.max = newH;
}

console.log(`Aggiornati da LiDAR: ${updated}/${data.buildings.length} (bassi/nuovi saltati: ${skippedLow}, fuori copertura: ${noCov})`);
for (const [k, s] of Object.entries(stats)) {
  console.log(`  ${k.padEnd(10)} n=${String(s.n).padStart(4)} lidar=${String(s.lidar).padStart(4)} (${Math.round(100 * s.lidar / Math.max(1, s.n))}%)  media ${(s.oldSum / s.n).toFixed(1)}m -> ${(s.newSum / s.n).toFixed(1)}m  [min ${s.min.toFixed(1)}, max ${s.max.toFixed(1)}]`);
}

if (mapPath) { // vista dall'alto: mare blu, terra sabbia, strade grigio scuro, edifici OSM grigi, dal LiDAR rossi, Microsoft arancio
  const g = grid(2, false), { W, H } = g, img = Buffer.alloc(W * H * 3);
  const layer = (draw, rgb) => { const m = new Uint8Array(W * H); draw(m); for (let i = 0; i < m.length; i++) if (m[i]) img.set(rgb, i * 3); };
  layer((m) => m.fill(1), [24, 48, 72]);
  layer((m) => { for (const p of data.land ?? []) fillPoly(m, g, p); }, [200, 190, 160]);
  layer((m) => { for (const r of data.roads) for (let i = 1; i < r.pts.length; i++) { // strade come poligoni sottili
    const [a, b] = [r.pts[i - 1], r.pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * r.w / 2, nz = ((b[0] - a[0]) / l) * r.w / 2;
    fillPoly(m, g, [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]);
  } }, [70, 70, 70]);
  layer((m) => { for (const b of data.buildings) if (!b.l && !b.m) fillPoly(m, g, b.pts); }, [150, 150, 160]);
  layer((m) => { for (const b of data.buildings) if (b.l) fillPoly(m, g, b.pts); }, [220, 40, 40]);
  layer((m) => { for (const b of data.buildings) if (b.m) fillPoly(m, g, b.pts); }, [240, 150, 30]);
  writeFileSync(mapPath, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
  console.log(`Mappa ${W}×${H} in ${mapPath}`);
}

if (!dryRun) {
  data.attribution = '© OpenStreetMap contributors (ODbL); LiDAR MASE PST-A 2 m (CC BY 4.0)' + (msPath ? '; Microsoft Global ML Building Footprints (ODbL)' : '');
  writeFileSync(dataPath, JSON.stringify(data));
  console.log('Salvato public/data/fardella.json');
}
