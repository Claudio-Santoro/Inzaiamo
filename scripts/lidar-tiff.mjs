// Lettore delle tessere LiDAR MASE PST-A 2 m (CC BY 4.0): build-edifici-lidar.mjs e build-dem.mjs.
import { readFileSync } from 'node:fs';

// Parser GeoTIFF float32 strip non compresso (formato PST-A MASE 2x2).
export function loadFloatTiff(file) {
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
