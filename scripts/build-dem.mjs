// Rilievo da TINITALY/1.1 (INGV, CC BY 4.0, doi:10.13127/tinitaly/1.1) → griglia nel riferimento del gioco.
// Si lancia a mano sul riquadro scaricato da https://tinitaly.pi.ingv.it (Trapani ed Erice: w42080_s10.tif):
//   node scripts/build-dem.mjs percorso/w42080_s10.tif
// Il GeoTIFF è float32 non compresso in UTM 32N: lo si legge a mano (niente GDAL). Ogni punto della griglia di gioco
// torna in lat/lon con la stessa proiezione di fetch-osm.mjs, poi in UTM 32N (serie di Krüger), campionato bilineare.
// Con una cartella di tessere LiDAR MASE PST-A 2 m (CC BY 4.0, ticket 68), di default ~/dati/lidar-trapani/tif, in città
// la quota viene dal DTM LiDAR (media dei pixel nei ±5 m del nodo): TINITALY a 10 m vi contava in parte i palazzi. Verso
// i bordi delle tessere e i buchi del LiDAR si torna a TINITALY in BLEND metri; il mare resta quello di TINITALY.
//   node scripts/build-dem.mjs percorso/w42080_s10.tif [cartella-tif | --senza-lidar]
// Uscita: public/data/dem.bin (Int16, decimetri, righe lungo x; -32768 = mare) + dem.json (griglia e attribuzione).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadFloatTiff } from './lidar-tiff.mjs';

const ORIGIN = { lat: 38.0193, lon: 12.5250 }; // come fetch-osm.mjs
const mLat = 111320, mLon = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
// Area: la città più tutto il monte di Erice e i piedi (z negativo è nord).
const X0 = -3200, X1 = 9800, Z0 = -6000, Z1 = 3000, STEP = 10, SEA = -32768;

const file = process.argv[2], BLEND = 100;
const lidarDir = process.argv[3] === '--senza-lidar' ? null : process.argv[3] ?? path.join(os.homedir(), 'dati/lidar-trapani/tif');
if (!file) throw new Error('uso: node scripts/build-dem.mjs w42080_s10.tif');
const b = readFileSync(file);
const le = b.toString('ascii', 0, 2) === 'II', u16 = (o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o)), u32 = (o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
const tags = new Map(), ifd = u32(4);
for (let i = 0; i < u16(ifd); i++) {
  const e = ifd + 2 + i * 12, type = u16(e + 2), cnt = u32(e + 4), size = { 3: 2, 4: 4, 12: 8 }[type] * cnt || 0, off = size > 4 ? u32(e + 8) : e + 8;
  const read = (k) => (type === 3 ? u16(off + k * 2) : type === 4 ? u32(off + k * 4) : type === 12 ? (le ? b.readDoubleLE(off + k * 8) : b.readDoubleBE(off + k * 8)) : 0);
  tags.set(u16(e), Array.from({ length: cnt }, (_, k) => read(k)));
}
const W = tags.get(256)[0], H = tags.get(257)[0], strips = tags.get(273), rowsPerStrip = tags.get(278)[0];
if (tags.get(258)[0] !== 32 || tags.get(259)[0] !== 1 || tags.get(339)[0] !== 3) throw new Error('atteso float32 non compresso');
const [sx, sy] = tags.get(33550), tp = tags.get(33922), E0 = tp[3], N0 = tp[4]; // angolo in alto a sinistra
const px = (c, r) => { const s = Math.floor(r / rowsPerStrip), o = strips[s] + ((r % rowsPerStrip) * W + c) * 4; return le ? b.readFloatLE(o) : b.readFloatBE(o); };

// UTM fuso 32N da lat/lon (WGS84), serie di Krüger al terzo ordine: errore sotto il millimetro.
function utm32(lat, lon) {
  const a = 6378137, f = 1 / 298.257223563, n = f / (2 - f), A = (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64), k0 = 0.9996;
  const al = [n / 2 - (2 / 3) * n * n + (5 / 16) * n ** 3, (13 / 48) * n * n - (3 / 5) * n ** 3, (61 / 240) * n ** 3];
  const phi = (lat * Math.PI) / 180, dl = ((lon - 9) * Math.PI) / 180, e = (2 * Math.sqrt(n)) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(dl)), eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let E = eta, N = xi;
  for (let j = 1; j <= 3; j++) { E += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + k0 * A * E, k0 * A * N];
}

const nx = Math.round((X1 - X0) / STEP) + 1, nz = Math.round((Z1 - Z0) / STEP) + 1, out = new Int16Array(nx * nz);
let max = 0;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const x = X0 + i * STEP, z = Z0 + j * STEP, lat = ORIGIN.lat - z / mLat, lon = ORIGIN.lon + x / mLon;
  const [E, N] = utm32(lat, lon), c = (E - E0) / sx - 0.5, r = (N0 - N) / sy - 0.5, c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0;
  // -9999 = mare: il punto è mare se lo è il campione più vicino; sulla terra i campioni di mare contano 0
  const raw = (cc, rr) => (cc >= 0 && rr >= 0 && cc < W && rr < H ? px(cc, rr) : -9999), v = (cc, rr) => Math.max(0, raw(cc, rr));
  if (raw(Math.round(c), Math.round(r)) < -1000) { out[j * nx + i] = SEA; continue; }
  const h = (v(c0, r0) * (1 - fc) + v(c0 + 1, r0) * fc) * (1 - fr) + (v(c0, r0 + 1) * (1 - fc) + v(c0 + 1, r0 + 1) * fc) * fr;
  out[j * nx + i] = Math.round(h * 10); max = Math.max(max, h);
}

// LiDAR DTM: media dei pixel validi nei ±5 m del nodo (NoData < -1000); dove manca, NaN.
const tiles = lidarDir && existsSync(lidarDir) ? readdirSync(lidarDir).filter((f) => f.endsWith('_DTM.tiff')).map((f) => loadFloatTiff(path.join(lidarDir, f))) : [];
const lidar = new Float32Array(nx * nz).fill(NaN);
for (let j = 0; j < nz && tiles.length; j++) for (let i = 0; i < nx; i++) {
  const k = j * nx + i;
  if (out[k] === SEA) continue;
  const lat = ORIGIN.lat - (Z0 + j * STEP) / mLat, lon = ORIGIN.lon + (X0 + i * STEP) / mLon;
  const t = tiles.find((t) => lon >= t.lon0 && lon < t.lon1 && lat <= t.lat0 && lat > t.lat1);
  if (!t) continue;
  const c0 = Math.floor((lon - t.lon0) / t.dx), r0 = Math.floor((t.lat0 - lat) / t.dy);
  let sum = 0, n = 0;
  for (let r = r0 - 2; r <= r0 + 2; r++) for (let c = c0 - 2; c <= c0 + 2; c++) {
    const v = r >= 0 && c >= 0 && r < t.H && c < t.W ? t.px[r * t.W + c] : NaN;
    if (v > -1000) { sum += v; n++; }
  }
  if (n >= 13) lidar[k] = sum / n; // almeno metà della finestra: sui bordi e sui buchi resta TINITALY
}
// Peso del LiDAR: distanza (chamfer a due passate, in m) dal nodo più vicino senza LiDAR, su BLEND metri.
const dist = new Float32Array(nx * nz);
for (let k = 0; k < dist.length; k++) dist[k] = Number.isNaN(lidar[k]) ? 0 : 1e9;
const D2 = STEP * Math.SQRT2;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i) dist[k] = Math.min(dist[k], dist[k - 1] + STEP); if (j) { dist[k] = Math.min(dist[k], dist[k - nx] + STEP); if (i) dist[k] = Math.min(dist[k], dist[k - nx - 1] + D2); if (i < nx - 1) dist[k] = Math.min(dist[k], dist[k - nx + 1] + D2); } }
for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (i < nx - 1) dist[k] = Math.min(dist[k], dist[k + 1] + STEP); if (j < nz - 1) { dist[k] = Math.min(dist[k], dist[k + nx] + STEP); if (i < nx - 1) dist[k] = Math.min(dist[k], dist[k + nx + 1] + D2); if (i) dist[k] = Math.min(dist[k], dist[k + nx - 1] + D2); } }
let fused = 0, dSum = 0, dAbs = 0, dMax = 0;
for (let k = 0; k < out.length; k++) {
  if (out[k] === SEA || Number.isNaN(lidar[k])) continue;
  const t = out[k] / 10, d = lidar[k] - t, w = Math.min(1, dist[k] / BLEND), wS = w * w * (3 - 2 * w);
  out[k] = Math.round(Math.max(0, t + d * wS) * 10);
  fused++; dSum += d; dAbs += Math.abs(d); dMax = Math.max(dMax, Math.abs(d));
}
if (tiles.length) console.log(`LiDAR DTM: ${tiles.length} tessere, ${fused} nodi; LiDAR − TINITALY media ${(dSum / fused).toFixed(2)} m, scarto medio ${(dAbs / fused).toFixed(2)} m, max ${dMax.toFixed(1)} m`);

writeFileSync('public/data/dem.bin', Buffer.from(out.buffer));
writeFileSync('public/data/dem.json', JSON.stringify({
  attribution: 'TINITALY/1.1, INGV (CC BY 4.0, doi:10.13127/tinitaly/1.1)' + (tiles.length ? '; LiDAR MASE PST-A 2 m DTM (CC BY 4.0)' : ''), x0: X0, z0: Z0, step: STEP, nx, nz, unit: 0.1, sea: SEA,
}));
console.log(`griglia ${nx}×${nz} da ${STEP} m, quota massima ${max.toFixed(0)} m, ${(out.byteLength / 1024).toFixed(0)} KB`);
