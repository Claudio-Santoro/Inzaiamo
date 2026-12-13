// Motore audio Web Audio multi-strato (sintesi, più 4 urti registrati da 39 KB; compressore finale contro clipping):
// - profili motore distinti per auto (Fuat brillante 4 cil. anni '80 vs Masuki 4x4 corposo e ruvido), con cambio marcia,
//   saturazione di scarico, formanti risonanti, burble in rilascio e turbina boost;
// - derapata a 3 strati (due bande risonanti modulate da slip/velocità + attrito asfalto + spruzzo d'acqua sul bagnato);
// - scontri stratificati (sub-bass punch + lamiera registrata + detriti/vetri) e pali tubolari distinti.
// - bus Motore (anche rivali ed elicottero) ed Effetti, con volumi dal menu; il motore si abbassa di 6 dB negli urti;
// - rivali in gara: i 3 più vicini, un motore semplice ciascuno, a destra/sinistra e più cupi da lontano;
// - rotore dell'elicottero (ticket 48): soffio battuto dalle pale più fischio della turbina.
// Parte al primo tasto o tocco (requisito browser); M = muto.
import { assetUrl, onAppPause, storage } from './platform';
import type { CarId } from './carModel';

export const GEARS = [0, 11, 20, 29, 39, 50, 64]; // m/s a cui cambia marcia
// Urti registrati (ticket 29), tutti CC0 da Freesound (fonti e tagli in assets/master/audio/CREDITS.md), Opus mono,
// ~110 KB scaricati dopo il primo tocco. Lamiera e vetri: uno scuolabus vero distrutto con un muletto (kyles #451665);
// schianto forte: auto contro auto con vetri, effetto da film (Sunset Editorial Library, craigsmith #675901);
// palo e cartello: lamiera dello scuolabus più un corrimano d'acciaio che risuona (yfjesse #734237); faro, detriti.
// Per tipo: leggero = colpo; medio = lamiera schiacciata; forte = lamiera grossa o schianto, più vetri; distrutta = detriti.
// Finché non ci sono, o se il browser non decodifica Opus, resta la sintesi.
// ponytail: niente ripiego AAC per i Safari che non decodificano Opus in Web Audio: lì resta la sintesi.
const LIGHT = ['colpo-1', 'colpo-2'] as const, MEDIUM = ['lamiera-2', 'lamiera-3'] as const, HEAVY = ['lamiera-1', 'schianto'] as const;
const GLASS = ['vetro-1', 'vetro-2', 'vetro-3'] as const;
const SFX = [...LIGHT, ...MEDIUM, ...HEAVY, ...GLASS, 'palo-1', 'detriti', 'faro'] as const;
type Sfx = (typeof SFX)[number];
// Motore (ticket 29): Toyota Supra 6 cilindri turbo al banco prova (editboy23 #496171, CC0), 10 loop a giri fermi
// ricavati con scripts/build-motore.mjs, 49 KB. Stessi loop per tutte le auto, timbro per auto da PROFILES (vedi update).
export const ENGINE_RPM = [918, 1451, 2424, 3249, 4292, 5033, 5961, 6689, 7569, 8196];
export const engineUrl = (rpm: number) => `/audio-prova/supra-${String(rpm).padStart(4, '0')}.webm`;

/** Carattere del motore registrato per auto: altezza, passa-alto (Hz), passa-basso (fattore), risonanza (Hz, dB),
 *  saturazione (0 = niente), volume (misurato perché le quattro auto escano allo stesso livello, ~-15 dB a gas 0,8).
 *  Valori forti di proposito: con ritocchi piccoli le quattro auto suonavano uguali. */
export type EngineTone = { pitch: number; hp: number; lp: number; formant: number; formantDb: number; drive: number; gain: number };

/** Motore a campioni: ogni loop suona a velocità giri/giri registrati; i due loop più vicini si incrociano a potenza
 *  costante, poi saturazione → passa-alto → risonanza → passa-basso col carattere dell'auto. */
export function sampleEngine(ctx: BaseAudioContext, rpms: number[], bufs: AudioBuffer[], out: AudioNode) {
  const level = ctx.createGain(); level.connect(out);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.connect(level);
  const form = ctx.createBiquadFilter(); form.type = 'peaking'; form.Q.value = 1.3; form.gain.value = 0; form.connect(lp);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 30; hp.connect(form);
  const sat = ctx.createWaveShaper(); sat.oversample = '2x'; sat.connect(hp);
  const vol = ctx.createGain(); vol.connect(sat);
  const voices = bufs.map((b) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(vol); s.start();
    return { s, g };
  });
  let tone: EngineTone = { pitch: 1, hp: 30, lp: 1, formant: 1000, formantDb: 0, drive: 0, gain: 1 }, drive = 1;
  return {
    tone(t: EngineTone) {
      tone = t; hp.frequency.value = t.hp; form.frequency.value = t.formant; form.gain.value = t.formantDb;
      sat.curve = t.drive ? makeDistortionCurve(t.drive) : null;
      drive = 1 / (1 + t.drive * 0.12); level.gain.value = t.gain; // ingresso della saturazione, livello d'uscita
    },
    set(rpm: number, gas: number, gain = 1, t = ctx.currentTime) {
      const r = rpm * tone.pitch;
      let i = 0; while (i < rpms.length - 2 && r > rpms[i + 1]) i++;
      const x = Math.max(0, Math.min(1, (r - rpms[i]) / (rpms[i + 1] - rpms[i])));
      voices.forEach((v, j) => {
        v.g.gain.setTargetAtTime(j === i ? Math.cos(x * Math.PI / 2) : j === i + 1 ? Math.sin(x * Math.PI / 2) : 0, t, 0.03);
        v.s.playbackRate.setTargetAtTime(r / rpms[j], t, 0.03);
      });
      vol.gain.setTargetAtTime((0.25 + gas * 0.35) * gain * drive, t, 0.04);
      lp.frequency.setTargetAtTime((1800 + gas * 6000) * tone.lp, t, 0.04);
    },
  };
}
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

// Volumi Motore ed Effetti (menu, ticket 29): passi da 25%, salvati in storage.
export type Bus = 'motore' | 'effetti';
const VOL_KEY = (b: Bus) => `inzaiamo.vol.${b}`;
const RIVAL_VOICES = 3;
/** Un rivale udibile: distanza (m), posizione destra-sinistra (-1..1) e velocità (m/s). */
export type RivalSound = { d: number; pan: number; v: number };

type CarSoundProfile = {
  basePitch: number;     // moltiplicatore frequenza base motore
  subRatio: number;      // rapporto sub-armonica (0.5 = ottava sotto)
  subGain: number;       // peso sub-armonica (più alta su 4x4/berline)
  harmRatio: number;     // rapporto armonica alta (es. 1.5 o 2.0)
  harmGain: number;      // peso armonica alta
  drive: number;         // saturazione scarico (WaveShaper)
  formant1: number;      // risonanza vano motore bassa (Hz)
  formant2: number;      // risonanza scarico medio-alta (Hz)
  cutoffBase: number;    // apertura base passa-basso (Hz)
  cutoffGas: number;     // apertura passa-basso col gas (Hz)
  whineGain: number;     // ronzio meccanico trasmissione / 4x4
  burble: number;        // scoppiettio in rilascio del gas
  rec: EngineTone;       // carattere del motore registrato (sampleEngine)
};

const PROFILES: Record<CarId, CarSoundProfile> = {
  // Fuat (utilitaria 4 cil. anni '80): timbro brillante, nervoso, armoniche medio-alte e scoppiettio in rilascio.
  fuat: {
    basePitch: 1.08, subRatio: 0.5, subGain: 0.34, harmRatio: 2.0, harmGain: 0.28,
    drive: 2.8, formant1: 390, formant2: 1180, cutoffBase: 360, cutoffGas: 2600, whineGain: 0.03, burble: 0.9,
    rec: { pitch: 1.3, hp: 260, lp: 0.8, formant: 1300, formantDb: 9, drive: 2.5, gain: 1.08 }, // sottile, nasale, ronzante
  },
  // Porcedes (hatchback sportiva 2.0 turbo): scarico pieno e aggressivo, spinta in alto, fischio turbo e scoppiettio deciso in rilascio.
  porcedes: {
    basePitch: 0.96, subRatio: 0.5, subGain: 0.50, harmRatio: 2.0, harmGain: 0.36,
    drive: 3.8, formant1: 270, formant2: 920, cutoffBase: 320, cutoffGas: 2900, whineGain: 0.055, burble: 1.3,
    rec: { pitch: 1.12, hp: 80, lp: 1.3, formant: 2600, formantDb: 7, drive: 4, gain: 0.79 }, // ruvida, raschiante
  },
  // Masuki (fuoristrada 4x4): timbro più basso, pieno e ruvido, scarico caldo e nota meccanica 4x4.
  masuki: {
    basePitch: 0.76, subRatio: 0.5, subGain: 0.68, harmRatio: 1.5, harmGain: 0.22,
    drive: 4.4, formant1: 185, formant2: 560, cutoffBase: 240, cutoffGas: 1750, whineGain: 0.065, burble: 0.45,
    rec: { pitch: 0.78, hp: 30, lp: 0.45, formant: 130, formantDb: 9, drive: 1.5, gain: 0.77 }, // cupa, rimbombante
  },
  // Tanky (berlina sportiva V6): rombo basso e rotondo, meno ruvido della Masuki, poco fischio e poco scoppiettio.
  tanky: {
    basePitch: 0.84, subRatio: 0.5, subGain: 0.58, harmRatio: 1.5, harmGain: 0.30,
    drive: 3.2, formant1: 220, formant2: 760, cutoffBase: 280, cutoffGas: 2300, whineGain: 0.035, burble: 0.7,
    rec: { pitch: 1, hp: 35, lp: 1, formant: 1000, formantDb: 0, drive: 0, gain: 2.16 }, // il 6 cilindri registrato com'è
  },
};

function makeDistortionCurve(amount: number) {
  const n = 256, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

/** `makeCtx`: per la pagina di prova audio (ticket 29), che misura la CPU con un OfflineAudioContext. */
/** `samples` false: solo sintesi (la prova A della pagina audio). */
export function createAudio(makeCtx: () => BaseAudioContext = () => new AudioContext(), samples = true) {
  let ctx: BaseAudioContext | null = null, muted = storage.get('inzaiamo.muto') === '1';
  let profile: CarSoundProfile = PROFILES.fuat;
  let master: GainNode, engBus: GainNode, fxBus: GainNode;
  const vol = { motore: 1, effetti: 1 } as Record<Bus, number>;
  for (const b of ['motore', 'effetti'] as Bus[]) { const v = Number(storage.get(VOL_KEY(b)) ?? 1); vol[b] = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; }
  let rivalVoices: { osc: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }[] = [];
  let rotorGain: GainNode, rotorLfo: OscillatorNode, rotorWhine: OscillatorNode;
  let plugRotor = (_on: boolean) => {}, plugRivals = (_on: boolean) => {};
  // Rotore e rivali si collegano solo quando servono e si scollegano dopo 1 s di silenzio: scollegati, la CPU audio
  // non li calcola (rotore + 3 rivali sempre collegati: da ~7% a ~10% di un core su PC).
  const plug = (node: AudioNode, dest: AudioNode) => {
    let on = false, quietAt = -1;
    return (want: boolean) => {
      const now = ctx!.currentTime;
      if (want) { quietAt = -1; if (!on) { node.connect(dest); on = true; } }
      else if (on) { if (quietAt < 0) quietAt = now; else if (now - quietAt > 1) { node.disconnect(); on = false; } }
    };
  };
  let engA: OscillatorNode, engB: OscillatorNode, engC: OscillatorNode, engWhine: OscillatorNode;
  let eng: ReturnType<typeof sampleEngine> | null = null; // motore registrato, quando i loop sono arrivati
  let engBGain: GainNode, engCGain: GainNode, engWhineGain: GainNode;
  let engShaper: WaveShaperNode, engForm1: BiquadFilterNode, engForm2: BiquadFilterNode, engFilter: BiquadFilterNode, engGain: GainNode;
  let boostOsc: OscillatorNode, boostOscGain: GainNode, boostNoiseGain: GainNode, boostFilter: BiquadFilterNode;
  let skidF1: BiquadFilterNode, skidF2: BiquadFilterNode, skidLow: BiquadFilterNode, skidGain: GainNode, skidLowGain: GainNode;
  let wetSprayF: BiquadFilterNode, wetSprayGain: GainNode;
  let windFilter: BiquadFilterNode, windGain: GainNode;
  let noise: AudioBuffer;
  let lastGear = 1, lastGas = 0, shiftDip = 0, burbleCd = 0, lowTimer = 0;
  const sfx = new Map<Sfx, AudioBuffer>();
  /** Suona un urto registrato (volume, velocità ± variazione casuale, ritardo); false se non è ancora arrivato. */
  const shot = (name: Sfx, gain: number, rate = 1, delay = 0) => {
    const b = sfx.get(name);
    if (!ctx || !b) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = gain;
    s.connect(g).connect(fxBus); s.start(ctx.currentTime + delay);
    return true;
  };

  const applyProfile = () => {
    if (!ctx) return;
    const now = ctx.currentTime;
    engBGain.gain.setTargetAtTime(profile.subGain, now, 0.05);
    engCGain.gain.setTargetAtTime(profile.harmGain, now, 0.05);
    engForm1.frequency.setTargetAtTime(profile.formant1, now, 0.05);
    engForm2.frequency.setTargetAtTime(profile.formant2, now, 0.05);
    engShaper.curve = makeDistortionCurve(profile.drive);
  };

  const start = () => {
    if (ctx) return;
    ctx = makeCtx();
    // Compressore leggero finale: suono pieno e definito senza mai andare in clipping durante urti multipli.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.14;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.65;
    master.connect(comp).connect(ctx.destination);
    engBus = ctx.createGain(); engBus.gain.value = vol.motore; engBus.connect(master);
    fxBus = ctx.createGain(); fxBus.gain.value = vol.effetti; fxBus.connect(master);

    // Motore multi-oscillatore → saturazione scarico → 2 formanti risonanti → passa-basso dinamico → master.
    engShaper = ctx.createWaveShaper(); engShaper.oversample = '2x';
    engForm1 = ctx.createBiquadFilter(); engForm1.type = 'peaking'; engForm1.Q.value = 2.2; engForm1.gain.value = 5.5;
    engForm2 = ctx.createBiquadFilter(); engForm2.type = 'peaking'; engForm2.Q.value = 2.6; engForm2.gain.value = 4.0;
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.Q.value = 2.4;
    engGain = ctx.createGain(); engGain.gain.value = 0;

    engA = ctx.createOscillator(); engA.type = 'sawtooth';
    engB = ctx.createOscillator(); engB.type = 'triangle';
    engC = ctx.createOscillator(); engC.type = 'sawtooth';
    engWhine = ctx.createOscillator(); engWhine.type = 'sine';
    engBGain = ctx.createGain(); engCGain = ctx.createGain(); engWhineGain = ctx.createGain(); engWhineGain.gain.value = 0;

    engA.connect(engShaper);
    engB.connect(engBGain).connect(engShaper);
    engC.connect(engCGain).connect(engShaper);
    engShaper.connect(engForm1).connect(engForm2).connect(engFilter).connect(engGain).connect(engBus);
    engWhine.connect(engWhineGain).connect(engBus);
    engA.start(); engB.start(); engC.start(); engWhine.start();

    // Rumore rosa/bianco leggermente ammorbidito per gomme, vento, spruzzi d'acqua e urti.
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let b0 = 0, b1 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.85 * b0 + w * 0.15;
      b1 = 0.55 * b1 + w * 0.45;
      d[i] = Math.max(-1, Math.min(1, w * 0.55 + b1 * 0.35 + b0 * 0.25));
    }
    const loop = (dest: AudioNode) => { const s = ctx!.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(dest); s.start(); };

    // Derapata a 3 strati: due risonanze acute modulate (gomma) + attrito basso asfalto + spruzzo acqua sul bagnato.
    skidF1 = ctx.createBiquadFilter(); skidF1.type = 'bandpass'; skidF1.frequency.value = 1180; skidF1.Q.value = 7.5;
    skidF2 = ctx.createBiquadFilter(); skidF2.type = 'bandpass'; skidF2.frequency.value = 2150; skidF2.Q.value = 9.0;
    skidGain = ctx.createGain(); skidGain.gain.value = 0;
    const skidMix2 = ctx.createGain(); skidMix2.gain.value = 0.6;
    skidF1.connect(skidGain); skidF2.connect(skidMix2).connect(skidGain); skidGain.connect(fxBus);
    loop(skidF1); loop(skidF2);

    skidLow = ctx.createBiquadFilter(); skidLow.type = 'bandpass'; skidLow.frequency.value = 460; skidLow.Q.value = 1.6;
    skidLowGain = ctx.createGain(); skidLowGain.gain.value = 0;
    skidLow.connect(skidLowGain).connect(fxBus); loop(skidLow);

    wetSprayF = ctx.createBiquadFilter(); wetSprayF.type = 'bandpass'; wetSprayF.frequency.value = 2700; wetSprayF.Q.value = 0.9;
    wetSprayGain = ctx.createGain(); wetSprayGain.gain.value = 0;
    wetSprayF.connect(wetSprayGain).connect(fxBus); loop(wetSprayF);

    // Boost: fischio turbina + soffio di scarico filtrato.
    boostOsc = ctx.createOscillator(); boostOsc.type = 'triangle';
    boostOscGain = ctx.createGain(); boostOscGain.gain.value = 0;
    boostOsc.connect(boostOscGain).connect(engBus); boostOsc.start();
    boostFilter = ctx.createBiquadFilter(); boostFilter.type = 'bandpass'; boostFilter.frequency.value = 900; boostFilter.Q.value = 1.8;
    boostNoiseGain = ctx.createGain(); boostNoiseGain.gain.value = 0;
    boostFilter.connect(boostNoiseGain).connect(engBus); loop(boostFilter);

    // Vento aerodinamico.
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 450;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windFilter.connect(windGain).connect(fxBus); loop(windFilter);

    // Rivali: dente di sega → passa-basso (più cupo da lontano) → volume → destra/sinistra. Spenti finché non servono.
    const rivalBus = ctx.createGain(); plugRivals = plug(rivalBus, engBus);
    rivalVoices = Array.from({ length: RIVAL_VOICES }, () => {
      const osc = ctx!.createOscillator(), filter = ctx!.createBiquadFilter(), gain = ctx!.createGain(), pan = ctx!.createStereoPanner();
      osc.type = 'sawtooth'; filter.type = 'lowpass'; filter.Q.value = 1.2; gain.gain.value = 0;
      osc.connect(filter).connect(gain).connect(pan).connect(rivalBus); osc.start();
      return { osc, filter, gain, pan };
    });

    // Rotore: rumore cupo battuto a ~19 Hz (4 pale) da un dente di sega sul guadagno, più la turbina.
    const rotorF = ctx.createBiquadFilter(); rotorF.type = 'lowpass'; rotorF.frequency.value = 650;
    const rotorAmp = ctx.createGain(); rotorAmp.gain.value = 0.5;
    rotorLfo = ctx.createOscillator(); rotorLfo.type = 'sawtooth'; rotorLfo.frequency.value = 19;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = -0.5; // da 0 (subito dopo il colpo di pala) a 1
    rotorLfo.connect(lfoDepth).connect(rotorAmp.gain); rotorLfo.start();
    rotorGain = ctx.createGain(); rotorGain.gain.value = 0;
    rotorF.connect(rotorAmp).connect(rotorGain); loop(rotorF); plugRotor = plug(rotorGain, engBus);
    rotorWhine = ctx.createOscillator(); rotorWhine.type = 'sine'; rotorWhine.frequency.value = 1450;
    const whineG = ctx.createGain(); whineG.gain.value = 0.05;
    rotorWhine.connect(whineG).connect(rotorGain); rotorWhine.start();

    applyProfile();
    const c = ctx;
    // Motore registrato: finché i loop non arrivano suona la sintesi, poi gli oscillatori si fermano (niente CPU doppia).
    if (samples) void Promise.all(ENGINE_RPM.map(async (r) => c.decodeAudioData(await (await fetch(assetUrl(engineUrl(r)))).arrayBuffer())))
      .then((bufs) => { eng = sampleEngine(c, ENGINE_RPM, bufs, engBus); eng.tone(profile.rec); engGain.gain.value = 0; for (const o of [engA, engB, engC]) o.stop(); }, () => {});
    for (const n of SFX) void fetch(assetUrl(`/audio-prova/${n}.webm`)).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).then((b) => sfx.set(n, b), () => {});
  };

  // Sblocco: col dito il gesto valido è pointerup, non pointerdown (HTML, "activation-triggering input event"; ticket 29).
  const UNLOCK = ['keydown', 'pointerdown', 'pointerup'];
  for (const ev of UNLOCK) addEventListener(ev, start, { once: true });
  // Ciclo di vita (ticket 29): in background l'audio si ferma (su Android il motore suonava a schermo spento); torna
  // alla pagina visibile o al primo tocco, anche dopo una chiamata su iOS (stato 'interrupted').
  const live = () => (ctx instanceof AudioContext ? ctx : null);
  onAppPause(() => void live()?.suspend());
  const wake = () => { const c = live(); if (c && c.state !== 'running' && !document.hidden) void c.resume(); };
  for (const ev of UNLOCK) addEventListener(ev, wake);
  document.addEventListener('visibilitychange', wake);

  // Breve scoppiettio/burble di scarico in rilascio ad alti giri.
  const triggerBurble = (intensity: number) => {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const t = now + i * (0.055 + Math.random() * 0.045);
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = profile.formant1 * (0.65 + Math.random() * 0.4); f.Q.value = 2.8;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14 * intensity, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      s.connect(f).connect(g).connect(engBus);
      s.start(t); s.stop(t + 0.08);
    }
  };

  /** Lamiera sintetica (prima che arrivino i campioni): rumore sagomato + risonanza metallica breve. */
  const crunch = (kk: number) => {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const delay of [0, 0.042]) {
      const t = now + delay;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = (delay === 0 ? 780 : 1450) + kk * 1400; f.Q.value = 1.4;
      const amp = (delay === 0 ? 0.65 : 0.42) * kk;
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18 + kk * 0.35);
      s.connect(f).connect(g).connect(fxBus); s.start(t); s.stop(t + 0.65);
    }
    // Risonanza metallica breve (telaio/paraurti)
    const m1 = ctx.createOscillator(), m2 = ctx.createOscillator(), mg = ctx.createGain();
    m1.type = 'square'; m2.type = 'triangle';
    m1.frequency.setValueAtTime(240 + Math.random() * 70, now); m1.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    m2.frequency.setValueAtTime(530 + Math.random() * 140, now); m2.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    mg.gain.setValueAtTime(0.24 * kk, now); mg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    m1.connect(mg); m2.connect(mg); mg.connect(fxBus);
    m1.start(now); m2.start(now); m1.stop(now + 0.18); m2.stop(now + 0.18);
  };

  return {
    start,
    context: () => ctx,
    muted: () => muted,
    /** Audio sì/no (tasto rimappabile e menu), ricordato in storage. */
    setMuted(on: boolean) {
      muted = on; storage.set('inzaiamo.muto', muted ? '1' : '0');
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.05);
    },
    volume: (b: Bus) => vol[b],
    /** Volume Motore o Effetti (0-1) dal menu, ricordato in storage. */
    setVolume(b: Bus, v: number) {
      vol[b] = v; storage.set(VOL_KEY(b), String(v));
      if (ctx) (b === 'motore' ? engBus : fxBus).gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    },
    /** Ogni frame in gara: i rivali più vicini (ne suonano al massimo 3); lista vuota = silenzio. */
    rivals(list: RivalSound[]) {
      if (!ctx) return;
      const now = ctx.currentTime;
      plugRivals(list.length > 0 && list[0].d <= 140);
      rivalVoices.forEach((rv, i) => {
        const r = list[i];
        if (!r || r.d > 140) { rv.gain.gain.setTargetAtTime(0, now, 0.1); return; }
        let g = 1; while (g < GEARS.length - 1 && r.v > GEARS[g]) g++;
        const frac = Math.max(0, Math.min(1, (r.v - GEARS[g - 1]) / (GEARS[g] - GEARS[g - 1])));
        rv.osc.frequency.setTargetAtTime(((900 + frac * 5000) / 60) * 2, now, 0.05);
        rv.filter.frequency.setTargetAtTime(300 + 2600 / (1 + r.d / 12), now, 0.08);
        rv.gain.gain.setTargetAtTime(0.09 / (1 + r.d / 10), now, 0.08); // ~ -10 dB a 10 m dal motore del giocatore
        rv.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, r.pan)) * 0.8, now, 0.08);
      });
    },
    /** Ogni frame in volo, al posto di `update`: rotore e turbina; velocità in m/s. */
    heli(speed: number) {
      if (!ctx) return;
      const now = ctx.currentTime, v = Math.abs(speed);
      for (const gn of [engGain, engWhineGain, skidGain, skidLowGain, wetSprayGain, boostOscGain, boostNoiseGain]) gn.gain.setTargetAtTime(0, now, 0.1);
      plugRotor(true); rotorGain.gain.setTargetAtTime(0.32, now, 0.25);
      rotorLfo.frequency.setTargetAtTime(19 + v * 0.04, now, 0.3);
      rotorWhine.frequency.setTargetAtTime(1450 + v * 3, now, 0.3);
      windGain.gain.setTargetAtTime(Math.min(0.22, (v / 62) ** 2 * 0.26), now, 0.1);
      windFilter.frequency.setTargetAtTime(260 + v * 22, now, 0.1);
    },
    /** Il motore registrato è arrivato (prima suona la sintesi). */
    engineReady: () => !!eng,
    /** Cambia timbro motore in base all'auto scelta nel menu (Fuat / Porcedes / Masuki / Tanky). */
    setCar(id: CarId) {
      profile = PROFILES[id] ?? PROFILES.fuat;
      applyProfile(); eng?.tone(profile.rec);
    },
    /** Ogni frame: velocità (m/s), gas 0-1, scivolata laterale (m/s), boost attivo, bagnato asfalto 0-1. */
    update(speed: number, gas: number, slip: number, boosting = false, wet = 0) {
      if (!ctx) return;
      const v = Math.abs(speed), now = ctx.currentTime;
      rotorGain.gain.setTargetAtTime(0, now, 0.15); plugRotor(false);
      let g = 1; while (g < GEARS.length - 1 && v > GEARS[g]) g++;
      // Breve calo di giri/volume al cambio marcia (sensazione meccanica realistica!)
      if (g > lastGear && v > 8) shiftDip = 1;
      lastGear = g;
      shiftDip = Math.max(0, shiftDip - 0.14);

      const lo = GEARS[g - 1], hi = GEARS[g];
      const gearFrac = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
      const rpm = 850 + gearFrac * 5500 * (g === 1 ? 0.92 : 1) + gas * 480 + (boosting ? 650 : 0) - shiftDip * 550;
      const f = (rpm / 60) * 2 * profile.basePitch;

      // Burble in rilascio brusco del gas ad alti giri
      burbleCd = Math.max(0, burbleCd - 1 / 60);
      if (lastGas > 0.6 && gas < 0.15 && rpm > 3600 && burbleCd <= 0) {
        triggerBurble(profile.burble);
        burbleCd = 0.55;
      }
      lastGas = gas;

      engA.frequency.setTargetAtTime(f, now, 0.032);
      engB.frequency.setTargetAtTime(f * profile.subRatio, now, 0.032);
      engC.frequency.setTargetAtTime(f * profile.harmRatio, now, 0.032);
      engWhine.frequency.setTargetAtTime(180 + v * 14.5 * profile.basePitch, now, 0.05);
      engWhineGain.gain.setTargetAtTime(Math.min(profile.whineGain, (v / 55) * profile.whineGain * (0.4 + gas * 0.6)), now, 0.06);

      const cut = profile.cutoffBase + gas * profile.cutoffGas + rpm * 0.16 + (boosting ? 900 : 0);
      engFilter.frequency.setTargetAtTime(cut, now, 0.045);
      const loadGain = (0.11 + gas * 0.17 + (boosting ? 0.05 : 0)) * (1 - shiftDip * 0.32);
      if (!eng) engGain.gain.setTargetAtTime(loadGain, now, 0.035);
      else eng.set(rpm, gas, (1 - shiftDip * 0.32) * (boosting ? 1.15 : 1)); // carattere dell'auto: profile.rec

      // Derapata realistica: frequenza modulata da slip + velocità, attenuata sul bagnato con spruzzo d'acqua.
      const slipAmt = v > 3.5 ? Math.min(1, Math.max(0, slip - 2.2) / 7.5) : 0;
      const dryK = 1 - wet * 0.55;
      const fMod = 1 + Math.min(0.45, slip * 0.035) + Math.min(0.2, v * 0.004);
      skidF1.frequency.setTargetAtTime(1020 * fMod, now, 0.04);
      skidF2.frequency.setTargetAtTime(1980 * fMod, now, 0.04);
      skidGain.gain.setTargetAtTime(slipAmt * 0.28 * dryK, now, 0.035);
      skidLowGain.gain.setTargetAtTime(slipAmt * 0.26, now, 0.04);

      // Spruzzo d'acqua sull'asfalto bagnato (rotolamento + amplificato in derapata)
      const spray = wet * Math.min(1, v / 35) * (0.10 + slipAmt * 0.24);
      wetSprayF.frequency.setTargetAtTime(2000 + v * 42, now, 0.06);
      wetSprayGain.gain.setTargetAtTime(spray, now, 0.05);

      // Suono boost dedicato (turbina + scarico soffiato)
      boostOsc.frequency.setTargetAtTime(520 + v * 16, now, 0.05);
      boostOscGain.gain.setTargetAtTime(boosting ? 0.075 : 0, now, 0.06);
      boostFilter.frequency.setTargetAtTime(750 + v * 28, now, 0.05);
      boostNoiseGain.gain.setTargetAtTime(boosting ? 0.22 : 0, now, 0.05);

      // Vento aerodinamico
      windGain.gain.setTargetAtTime(Math.min(0.22, (v / 62) ** 2 * 0.26), now, 0.1);
      windFilter.frequency.setTargetAtTime(260 + v * 22, now, 0.1);
    },
    /** Urto stratificato (intensità 0-1): sub-bass punch + lamiera (registrata o sintetica) + detriti/vetri. */
    crash(k: number) {
      if (!ctx || muted) return;
      const now = ctx.currentTime, kk = Math.max(0.15, Math.min(1, k));

      // 1) Sub-bass punch (corpo pesante dell'impatto)
      const sub = ctx.createOscillator(), sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(118 + kk * 30, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.24 + kk * 0.14);
      sg.gain.setValueAtTime(0.75 * kk, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + kk * 0.18);
      sub.connect(sg).connect(fxBus); sub.start(now); sub.stop(now + 0.5);
      // Ducking: il motore scende di 6 dB e torna in ~0,3 s, così l'urto si sente anche sull'altoparlante del telefono
      engBus.gain.cancelScheduledValues(now);
      engBus.gain.setValueAtTime(vol.motore * 0.5, now);
      engBus.gain.setTargetAtTime(vol.motore, now + 0.08, 0.1);

      // 2) Registrati per intensità (vedi SFX), un po' più gravi quanto più l'urto è forte; se mancano, sintesi
      const rec = shot(pick(kk > 0.7 ? HEAVY : kk > 0.35 ? MEDIUM : LIGHT), 0.35 + kk * 0.6, 1.06 - kk * 0.14);
      if (rec && kk > 0.7) shot(pick(GLASS), 0.2 + kk * 0.15, 1, 0.03); // nei forti si rompe anche qualche vetro
      if (!rec) crunch(kk);

      // 3) Detriti / vetri sintetici su impatti medio-forti, solo senza i registrati
      if (!rec && kk > 0.32) {
        const shards = 3 + Math.floor(kk * 4);
        for (let i = 0; i < shards; i++) {
          const t = now + 0.03 + i * (0.028 + Math.random() * 0.025);
          const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
          s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 3200 + Math.random() * 2400;
          g.gain.setValueAtTime(0.18 * kk, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.045 + Math.random() * 0.04);
          s.connect(hp).connect(g).connect(fxBus); s.start(t); s.stop(t + 0.1);
        }
      }
    },
    /** Rottura vetro temperato (parabrezza, lunotto, finestrini): schiocco netto se incrinato, cascata cristallina se sfondato. */
    glass(shattered: boolean) {
      if (!ctx || muted) return;
      if (shattered ? shot(pick(GLASS), 0.5) : shot('faro', 0.3, 1.1)) return;
      const now = ctx.currentTime;
      // 1) Schiocco iniziale ad alta frequenza del vetro temperato
      const snap = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), sg = ctx.createGain();
      snap.buffer = noise; hp.type = 'highpass'; hp.frequency.value = shattered ? 3400 : 4400;
      sg.gain.setValueAtTime(shattered ? 0.46 : 0.24, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + (shattered ? 0.14 : 0.055));
      snap.connect(hp).connect(sg).connect(fxBus);
      snap.start(now); snap.stop(now + 0.16);
      // 2) Cascata di tintinnii cristallini (schegge che volano e cadono)
      const count = shattered ? 10 : 3;
      for (let i = 0; i < count; i++) {
        const t = now + 0.015 + i * (0.022 + Math.random() * 0.03);
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = i % 2 === 0 ? 'sine' : 'triangle';
        const f = 2900 + Math.random() * 4400;
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * (0.78 + Math.random() * 0.15), t + 0.065);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime((shattered ? 0.13 : 0.07) * (1 - i / (count + 3)), t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.05);
        o.connect(g).connect(fxBus);
        o.start(t); o.stop(t + 0.12);
      }
    },
    /** Avviso acustico pulsante a salute bassa (ticket 05 Q11, sincronizzato col lampeggio della barra). */
    lowHealth(active: boolean, dt: number) {
      if (!active || !ctx || muted) { lowTimer = 0; return; }
      lowTimer -= dt;
      if (lowTimer > 0) return;
      lowTimer = 0.95;
      const now = ctx.currentTime;
      for (const [delay, freq] of [[0, 860], [0.13, 640]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq, now + delay);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(0.07, now + delay + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.095);
        o.connect(g).connect(master);
        o.start(now + delay); o.stop(now + delay + 0.11);
      }
    },
    /** Suoni secchi di navigazione menu arcade (ticket 54): scorrimento, conferma, indietro; passano sul bus Effetti. */
    ui(kind: 'move' | 'ok' | 'back') {
      if (muted) return;
      start();
      if (!ctx || !fxBus) return;
      wake();
      const now = ctx.currentTime;
      if (kind === 'move') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(880, now);
        o.frequency.exponentialRampToValueAtTime(1240, now + 0.032);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        o.connect(g).connect(fxBus);
        o.start(now); o.stop(now + 0.048);
      } else if (kind === 'ok') {
        for (const [delay, f0, f1, amp, dur] of [[0, 587, 740, 0.12, 0.075], [0.045, 880, 1175, 0.11, 0.11]]) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f0, now + delay);
          o.frequency.exponentialRampToValueAtTime(f1, now + delay + dur * 0.6);
          g.gain.setValueAtTime(0.0001, now + delay);
          g.gain.linearRampToValueAtTime(amp, now + delay + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
          o.connect(g).connect(fxBus);
          o.start(now + delay); o.stop(now + delay + dur + 0.015);
        }
      } else {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(480, now);
        o.frequency.exponentialRampToValueAtTime(240, now + 0.075);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.10, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        o.connect(g).connect(fxBus);
        o.start(now); o.stop(now + 0.095);
      }
    },
    /** Countdown della partenza (ticket 40): bip corto per 3-2-1, lungo e più acuto per il VIA. */
    beep(go: boolean) {
      if (!ctx || muted) return;
      const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), dur = go ? 0.55 : 0.16;
      o.type = 'square'; o.frequency.setValueAtTime(go ? 1320 : 660, now);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.16, now + 0.01); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(g).connect(master); o.start(now); o.stop(now + dur + 0.02);
    },
    /** Lampione abbattuto: schiocco metallico tubolare a due parziali, netto e distinto dallo schianto. */
    /** Auto distrutta: detriti che cadono dopo l'ultimo urto, che ha già suonato lo schianto. */
    wreck() {
      if (!ctx || muted) return;
      shot('detriti', 0.5, 1, 0.12);
    },
    pole() {
      if (!ctx || muted) return;
      if (shot('palo-1', 0.45, 0.85 + Math.random() * 0.3)) { shot(pick(MEDIUM), 0.4); return; } // il palo vibra, l'auto si ammacca
      const now = ctx.currentTime;
      for (const [f0, f1, amp, dur] of [[410, 145, 0.28, 0.17], [920, 420, 0.14, 0.11]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + dur);
        g.gain.setValueAtTime(amp, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
        o.connect(g).connect(fxBus); o.start(now); o.stop(now + dur + 0.03);
      }
    },
  };
}
