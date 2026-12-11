// Pagina audio.html (ticket 29): confronto ascoltabile sintesi (src/audio.ts) contro campioni registrati, peso dei
// campioni e CPU audio misurata con un OfflineAudioContext (20 s resi il più in fretta possibile: tempo / 20 s = quota
// di un core occupata dall'audio). Pagina di prova: nel gioco non entra.
import { createAudio, GEARS } from './audio';

// Campioni in public/audio-prova/ (licenze in CREDITS). Motore: loop a giri costanti, ripitchati e incrociati.
// Giri stimati dall'altezza dello scoppio (4 cilindri: 2 scoppi per giro), loop di 2 s con giunzione incrociata.
// C: Toyota Supra 6 cilindri turbo al banco prova (editboy23 #496171), 10 loop da 918 a 8 196 giri ricavati con
// scripts/build-motore.mjs dalla rampa di giri (stirata perché i giri restino fermi in ogni loop).
type Kind = 'synth' | 'samples' | 'supra';
const ENGINES: Record<'samples' | 'supra', { url: string; rpm: number }[]> = {
  samples: [
    { url: '/audio-prova/motore-0760.webm', rpm: 760 },
    { url: '/audio-prova/motore-2040.webm', rpm: 2040 },
    { url: '/audio-prova/motore-2450.webm', rpm: 2450 },
  ],
  supra: [918, 1451, 2424, 3249, 4292, 5033, 5961, 6689, 7569, 8196].map((rpm) => ({ url: `/audio-prova/supra-${String(rpm).padStart(4, '0')}.webm`, rpm })),
};
const CRASHES = ['lamiera-1', 'lamiera-2', 'lamiera-3', 'cofano', 'schianto-int', 'schianto-ext', 'rottami-1', 'rottami-2', 'rottami-3', 'crollo', 'vetro-1', 'vetro-2', 'vetro-3', 'faro', 'palo', 'cartello-1', 'cartello-2'].map((n) => `/audio-prova/${n}.webm`); // solo per il peso
const SKID = ''; // nessuna derapata CC0 verificata: nella prova B la derapata non si sente
const CREDITS = 'CC0 da Freesound: motore B microman502 #865228, motore C editboy23 #496171, urti: lamiera harrisonlace #798843, cofano LPA134 #329516, schianto PauliusI #346300 e #346299, vetri vestibule-door #669718, thecommondanger #587928, faro tonu.muzic #877216, rottami SamsterBirdies #587443, crollo xkeril #703247, palo colorsCrimsonTears #531378, cartelli robin.kaf #711881 e FolkaHarrie #209756. Opus 64 kbit/s mono.';

const $ = (id: string) => document.getElementById(id)!;
$('crediti').textContent = CREDITS || '—';

/** Giri come in audio.ts (senza il calo al cambio marcia). */
function rpmOf(v: number, gas: number) {
  let g = 1; while (g < GEARS.length - 1 && v > GEARS[g]) g++;
  const k = Math.max(0, Math.min(1, (v - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1])));
  return 850 + k * 5500 * (g === 1 ? 0.92 : 1) + gas * 480;
}

/** Motore a campioni: ogni loop suona a velocità rpm/giri registrati; i due loop più vicini si incrociano a potenza costante. */
function sampleEngine(ctx: BaseAudioContext, ENGINE: { rpm: number }[], bufs: AudioBuffer[], out: AudioNode) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.connect(out);
  const vol = ctx.createGain(); vol.connect(lp);
  const voices = bufs.map((b) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(vol); s.start();
    return { s, g };
  });
  let skid: GainNode | null = null;
  return {
    addSkid(b: AudioBuffer) { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; skid = ctx.createGain(); skid.gain.value = 0; s.connect(skid).connect(out); s.start(); },
    set(rpm: number, gas: number, slip: number, t = ctx.currentTime) {
      let i = 0; while (i < ENGINE.length - 2 && rpm > ENGINE[i + 1].rpm) i++;
      const a = ENGINE[i], b = ENGINE[Math.min(i + 1, ENGINE.length - 1)];
      const x = b === a ? 0 : Math.max(0, Math.min(1, (rpm - a.rpm) / (b.rpm - a.rpm)));
      voices.forEach((v, j) => {
        const w = j === i ? Math.cos(x * Math.PI / 2) : j === i + 1 ? Math.sin(x * Math.PI / 2) : 0;
        v.g.gain.setTargetAtTime(w, t, 0.03);
        v.s.playbackRate.setTargetAtTime(rpm / ENGINE[j].rpm, t, 0.03);
      });
      vol.gain.setTargetAtTime(0.25 + gas * 0.35, t, 0.04);
      lp.frequency.setTargetAtTime(1800 + gas * 6000, t, 0.04);
      skid?.gain.setTargetAtTime(Math.min(1, Math.max(0, slip - 2.2) / 7.5) * 0.6, t, 0.04);
    },
  };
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
const synth = createAudio(); // stesso motore del gioco: il suo AudioContext nasce al primo tocco

async function play(kind: Kind) {
  stopFn?.();
  const s = { v: 0 };
  let step: (t: number, dt: number) => void, cleanup = () => {};
  if (kind === 'synth') {
    synth.start(); await (synth.context() as AudioContext).resume();
    step = (t, dt) => { const { gas, slip } = drive(t, s, dt); synth.update(s.v, gas, slip); };
  } else {
    const list = ENGINES[kind];
    live ??= new AudioContext(); await live.resume();
    const out = live.createGain(); out.connect(comp(live));
    const eng = sampleEngine(live, list, await Promise.all(list.map((e) => load(live!, e.url))), out);
    if (SKID) eng.addSkid(await load(live, SKID));
    step = (t, dt) => { const { gas, slip } = drive(t, s, dt); eng.set(rpmOf(s.v, gas), gas, slip); };
    cleanup = () => out.disconnect();
  }
  const t0 = performance.now(); // dopo il caricamento dei campioni
  let last = t0, raf = 0;
  const tick = (now: number) => {
    const t = (now - t0) / 1000; step(t, (now - last) / 1000); last = now;
    if (t < 10) raf = requestAnimationFrame(tick); else stopFn?.();
  };
  raf = requestAnimationFrame(tick);
  stopFn = () => { cancelAnimationFrame(raf); cleanup(); if (kind === 'synth') void (synth.context() as AudioContext).suspend(); stopFn = null; }; // sospeso: a riposo il motore resterebbe al minimo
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
  synth.start(); await (synth.context() as AudioContext).resume(); URTI[b.dataset.urto!](synth);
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
  if (kind === 'synth') {
    const a = createAudio(() => off); a.start(); a.update(30, 1, 6, true, 0.5);
    a.rivals([{ d: 8, pan: -0.5, v: 40 }, { d: 20, pan: 0.3, v: 35 }, { d: 40, pan: 0, v: 30 }]); // gara: 3 rivali udibili
  } else {
    const list = ENGINES[kind];
    const eng = sampleEngine(off, list, await Promise.all(list.map((e) => load(off, e.url))), comp(off));
    if (SKID) eng.addSkid(await load(off, SKID));
    eng.set(5200, 1, 6, 0);
  }
  const t = performance.now(); await off.startRendering();
  return performance.now() - t;
}
$('misura').onclick = async () => {
  $('cpu').textContent = '…';
  const rows: string[] = [];
  for (const k of ['synth', 'samples', 'supra'] as const) {
    const ms = await measure(k);
    rows.push(`${{ synth: 'A · Sintesi / Synth', samples: 'B · Campioni / Samples', supra: 'C · Supra' }[k]}: ${Math.round(ms)} ms per ${SEC} s → ${(ms / SEC / 10).toFixed(2)}% di un core / of a core`);
  }
  $('cpu').textContent = `${rows.join('\n')}\n${navigator.hardwareConcurrency ?? '?'} core · ${navigator.userAgent}`;
};
