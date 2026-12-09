// Motore audio Web Audio multi-strato (sintesi, più 4 urti registrati da 39 KB; compressore finale contro clipping):
// - profili motore distinti per auto (Fuat brillante 4 cil. anni '80 vs Masuki 4x4 corposo e ruvido), con cambio marcia,
//   saturazione di scarico, formanti risonanti, burble in rilascio e turbina boost;
// - derapata a 3 strati (due bande risonanti modulate da slip/velocità + attrito asfalto + spruzzo d'acqua sul bagnato);
// - scontri stratificati (sub-bass punch + lamiera registrata + detriti/vetri) e pali tubolari distinti.
// Parte al primo tasto o tocco (requisito browser); M = muto.
import { assetUrl, onAppPause, storage } from './platform';
import type { CarId } from './carModel';

export const GEARS = [0, 11, 20, 29, 39, 50, 64]; // m/s a cui cambia marcia
// Urti registrati (ticket 29): CC0 di Freesound (lamiera harrisonlace #798843, cofano LPA134 #329516), Opus mono, 39 KB
// in tutto, scaricati dopo il primo tocco. Finché non ci sono, o se il browser non decodifica Opus, la lamiera è sintetica.
// ponytail: niente ripiego AAC per i Safari che non decodificano Opus in Web Audio: lì resta la sintesi.
const CRASH_URLS = ['lamiera-1', 'lamiera-2', 'lamiera-3', 'cofano'].map((n) => assetUrl(`/audio-prova/${n}.webm`));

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
};

const PROFILES: Record<CarId, CarSoundProfile> = {
  // Fuat (utilitaria 4 cil. anni '80): timbro brillante, nervoso, armoniche medio-alte e scoppiettio in rilascio.
  fuat: {
    basePitch: 1.08, subRatio: 0.5, subGain: 0.34, harmRatio: 2.0, harmGain: 0.28,
    drive: 2.8, formant1: 390, formant2: 1180, cutoffBase: 360, cutoffGas: 2600, whineGain: 0.03, burble: 0.9,
  },
  // Porcedes (hatchback sportiva 2.0 turbo): scarico pieno e aggressivo, spinta in alto, fischio turbo e scoppiettio deciso in rilascio.
  porcedes: {
    basePitch: 0.96, subRatio: 0.5, subGain: 0.50, harmRatio: 2.0, harmGain: 0.36,
    drive: 3.8, formant1: 270, formant2: 920, cutoffBase: 320, cutoffGas: 2900, whineGain: 0.055, burble: 1.3,
  },
  // Masuki (fuoristrada 4x4): timbro più basso, pieno e ruvido, scarico caldo e nota meccanica 4x4.
  masuki: {
    basePitch: 0.76, subRatio: 0.5, subGain: 0.68, harmRatio: 1.5, harmGain: 0.22,
    drive: 4.4, formant1: 185, formant2: 560, cutoffBase: 240, cutoffGas: 1750, whineGain: 0.065, burble: 0.45,
  },
  // Tanky (berlina sportiva V6): rombo basso e rotondo, meno ruvido della Masuki, poco fischio e poco scoppiettio.
  tanky: {
    basePitch: 0.84, subRatio: 0.5, subGain: 0.58, harmRatio: 1.5, harmGain: 0.30,
    drive: 3.2, formant1: 220, formant2: 760, cutoffBase: 280, cutoffGas: 2300, whineGain: 0.035, burble: 0.7,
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
export function createAudio(makeCtx: () => BaseAudioContext = () => new AudioContext()) {
  let ctx: BaseAudioContext | null = null, muted = storage.get('inzaiamo.muto') === '1';
  let profile: CarSoundProfile = PROFILES.fuat;
  let master: GainNode;
  let engA: OscillatorNode, engB: OscillatorNode, engC: OscillatorNode, engWhine: OscillatorNode;
  let engBGain: GainNode, engCGain: GainNode, engWhineGain: GainNode;
  let engShaper: WaveShaperNode, engForm1: BiquadFilterNode, engForm2: BiquadFilterNode, engFilter: BiquadFilterNode, engGain: GainNode;
  let boostOsc: OscillatorNode, boostOscGain: GainNode, boostNoiseGain: GainNode, boostFilter: BiquadFilterNode;
  let skidF1: BiquadFilterNode, skidF2: BiquadFilterNode, skidLow: BiquadFilterNode, skidGain: GainNode, skidLowGain: GainNode;
  let wetSprayF: BiquadFilterNode, wetSprayGain: GainNode;
  let windFilter: BiquadFilterNode, windGain: GainNode;
  let noise: AudioBuffer;
  let lastGear = 1, lastGas = 0, shiftDip = 0, burbleCd = 0, lowTimer = 0;
  let crashBufs: AudioBuffer[] = []; // lamiera 1–3, cofano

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
    engShaper.connect(engForm1).connect(engForm2).connect(engFilter).connect(engGain).connect(master);
    engWhine.connect(engWhineGain).connect(master);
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
    skidF1.connect(skidGain); skidF2.connect(skidMix2).connect(skidGain); skidGain.connect(master);
    loop(skidF1); loop(skidF2);

    skidLow = ctx.createBiquadFilter(); skidLow.type = 'bandpass'; skidLow.frequency.value = 460; skidLow.Q.value = 1.6;
    skidLowGain = ctx.createGain(); skidLowGain.gain.value = 0;
    skidLow.connect(skidLowGain).connect(master); loop(skidLow);

    wetSprayF = ctx.createBiquadFilter(); wetSprayF.type = 'bandpass'; wetSprayF.frequency.value = 2700; wetSprayF.Q.value = 0.9;
    wetSprayGain = ctx.createGain(); wetSprayGain.gain.value = 0;
    wetSprayF.connect(wetSprayGain).connect(master); loop(wetSprayF);

    // Boost: fischio turbina + soffio di scarico filtrato.
    boostOsc = ctx.createOscillator(); boostOsc.type = 'triangle';
    boostOscGain = ctx.createGain(); boostOscGain.gain.value = 0;
    boostOsc.connect(boostOscGain).connect(master); boostOsc.start();
    boostFilter = ctx.createBiquadFilter(); boostFilter.type = 'bandpass'; boostFilter.frequency.value = 900; boostFilter.Q.value = 1.8;
    boostNoiseGain = ctx.createGain(); boostNoiseGain.gain.value = 0;
    boostFilter.connect(boostNoiseGain).connect(master); loop(boostFilter);

    // Vento aerodinamico.
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 450;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windFilter.connect(windGain).connect(master); loop(windFilter);

    applyProfile();
    const c = ctx;
    Promise.all(CRASH_URLS.map(async (u) => c.decodeAudioData(await (await fetch(u)).arrayBuffer()))).then((b) => { crashBufs = b; }, () => {});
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
      s.connect(f).connect(g).connect(master);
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
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.65);
    }
    // Risonanza metallica breve (telaio/paraurti)
    const m1 = ctx.createOscillator(), m2 = ctx.createOscillator(), mg = ctx.createGain();
    m1.type = 'square'; m2.type = 'triangle';
    m1.frequency.setValueAtTime(240 + Math.random() * 70, now); m1.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    m2.frequency.setValueAtTime(530 + Math.random() * 140, now); m2.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    mg.gain.setValueAtTime(0.24 * kk, now); mg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    m1.connect(mg); m2.connect(mg); mg.connect(master);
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
    /** Cambia timbro motore in base all'auto scelta nel menu (Fuat / Porcedes / Masuki / Tanky). */
    setCar(id: CarId) {
      profile = PROFILES[id] ?? PROFILES.fuat;
      applyProfile();
    },
    /** Ogni frame: velocità (m/s), gas 0-1, scivolata laterale (m/s), boost attivo, bagnato asfalto 0-1. */
    update(speed: number, gas: number, slip: number, boosting = false, wet = 0) {
      if (!ctx) return;
      const v = Math.abs(speed), now = ctx.currentTime;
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
      engGain.gain.setTargetAtTime(loadGain, now, 0.035);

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
      sub.connect(sg).connect(master); sub.start(now); sub.stop(now + 0.5);

      // 2) Lamiera: registrata (il cofano negli urti forti), un po' più grave quanto più è forte; se no sintetica
      if (crashBufs.length) {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = crashBufs[kk > 0.7 ? 3 : Math.floor(Math.random() * 3)];
        s.playbackRate.value = 1.08 - kk * 0.2 + Math.random() * 0.08;
        g.gain.value = 0.35 + kk * 0.6;
        s.connect(g).connect(master); s.start(now);
      } else crunch(kk);

      // 3) Detriti / vetri su impatti medio-forti
      if (kk > 0.32) {
        const shards = 3 + Math.floor(kk * 4);
        for (let i = 0; i < shards; i++) {
          const t = now + 0.03 + i * (0.028 + Math.random() * 0.025);
          const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
          s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 3200 + Math.random() * 2400;
          g.gain.setValueAtTime(0.18 * kk, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.045 + Math.random() * 0.04);
          s.connect(hp).connect(g).connect(master); s.start(t); s.stop(t + 0.1);
        }
      }
    },
    /** Rottura vetro temperato (parabrezza, lunotto, finestrini): schiocco netto se incrinato, cascata cristallina se sfondato. */
    glass(shattered: boolean) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      // 1) Schiocco iniziale ad alta frequenza del vetro temperato
      const snap = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), sg = ctx.createGain();
      snap.buffer = noise; hp.type = 'highpass'; hp.frequency.value = shattered ? 3400 : 4400;
      sg.gain.setValueAtTime(shattered ? 0.46 : 0.24, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + (shattered ? 0.14 : 0.055));
      snap.connect(hp).connect(sg).connect(master);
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
        o.connect(g).connect(master);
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
    /** Countdown della partenza (ticket 40): bip corto per 3-2-1, lungo e più acuto per il VIA. */
    beep(go: boolean) {
      if (!ctx || muted) return;
      const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), dur = go ? 0.55 : 0.16;
      o.type = 'square'; o.frequency.setValueAtTime(go ? 1320 : 660, now);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.16, now + 0.01); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(g).connect(master); o.start(now); o.stop(now + dur + 0.02);
    },
    /** Lampione abbattuto: schiocco metallico tubolare a due parziali, netto e distinto dallo schianto. */
    pole() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      for (const [f0, f1, amp, dur] of [[410, 145, 0.28, 0.17], [920, 420, 0.14, 0.11]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + dur);
        g.gain.setValueAtTime(amp, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
        o.connect(g).connect(master); o.start(now); o.stop(now + dur + 0.03);
      }
    },
  };
}
