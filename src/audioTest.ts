// Pagina audio.html (ticket 29): confronto ascoltabile sintesi (src/audio.ts) contro campioni registrati, peso dei
// campioni e CPU audio misurata con un OfflineAudioContext (20 s resi il più in fretta possibile: tempo / 20 s = quota
// di un core occupata dall'audio). Pagina di prova: nel gioco non entra.
import { createAudio, engineUrl, ENGINE_RPM, GEARS, sampleEngine } from './audio';
import type { CarId } from './carModel';

// Campioni in public/audio-prova/ (licenze in CREDITS). Motore: loop a giri costanti, ripitchati e incrociati.
// Giri stimati dall'altezza dello scoppio (4 cilindri: 2 scoppi per giro), loop di 2 s con giunzione incrociata.
// C: Toyota Supra 6 cilindri turbo al banco prova (editboy23 #496171), 10 loop da 918 a 8 196 giri ricavati con
// scripts/build-motore.mjs dalla rampa di giri (stirata perché i giri restino fermi in ogni loop).
type Kind = 'synth' | 'samples' | 'supra' | CarId; // un'auto = il gioco com'è, col timbro di quell'auto
const isCar = (k: Kind): k is CarId => ['fuat', 'porcedes', 'masuki', 'tanky'].includes(k);
const ENGINES: Record<'samples' | 'supra', { url: string; rpm: number }[]> = {
  samples: [
    { url: '/audio-prova/motore-0760.webm', rpm: 760 },
    { url: '/audio-prova/motore-2040.webm', rpm: 2040 },
    { url: '/audio-prova/motore-2450.webm', rpm: 2450 },
  ],
  supra: ENGINE_RPM.map((rpm) => ({ url: engineUrl(rpm), rpm })),
};
const CRASHES = ['colpo-1', 'colpo-2', 'lamiera-1', 'lamiera-2', 'lamiera-3', 'schianto', 'detriti', 'vetro-1', 'vetro-2', 'vetro-3', 'faro', 'palo-1'].map((n) => `/audio-prova/${n}.webm`); // solo per il peso
const CREDITS = 'CC0 da Freesound: motore B microman502 #865228, motore C editboy23 #496171, urti: scuolabus kyles #451665, schianto craigsmith #675901, detriti craigsmith #675844, palo yfjesse #734237, faro tonu.muzic #877216. Opus 64 kbit/s mono.';

const $ = (id: string) => document.getElementById(id)!;
$('crediti').textContent = CREDITS || '—';

/** Giri come in audio.ts (senza il calo al cambio marcia). */
function rpmOf(v: number, gas: number) {
  let g = 1; while (g < GEARS.length - 1 && v > GEARS[g]) g++;
  const k = Math.max(0, Math.min(1, (v - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1])));
  return 850 + k * 5500 * (g === 1 ? 0.92 : 1) + gas * 480;
}

const cache = new Map<string, ArrayBuffer>();
const load = async (ctx: BaseAudioContext, url: string) => {
  if (!cache.has(url)) cache.set(url, await (await fetch(url)).arrayBuffer());
  return ctx.decodeAudioData(cache.get(url)!.slice(0));
};

/** La guida di prova: 0–6,5 s gas pieno nelle marce, 6,5–8 s rilascio, 8–10 s derapata. */
function drive(t: number, s: { v: number }, dt: number) {
  const gas = t < 6.5 ? 1 : t < 8 ? 0 : 0.6, slip = t >= 8 ? 7 : 0;
  s.v = Math.max(0, s.v + (gas * 7 * (1 - s.v / 55) - 1.2) * dt);
  return { gas, slip };
}

let live: AudioContext | null = null, stopFn: (() => void) | null = null;
const comp = (ctx: BaseAudioContext) => {
  const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; c.ratio.value = 4; c.connect(ctx.destination); return c;
};
const synth = createAudio(undefined, false); // A: la sintesi del gioco; il suo AudioContext nasce al primo tocco
const game = createAudio(); // il gioco com'è: motore C col timbro dell'auto, urti registrati

async function play(kind: Kind) {
  stopFn?.();
  const s = { v: 0 };
  let step: (t: number, dt: number) => void, cleanup = () => {};
  const a = kind === 'synth' ? synth : isCar(kind) ? game : null;
  if (a) {
    a.start(); await (a.context() as AudioContext).resume();
    if (isCar(kind)) { game.setCar(kind); for (let i = 0; i < 50 && !game.engineReady(); i++) await new Promise((r) => setTimeout(r, 100)); }
    step = (t, dt) => { const { gas, slip } = drive(t, s, dt); a.update(s.v, gas, slip); };
  } else {
    if (kind === 'synth' || isCar(kind)) return; // per TypeScript: qui restano B e C
    const list = ENGINES[kind];
    live ??= new AudioContext(); await live.resume();
    const out = live.createGain(); out.connect(comp(live));
    const eng = sampleEngine(live, list.map((e) => e.rpm), await Promise.all(list.map((e) => load(live!, e.url))), out);
    step = (t, dt) => { const { gas } = drive(t, s, dt); eng.set(rpmOf(s.v, gas), gas); };
    cleanup = () => out.disconnect();
  }
  const t0 = performance.now(); // dopo il caricamento dei campioni
  let last = t0, raf = 0;
  const tick = (now: number) => {
    const t = (now - t0) / 1000; step(t, (now - last) / 1000); last = now;
    if (t < 10) raf = requestAnimationFrame(tick); else stopFn?.();
  };
  raf = requestAnimationFrame(tick);
  stopFn = () => { cancelAnimationFrame(raf); cleanup(); if (a) void (a.context() as AudioContext).suspend(); stopFn = null; }; // sospeso: a riposo il motore resterebbe al minimo
}

// Urti: gli stessi suoni del gioco (src/audio.ts), uno per tipo. Al primo tocco i file arrivano in ~1 s: prima suona la sintesi.
const URTI: Record<string, (a: typeof synth) => void> = {
  leggero: (a) => a.crash(0.2), medio: (a) => a.crash(0.5), forte: (a) => a.crash(0.95), distrutta: (a) => { a.crash(1); a.wreck(); },
  sfondato: (a) => a.glass(true), incrinato: (a) => a.glass(false), palo: (a) => a.pole(),
};

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-play]')) b.onclick = () => {
  const k = b.dataset.play!;
  if (k === 'stop') stopFn?.(); else void play(k as Kind);
};
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-urto]')) b.onclick = async () => {
  game.start(); await (game.context() as AudioContext).resume(); URTI[b.dataset.urto!](game);
};

// Peso: sintesi 0 KB; motori B e C e urti = somma dei file.
void (async () => {
  const kb = async (urls: string[]) => { let tot = 0; for (const u of urls) tot += (await (await fetch(u)).arrayBuffer()).byteLength; return `${(tot / 1024).toFixed(0)} KB (${urls.length} file)`; };
  $('peso').textContent = `Sintesi / Synth: 0 KB\nMotore B / Engine B: ${await kb(ENGINES.samples.map((e) => e.url))}\nMotore C / Engine C: ${await kb(ENGINES.supra.map((e) => e.url))}\nUrti / Crashes: ${await kb(CRASHES)}`;
})();

// CPU: 20 s offline, tutto acceso.
const SEC = 20, RATE = 48000;
async function measure(kind: Kind) {
  const off = new OfflineAudioContext(2, SEC * RATE, RATE);
  if (kind === 'synth' || isCar(kind)) { // il gioco intero: motore, gomme, vento, boost e 3 rivali udibili in gara
    const a = createAudio(() => off, kind !== 'synth'); a.start();
    for (let i = 0; i < 50 && kind !== 'synth' && !a.engineReady(); i++) await new Promise((r) => setTimeout(r, 100));
    if (isCar(kind)) a.setCar(kind);
    a.update(30, 1, 6, true, 0.5);
    a.rivals([{ d: 8, pan: -0.5, v: 40 }, { d: 20, pan: 0.3, v: 35 }, { d: 40, pan: 0, v: 30 }]);
  } else {
    const list = ENGINES[kind];
    const eng = sampleEngine(off, list.map((e) => e.rpm), await Promise.all(list.map((e) => load(off, e.url))), comp(off));
    eng.set(5200, 1, 1, 0);
  }
  const t = performance.now(); await off.startRendering();
  return performance.now() - t;
}
$('misura').onclick = async () => {
  $('cpu').textContent = '…';
  const rows: string[] = [];
  for (const k of ['synth', 'samples', 'supra', 'tanky'] as const) {
    const ms = await measure(k);
    rows.push(`${{ synth: 'Gioco con la sintesi / Game with synth', samples: 'B · solo motore / engine only', supra: 'C · solo motore / engine only', tanky: 'Gioco con C / Game with C' }[k]}: ${Math.round(ms)} ms per ${SEC} s → ${(ms / SEC / 10).toFixed(2)}% di un core / of a core`);
  }
  $('cpu').textContent = `${rows.join('\n')}\n${navigator.hardwareConcurrency ?? '?'} core · ${navigator.userAgent}`;
};
