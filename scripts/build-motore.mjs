// Motore a campioni (ticket 29): da una registrazione CC0 con giri che salgono, loop a giri costanti per il crossfade
// di src/audio.ts. Passi: 1) giri nel tempo (somma delle armoniche dell'ordine 1, con continuità tra i frame);
// 2) attorno a ogni istante scelto, la finestra viene "stirata" perché i giri restino fermi (fase che avanza costante);
// 3) il loop dura un numero intero di cicli motore (2 giri) e si chiude con una dissolvenza; 4) Opus mono 64 kbit/s.
// Uso: node scripts/build-motore.mjs <sorgente> <canale 0|1|mix> <cartella out> <prefisso> <t1,t2,…> [--traccia]
//      --traccia stampa solo i giri stimati ogni 0,1 s (per scegliere gli istanti).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [src, chan, outDir, prefix, times, flag] = process.argv.slice(2);
const R = 48000;
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', src, '-ac', '2', '-ar', String(R), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
const st = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), n = st.length / 2;
const x = new Float32Array(n);
for (let i = 0; i < n; i++) x[i] = chan === 'mix' ? (st[2 * i] + st[2 * i + 1]) / 2 : st[2 * i + Number(chan)];

// FFT radix-2 in place
function fft(re, im) {
  const N = re.length;
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < N; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
      const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
      re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
      const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
// 1) Giri: frame da 0,17 s ogni 25 ms; punteggio di F (giri/s) = somma delle ampiezze (log) a k·F, k = 1..12.
const W = 8192, NF = 32768, hop = 1200, df = R / NF;
const frames = [];
for (let s = 0; s + W < n; s += hop) {
  const re = new Float64Array(NF), im = new Float64Array(NF);
  for (let i = 0; i < W; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / W));
  fft(re, im);
  const mag = new Float64Array(NF / 8); for (let i = 0; i < mag.length; i++) mag[i] = Math.log(1e-9 + Math.hypot(re[i], im[i]));
  const at = (f) => { const b = f / df, i = Math.floor(b), u = b - i; return Math.max(mag[i] * (1 - u) + mag[i + 1] * u, mag[i - 1], mag[i + 2]); };
  const score = (F) => { let v = 0; for (let k = 1; k <= 12; k++) v += at(k * F); return v; };
  frames.push({ t: (s + W / 2) / R, score });
}
// Continuità: programmazione dinamica su F da 15 a 160 giri/s (900–9600 giri) a passi dell'1%, salto massimo 4% a frame.
const Fs = []; for (let F = 15; F <= 160; F *= 1.01) Fs.push(F);
let cost = Fs.map((F) => frames[0].score(F)), back = [];
for (let f = 1; f < frames.length; f++) {
  const sc = Fs.map((F) => frames[f].score(F)), nc = [], bk = [];
  for (let j = 0; j < Fs.length; j++) { let best = -Infinity, bj = j; for (let d = -4; d <= 4; d++) { const k = j + d; if (k >= 0 && k < Fs.length && cost[k] - Math.abs(d) * 0.5 > best) { best = cost[k] - Math.abs(d) * 0.5; bj = k; } } nc.push(best + sc[j]); bk.push(bj); }
  cost = nc; back.push(bk);
}
let j = cost.indexOf(Math.max(...cost)); const path_ = [j];
for (let f = back.length - 1; f >= 0; f--) { j = back[f][j]; path_.unshift(j); }
const track = frames.map((fr, i) => ({ t: fr.t, F: Fs[path_[i]] }));
const Fat = (t) => { let i = track.findIndex((p) => p.t >= t); if (i <= 0) return track[Math.max(0, i)].F; const a = track[i - 1], b = track[i]; return a.F + (b.F - a.F) * (t - a.t) / (b.t - a.t); };
if (flag === '--traccia') { for (let i = 0; i < track.length; i += 4) console.log(track[i].t.toFixed(1), Math.round(track[i].F * 60)); process.exit(0); }

// 2–3) Loop a giri costanti attorno a ogni istante.
fs.mkdirSync(outDir, { recursive: true });
const out = [];
for (const t of times.split(',').map(Number)) {
  const Fc = Fat(t), cyc = 2 / Fc;                // un ciclo motore = 2 giri
  const cycles = Math.max(4, Math.round(0.45 / cyc)), L = Math.round(cycles * cyc * R), X = Math.round(0.03 * R);
  // fase φ(t) = ∫F dt: il campione k d'uscita prende l'istante sorgente in cui φ = φ(t0) + Fc·k/R
  const t0 = t - (L + X) / R / 2 * 1, y = new Float32Array(L + X);
  let ts = t0, ph = 0, target = 0;
  for (let k = 0; k < L + X; k++) {
    target = Fc * k / R;
    while (ph < target) { const step = 1 / R; ph += Fat(ts) * step; ts += step; }
    const p = ts * R, i = Math.floor(p), u = p - i; y[k] = x[i] * (1 - u) + x[i + 1] * u;
  }
  // chiusura: la coda (dopo L) si dissolve sulla testa a potenza costante
  const loop = new Float32Array(L);
  for (let k = 0; k < L; k++) loop[k] = y[k];
  for (let k = 0; k < X; k++) { const a = k / X; loop[k] = y[L + k] * Math.cos(a * Math.PI / 2) + y[k] * Math.sin(a * Math.PI / 2); }
  const rpm = Math.round(Fc * 60), name = `${prefix}-${String(rpm).padStart(4, '0')}`;
  const wav = path.join(outDir, `${name}.f32`); fs.writeFileSync(wav, Buffer.from(loop.buffer));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(R), '-ac', '1', '-i', wav, '-af', 'highpass=f=40', '-c:a', 'libopus', '-b:a', '64k', path.join(outDir, `${name}.webm`)]);
  fs.unlinkSync(wav);
  out.push({ url: `${name}.webm`, rpm });
}
console.log(JSON.stringify(out));
