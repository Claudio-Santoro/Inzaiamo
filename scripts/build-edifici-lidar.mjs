// Altezze reali degli edifici dal LiDAR MASE PST-A 2 m (ticket 17):
// Legge le tessere DTM e DSM FIRST (float32 non compresso, EPSG:4326, CC BY 4.0) da ~/dati/lidar-trapani/tif/
// e calcola per ogni edificio di public/data/fardella.json l'nDSM (DSM FIRST − DTM) come 75° percentile dei pixel
// interni all'impronta (così alberi sporgenti/antenne non alzano il palazzo e i bordi stradali non lo abbassano).
// Dove il LiDAR non copre (Erice e fascia alta, NoData) lascia/rifinisce altezze coerenti col borgo medievale.
//
// Uso:
//   node scripts/build-edifici-lidar.mjs [--dry-run] [dir-tif]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const tifDir = args.find((a) => !a.startsWith('-')) ?? path.join(os.homedir(), 'dati/lidar-trapani/tif');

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
  tiles.push({ name: f.replace('_DTM.tiff', ''), dtm, dsm });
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

function inPoly(x, z, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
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

if (!dryRun) {
  data.attribution = '© OpenStreetMap contributors (ODbL); LiDAR MASE PST-A 2 m (CC BY 4.0)';
  writeFileSync(dataPath, JSON.stringify(data));
  console.log('Salvato public/data/fardella.json');
}
