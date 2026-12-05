// Suono sintetizzato con Web Audio, niente file da scaricare: motore (due oscillatori con marce simulate), stridio delle
// gomme e vento (rumore filtrato), botto degli urti. Parte al primo tasto o tocco (i browser lo esigono); M = muto.
// ponytail: suoni procedurali segnaposto; campioni veri (es. Sonniss GDC, licenza libera) quando ci saranno le 3 auto.
import { storage } from './platform';

const GEARS = [0, 11, 20, 29, 39, 50, 64]; // m/s a cui cambia marcia

export function createAudio() {
  let ctx: AudioContext | null = null, muted = storage.get('inzaiamo.muto') === '1';
  let master: GainNode, engA: OscillatorNode, engB: OscillatorNode, engGain: GainNode, engFilter: BiquadFilterNode;
  let skidGain: GainNode, windGain: GainNode, windFilter: BiquadFilterNode, noise: AudioBuffer;

  const start = () => {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(ctx.destination);
    // Motore: dente di sega + quadra un'ottava sotto, in un passa-basso che si apre col gas.
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.Q.value = 4;
    engGain = ctx.createGain(); engGain.gain.value = 0;
    engA = ctx.createOscillator(); engA.type = 'sawtooth';
    engB = ctx.createOscillator(); engB.type = 'square';
    const bGain = ctx.createGain(); bGain.gain.value = 0.5;
    engA.connect(engFilter); engB.connect(bGain).connect(engFilter); engFilter.connect(engGain).connect(master);
    engA.start(); engB.start();
    // Rumore bianco condiviso: gomme (passa-banda acuto) e vento (passa-basso).
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (filter: BiquadFilterNode) => { const s = ctx!.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(filter); s.start(); };
    const skidF = ctx.createBiquadFilter(); skidF.type = 'bandpass'; skidF.frequency.value = 1900; skidF.Q.value = 6;
    skidGain = ctx.createGain(); skidGain.gain.value = 0; skidF.connect(skidGain).connect(master); loop(skidF);
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 500;
    windGain = ctx.createGain(); windGain.gain.value = 0; windFilter.connect(windGain).connect(master); loop(windFilter);
  };
  for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, start, { once: true });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM') return;
    muted = !muted; storage.set('inzaiamo.muto', muted ? '1' : '0');
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.6, ctx.currentTime, 0.05);
  });

  return {
    /** Ogni frame: velocità (m/s), gas 0-1, scivolata laterale (m/s). */
    update(speed: number, gas: number, slip: number) {
      if (!ctx) return;
      const v = Math.abs(speed), now = ctx.currentTime;
      let g = 1; while (g < GEARS.length - 1 && v > GEARS[g]) g++;
      const lo = GEARS[g - 1], hi = GEARS[g], rpm = 900 + Math.min(1, (v - lo) / (hi - lo)) * 5600 * (g === 1 ? 0.9 : 1) + gas * 400;
      const f = (rpm / 60) * 2; // quattro cilindri: due scoppi per giro
      engA.frequency.setTargetAtTime(f, now, 0.04); engB.frequency.setTargetAtTime(f / 2, now, 0.04);
      engFilter.frequency.setTargetAtTime(300 + gas * 2200 + rpm * 0.15, now, 0.05);
      engGain.gain.setTargetAtTime(0.12 + gas * 0.16, now, 0.05);
      skidGain.gain.setTargetAtTime(Math.min(0.35, Math.max(0, slip - 2.5) * 0.06) * (v > 4 ? 1 : 0), now, 0.04);
      windGain.gain.setTargetAtTime(Math.min(0.25, (v / 60) ** 2 * 0.3), now, 0.1);
      windFilter.frequency.setTargetAtTime(300 + v * 25, now, 0.1);
    },
    /** Urto: intensità 0-1. */
    crash(k: number) {
      if (!ctx || muted) return;
      const now = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
      s.buffer = noise; f.type = 'lowpass'; f.frequency.value = 900 + k * 2500;
      gn.gain.setValueAtTime(Math.min(1, 0.3 + k), now); gn.gain.exponentialRampToValueAtTime(0.001, now + 0.25 + k * 0.6);
      s.connect(f).connect(gn).connect(master); s.start(now); s.stop(now + 1);
      const thump = ctx.createOscillator(), tg = ctx.createGain(); // botto sordo
      thump.frequency.setValueAtTime(90, now); thump.frequency.exponentialRampToValueAtTime(35, now + 0.3);
      tg.gain.setValueAtTime(0.6 * Math.min(1, k + 0.2), now); tg.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      thump.connect(tg).connect(master); thump.start(now); thump.stop(now + 0.4);
    },
    /** Lampione abbattuto: schiocco metallico leggero, distinto dallo schianto. */
    pole() {
      if (!ctx || muted) return;
      const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(340, now); o.frequency.exponentialRampToValueAtTime(110, now + 0.16);
      g.gain.setValueAtTime(0.32, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      o.connect(g).connect(master); o.start(now); o.stop(now + 0.2);
    },
  };
}
