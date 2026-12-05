// Territorio (ticket 16): cuoce copertura del suolo (ESA WorldCover 10 m 2021 v200, CC BY 4.0) e tinta reale da lontano
// (Sentinel-2 L2A senza nuvole, Copernicus Reg. UE 1159/2013) sul riquadro di public/data/dem.json.
// Uso:
//   node scripts/build-territorio.mjs [percorso-worldcover.tif]
// Default WorldCover: ~/dati/worldcover/ESA_WorldCover_10m_2021_v200_N36E012_Map.tif
// Sentinel-2 (S2A_33STC_20250501_1_L2A, UTM 33N, 0,01% nuvole, primavera siciliana): scarica via HTTP Range solo le tessere sul riquadro in ~/dati/sentinel2/.
// Uscita:
//   public/data/terreno-s2.jpg  (651×451, 20 m/px, sRGB tinta Sentinel-2 con dilatazione della costa contro il blu del mare)
//   public/data/terreno-wc.png  (651×451, 20 m/px, pesi biomi WorldCover: R=bosco/macchia, G=roccia/nudo/urbano, B=campi/erba)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ORIGIN = { lat: 38.0193, lon: 12.5250 }; // come fetch-osm.mjs e build-dem.mjs
const mLat = 111320, mLon = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const meta = JSON.parse(readFileSync('public/data/dem.json', 'utf8'));
const dem = new Int16Array(readFileSync('public/data/dem.bin').buffer);
const { x0, z0, step, nx, nz, sea: SEA } = meta;

// Risoluzione di uscita: 20 m/px (metà dei passi del DEM: 651×451 su 13 × 9 km).
const OUT_STEP = step * 2;
const W = Math.floor((nx - 1) / 2) + 1; // 651
const H = Math.floor((nz - 1) / 2) + 1; // 451

// UTM fuso 33N (meridiano centrale 15°E) da lat/lon (WGS84), serie di Krüger.
function utm33(lat, lon) {
  const a = 6378137, f = 1 / 298.257223563, n = f / (2 - f), A = (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64), k0 = 0.9996;
  const al = [n / 2 - (2 / 3) * n * n + (5 / 16) * n ** 3, (13 / 48) * n * n - (3 / 5) * n ** 3, (61 / 240) * n ** 3];
  const phi = (lat * Math.PI) / 180, dl = ((lon - 15) * Math.PI) / 180, e = (2 * Math.sqrt(n)) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - e * Math.atanh(e * Math.sin(phi)));
  const xi = Math.atan2(t, Math.cos(dl)), eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let E = eta, N = xi;
  for (let j = 1; j <= 3; j++) { E += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + k0 * A * E, k0 * A * N];
}

// Lettura tag GeoTIFF (IFD principale, little/big endian, tipi SHORT/LONG/DOUBLE).
function parseTiff(b) {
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
  return {
    W: tags.get(256)[0], H: tags.get(257)[0],
    comp: tags.get(259)[0], spp: tags.get(277)[0], pred: tags.get(317)?.[0] ?? 1,
    tileW: tags.get(322)[0], tileH: tags.get(323)[0],
    offsets: tags.get(324), counts: tags.get(325),
    scale: tags.get(33550), tie: tags.get(33922),
  };
}

function unpred(buf, tileW, tileH, spp) {
  const stride = tileW * spp;
  for (let r = 0; r < tileH; r++) {
    const base = r * stride;
    for (let i = spp; i < stride; i++) buf[base + i] = (buf[base + i] + buf[base + i - spp]) & 255;
  }
  return buf;
}

// 1) ESA WorldCover 10 m (EPSG:4326, DEFLATE tiled, 1 byte/px).
const wcFile = process.argv[2] ?? path.join(os.homedir(), 'dati/worldcover/ESA_WorldCover_10m_2021_v200_N36E012_Map.tif');
const wcBuf = readFileSync(wcFile);
const wc = parseTiff(wcBuf);
if (wc.comp !== 8 || wc.spp !== 1) throw new Error(`WorldCover formato inatteso: comp=${wc.comp} spp=${wc.spp}`);
const wcCols = Math.ceil(wc.W / wc.tileW), wcCache = new Map();
function wcAt(lat, lon) {
  const c = Math.floor((lon - wc.tie[3]) / wc.scale[0]);
  const r = Math.floor((wc.tie[4] - lat) / wc.scale[1]);
  if (c < 0 || r < 0 || c >= wc.W || r >= wc.H) return 0;
  const tc = Math.floor(c / wc.tileW), tr = Math.floor(r / wc.tileH), ti = tr * wcCols + tc;
  let tile = wcCache.get(ti);
  if (!tile) {
    tile = inflateSync(wcBuf.subarray(wc.offsets[ti], wc.offsets[ti] + wc.counts[ti]));
    if (wc.pred === 2) unpred(tile, wc.tileW, wc.tileH, 1);
    wcCache.set(ti, tile);
  }
  return tile[(r - tr * wc.tileH) * wc.tileW + (c - tc * wc.tileW)];
}

// 2) Sentinel-2 L2A TCI (UTM 33N, DEFLATE tiled, 3 byte/px, Predictor=2) — 1 maggio 2025 (0,01% nuvole), copre tutto Trapani-Erice.
const S2_ID = 'S2A_33STC_20250501_1_L2A';
const S2_URL = `https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/33/S/TC/2025/5/${S2_ID}/TCI.tif`;
const s2Dir = path.join(os.homedir(), 'dati/sentinel2', S2_ID);
mkdirSync(s2Dir, { recursive: true });

async function fetchRange(url, start, end, cacheFile) {
  if (existsSync(cacheFile)) return readFileSync(cacheFile);
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${end}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status} su ${url} (${start}-${end})`);
  const b = Buffer.from(await res.arrayBuffer());
  writeFileSync(cacheFile, b);
  return b;
}

const s2Head = await fetchRange(S2_URL, 0, 65535, path.join(s2Dir, 'head.bin'));
const s2 = parseTiff(s2Head);
if (s2.comp !== 8 || s2.spp !== 3) throw new Error(`Sentinel-2 formato inatteso: comp=${s2.comp} spp=${s2.spp}`);
const s2Cols = Math.ceil(s2.W / s2.tileW), s2Cache = new Map();

// Precarica le poche tessere (2×2) che coprono il riquadro del DEM.
const corners = [[x0, z0], [x0 + (nx - 1) * step, z0], [x0, z0 + (nz - 1) * step], [x0 + (nx - 1) * step, z0 + (nz - 1) * step]];
const utms = corners.map(([x, z]) => utm33(ORIGIN.lat - z / mLat, ORIGIN.lon + x / mLon));
const cMin = Math.floor((Math.min(...utms.map((p) => p[0])) - s2.tie[3]) / s2.scale[0]);
const cMax = Math.ceil((Math.max(...utms.map((p) => p[0])) - s2.tie[3]) / s2.scale[0]);
const rMin = Math.floor((s2.tie[4] - Math.max(...utms.map((p) => p[1]))) / s2.scale[1]);
const rMax = Math.ceil((s2.tie[4] - Math.min(...utms.map((p) => p[1]))) / s2.scale[1]);
for (let tr = Math.floor(rMin / s2.tileH); tr <= Math.floor(rMax / s2.tileH); tr++) {
  for (let tc = Math.floor(cMin / s2.tileW); tc <= Math.floor(cMax / s2.tileW); tc++) {
    const ti = tr * s2Cols + tc;
    const raw = await fetchRange(S2_URL, s2.offsets[ti], s2.offsets[ti] + s2.counts[ti] - 1, path.join(s2Dir, `tile_${ti}.bin`));
    const tile = inflateSync(raw);
    if (s2.pred === 2) unpred(tile, s2.tileW, s2.tileH, 3);
    s2Cache.set(ti, tile);
  }
}
console.log(`Sentinel-2 ${S2_ID}: caricate ${s2Cache.size} tessere COG (c=${cMin}..${cMax}, r=${rMin}..${rMax})`);

function s2At(E, N, out, o) {
  const c = Math.max(0, Math.min(s2.W - 1, Math.floor((E - s2.tie[3]) / s2.scale[0])));
  const r = Math.max(0, Math.min(s2.H - 1, Math.floor((s2.tie[4] - N) / s2.scale[1])));
  const tc = Math.floor(c / s2.tileW), tr = Math.floor(r / s2.tileH), tile = s2Cache.get(tr * s2Cols + tc);
  const k = ((r - tr * s2.tileH) * s2.tileW + (c - tc * s2.tileW)) * 3;
  out[o] = tile[k]; out[o + 1] = tile[k + 1]; out[o + 2] = tile[k + 2];
}

// Campiona 2×2 punti da 10 m per ogni pixel da 20 m (anti-aliasing naturale).
const s2RGB = new Uint8Array(W * H * 3);
const wcRGB = new Uint8Array(W * H * 3);
const isLand = new Uint8Array(W * H);
const counts = new Map();
const tmp = [0, 0, 0];

for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const di = Math.min(nx - 1, i * 2), dj = Math.min(nz - 1, j * 2);
    const demSea = dem[dj * nx + di] === SEA;
    let sr = 0, sg = 0, sb = 0, wWood = 0, wRock = 0, wCrop = 0, water = 0;
    for (const dz of [-5, 5]) for (const dx of [-5, 5]) {
      const x = x0 + i * OUT_STEP + dx, z = z0 + j * OUT_STEP + dz;
      const lat = ORIGIN.lat - z / mLat, lon = ORIGIN.lon + x / mLon;
      const cls = wcAt(lat, lon);
      if (!demSea) counts.set(cls, (counts.get(cls) ?? 0) + 1);
      if (cls === 80) water++;
      if (cls === 10) wWood += 1.0;
      else if (cls === 20) wWood += 0.55;
      else if (cls === 60) wRock += 1.0;
      else if (cls === 50) wRock += 0.6;
      else if (cls === 40) wCrop += 1.0;
      else if (cls === 30) wCrop += 0.8;
      else if (cls === 90) wCrop += 0.45;
      const [E, N] = utm33(lat, lon);
      s2At(E, N, tmp, 0);
      sr += tmp[0]; sg += tmp[1]; sb += tmp[2];
    }
    const idx = j * W + i, o = idx * 3;
    const land = !demSea && water < 3;
    isLand[idx] = land ? 1 : 0;
    s2RGB[o] = Math.round(sr / 4); s2RGB[o + 1] = Math.round(sg / 4); s2RGB[o + 2] = Math.round(sb / 4);
    wcRGB[o] = Math.round((wWood / 4) * 255);
    wcRGB[o + 1] = Math.round((wRock / 4) * 255);
    wcRGB[o + 2] = Math.round((wCrop / 4) * 255);
  }
}

// Dilata i pixel di terra verso il mare (12 passi) così il filtro bilineare lungo la costa non tira dentro il blu del mare.
let mask = Uint8Array.from(isLand);
for (let pass = 0; pass < 12; pass++) {
  const next = Uint8Array.from(mask), ns2 = Uint8Array.from(s2RGB), nwc = Uint8Array.from(wcRGB);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const idx = j * W + i;
    if (mask[idx]) continue;
    let r = 0, g = 0, b = 0, wr = 0, wg = 0, wb = 0, n = 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + dx, nj = j + dz;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni;
      if (!mask[nk]) continue;
      const no = nk * 3;
      r += s2RGB[no]; g += s2RGB[no + 1]; b += s2RGB[no + 2];
      wr += wcRGB[no]; wg += wcRGB[no + 1]; wb += wcRGB[no + 2]; n++;
    }
    if (!n) continue;
    const o = idx * 3;
    ns2[o] = Math.round(r / n); ns2[o + 1] = Math.round(g / n); ns2[o + 2] = Math.round(b / n);
    nwc[o] = Math.round(wr / n); nwc[o + 1] = Math.round(wg / n); nwc[o + 2] = Math.round(wb / n);
    next[idx] = 1;
  }
  mask = next; s2RGB.set(ns2); wcRGB.set(nwc);
}

// Riepilogo classi WorldCover su terraferma.
const NAMES = { 10: 'Bosco', 20: 'Macchia', 30: 'Prato/erba', 40: 'Coltivi', 50: 'Urbano', 60: 'Roccia/nudo', 80: 'Acqua', 90: 'Zone umide' };
const tot = [...counts.values()].reduce((a, b) => a + b, 0);
console.log('WorldCover su terraferma:');
for (const [c, n] of [...counts.entries()].sort((a, b) => b[1] - a[1]))
  console.log(`  ${String(c).padStart(2)} ${(NAMES[c] ?? '?').padEnd(12)} ${((n / tot) * 100).toFixed(1)}%`);

// Codifica PNG RGB in puro Node (filtro Sub per compressione migliore su mappe di biomi).
function encodePNG(rgb, w, h) {
  const crcT = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[i] = c; }
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => {
    const out = Buffer.alloc(12 + d.length);
    out.writeUInt32BE(d.length, 0); out.write(t, 4, 'ascii'); d.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + d.length)), 8 + d.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const ro = y * (1 + w * 3), so = y * w * 3;
    raw[ro] = 1; // Sub filter
    for (let x = 0; x < w * 3; x++) raw[ro + 1 + x] = (rgb[so + x] - (x >= 3 ? rgb[so + x - 3] : 0)) & 255;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Quantizza wcRGB a metà risoluzione (40 m/px, 326×226): i biomi scelgono le texture di dettaglio, il filtro bilineare
// sulla GPU sfuma le transizioni e il file pesa ~28 KB invece di 105 KB.
const WW = Math.ceil(W / 2), WH = Math.ceil(H / 2), wcHalf = new Uint8Array(WW * WH * 3);
for (let j = 0; j < WH; j++) for (let i = 0; i < WW; i++) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let dj = 0; dj < 2 && j * 2 + dj < H; dj++) for (let di = 0; di < 2 && i * 2 + di < W; di++) {
    const o = ((j * 2 + dj) * W + (i * 2 + di)) * 3; r += wcRGB[o]; g += wcRGB[o + 1]; b += wcRGB[o + 2]; n++;
  }
  const o = (j * WW + i) * 3;
  wcHalf[o] = Math.min(255, Math.round(r / n / 16) * 16);
  wcHalf[o + 1] = Math.min(255, Math.round(g / n / 16) * 16);
  wcHalf[o + 2] = Math.min(255, Math.round(b / n / 16) * 16);
}
const wcPng = encodePNG(wcHalf, WW, WH);
writeFileSync('public/data/terreno-wc.png', wcPng);

// Comprime delicatamente i tetti bianchi bruciati dal sole (> 205) verso pietra calda, così sotto gli edifici 3D
// sui fianchi di Casa Santa ed Erice il suolo non spara bianco.
for (let i = 0; i < s2RGB.length; i += 3) {
  const mx = Math.max(s2RGB[i], s2RGB[i + 1], s2RGB[i + 2]);
  if (mx > 200) {
    const k = (200 + (mx - 200) * 0.35) / mx;
    s2RGB[i] = Math.round(s2RGB[i] * k); s2RGB[i + 1] = Math.round(s2RGB[i + 1] * k); s2RGB[i + 2] = Math.round(s2RGB[i + 2] * k);
  }
}

// Codifica terreno-s2.jpg via Chromium (già presente in devDependencies): ~70 KB contro ~400 KB in PNG.
const s2Png = encodePNG(s2RGB, W, H);
const browser = await chromium.launch({ executablePath: `${os.homedir()}/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome` });
const page = await browser.newPage();
const b64 = await page.evaluate(async (pngB64) => {
  const img = new Image();
  img.src = 'data:image/png;base64,' + pngB64;
  await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.80).split(',')[1];
}, s2Png.toString('base64'));
await browser.close();
const s2Jpg = Buffer.from(b64, 'base64');
writeFileSync('public/data/terreno-s2.jpg', s2Jpg);

console.log(`Scritto public/data/terreno-s2.jpg (${(s2Jpg.length / 1024).toFixed(1)} KB, ${W}×${H}) e public/data/terreno-wc.png (${(wcPng.length / 1024).toFixed(1)} KB, ${WW}×${WH})`);
