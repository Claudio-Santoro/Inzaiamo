// Banco di misura della guida (ticket 31, erede di turn.prototype.mjs del ticket 01): auto vera di car.ts su un piano,
// input scriptati a passo fisso 60 Hz. Gira nella pagina servita da Vite, lanciato da scripts/guida.mjs.
import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { createCar, TUNE, ASSIST } from '../src/car';
import { CARS } from '../src/carModel';

const DT = 1 / 60;
type In = { gas?: number; brake?: number; steer?: number; handbrake?: boolean };

// slope: pendenza lungo +Z (0,10 = 10% in salita, -0,10 in discesa): l'auto parte sempre verso +Z (ticket 30).
export async function measure(over: { tune?: object; assist?: object; slope?: number; car?: string } = {}) {
  Object.assign(TUNE, over.tune); Object.assign(ASSIST, over.assist); // prove di taratura senza toccare il codice
  const Jolt = await initJolt();
  // un solo mondo (ogni PhysicsSystem di Jolt occupa decine di MB): per ogni prova l'auto riparte ferma da (0, 0)
  const world: any = createJoltWorld(Jolt);
  // rampa: una lastra ruotata attorno a X la cui faccia superiore è y = Y0 + slope·z; a 1000 m di quota, perché in discesa
  // sotto il livello del mare car.ts considera l'auto in acqua (galleggia e frena)
  const g = over.slope ?? 0, th = Math.atan(g), hy = 0.5, Y0 = 1000;
  world.createStaticBox({ x: 0, y: Y0 - hy * Math.cos(th), z: hy * Math.sin(th), hx: 600, hy, hz: 4000, rotation: { x: Math.sin(-th / 2), y: 0, z: 0, w: Math.cos(-th / 2) } });
  const car = createCar(Jolt, world, new THREE.Scene(), { x: 0, z: 0, heading: 0, level: (_x: number, z: number) => Y0 + g * z });
  if (over.car) car.setSpec(CARS.find((c) => c.id === over.car)!); // ticket 41: caratteristiche dell'auto
  const mk = () => {
    car.place(0, 0, 0);
    let yawRate = 0, prevYaw = 0;
    const step = (i: In) => world.step(DT, (h: number) => {
      car.step({ gas: 0, brake: 0, steer: 0, handbrake: false, reset: false, ...i }, h);
      const y = car.pose().yaw; let d = y - prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yawRate = d / h; prevYaw = y;
    });
    for (let k = 0; k < 60; k++) step({}); // si posa sulle sospensioni
    prevYaw = car.pose().yaw;
    return { car, step, yawRate: () => Math.abs(yawRate) * 57.3, kmh: () => car.speed() * 3.6, pose: () => car.pose() };
  };
  // porta l'auto a v km/h in rettilineo, poi tiene la velocità col gas proporzionale
  const reach = (a: ReturnType<typeof mk>, v: number) => { for (let k = 0; k < 1500 && a.kmh() < v; k++) a.step({ gas: 1 }); };
  const hold = (a: ReturnType<typeof mk>, v: number) => Math.min(1, Math.max(0, (v - a.kmh()) * 0.25));
  const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
  const out: Record<string, unknown> = {};

  // 1. Risposta dello sterzo: sterzo pieno tenuto 1,5 s; tempo al 63% e al 90% dell'imbardata a regime, poi rilascio.
  out.sterzo = [50, 100, 150].map((v) => {
    const a = mk(); reach(a, v);
    const rates: number[] = [];
    for (let k = 0; k < 90; k++) { a.step({ gas: hold(a, v), steer: 1 }); rates.push(a.yawRate()); }
    const ss = rates.slice(60).reduce((s, r) => s + r, 0) / 30, vIn = a.kmh();
    const t = (f: number) => (rates.findIndex((r) => r >= f * ss) + 1) * DT * 1000;
    let back = 0;
    const y0 = a.pose().yaw; let yPeak = 0, yEnd = 0;
    for (let k = 0; k < 90; k++) {
      a.step({ gas: hold(a, v) }); if (a.yawRate() > 0.1 * ss) back = (k + 1) * DT * 1000;
      yEnd = wrap(a.pose().yaw - y0) * 57.3; if (Math.abs(yEnd) > Math.abs(yPeak)) yPeak = yEnd;
    }
    // sovra: picco d'imbardata oltre il regime (%); oltre_rilascio: di quanti gradi il muso torna indietro dopo il rilascio
    return { v, regime: +ss.toFixed(0), raggio: +((vIn / 3.6) / (ss / 57.3)).toFixed(1), v_curva: +vIn.toFixed(0), t63: +t(0.63).toFixed(0), t90: +t(0.9).toFixed(0), sovra: +((Math.max(...rates) / ss - 1) * 100).toFixed(0), ritorno10: +back.toFixed(0), oltre_rilascio: +Math.abs(yPeak - yEnd).toFixed(1) };
  });

  // 2. Colpetto di tastiera: 150 ms di sterzo pieno a 100 km/h, quanto ruota il muso e quanto si sposta di lato in 1 s.
  out.colpetto = [100, 150].map((v) => {
    const a = mk(); reach(a, v);
    const p0 = a.pose();
    for (let k = 0; k < 60; k++) a.step({ gas: hold(a, v), steer: k < 9 ? 1 : 0 });
    const p1 = a.pose(), fx = Math.sin(p0.yaw), fz = Math.cos(p0.yaw);
    return { v, rotazione: +(Math.abs(wrap(p1.yaw - p0.yaw)) * 57.3).toFixed(1), laterale: +Math.abs((p1.x - p0.x) * fz - (p1.z - p0.z) * fx).toFixed(2) };
  });

  // 3. Spinta e freno: 0-50/100/150, velocità a 10 s; frenata piena da 100 a 0.
  {
    const a = mk(), marks: Record<number, number> = {};
    let top = 0;
    for (let k = 1; k <= 1800; k++) { a.step({ gas: 1 }); for (const m of [50, 100, 150]) if (!marks[m] && a.kmh() >= m) marks[m] = +(k * DT).toFixed(2); if (k === 600) top = +a.kmh().toFixed(0); }
    const vmax = +a.kmh().toFixed(0); // a 30 s: velocità massima (ticket 41)
    const b = mk(); reach(b, 100);
    const p0 = b.pose(); let n = 0;
    while (b.kmh() > 1 && n < 600) { b.step({ brake: 1 }); n++; }
    const p1 = b.pose();
    out.spinta = { ...Object.fromEntries(Object.entries(marks).map(([m, s]) => [`0-${m}`, s])), a10s: top, vmax, frenata100_m: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1), frenata100_s: +(n * DT).toFixed(2) };
  }

  // 4. Derapata come nel ticket 01: 0,8 s di freno a mano + sterzo, poi dritto col gas.
  out.derapata = [60, 90].map((v) => {
    const a = mk(); reach(a, v);
    const h0 = a.pose().yaw;
    let prev = a.pose(), peak = 0, turned = 0, vEnd = 0, rec = -1, inizio = -1;
    for (let k = 0; k < 150; k++) {
      const hb = k < 48;
      a.step({ gas: hb ? 0 : 1, steer: hb ? 1 : 0, handbrake: hb });
      const p = a.pose(), dx = p.x - prev.x, dz = p.z - prev.z; prev = p;
      const slip = Math.hypot(dx, dz) > 1e-3 ? Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) * 57.3 : 0;
      peak = Math.max(peak, slip);
      if (inizio < 0 && slip > 10) inizio = (k + 1) * DT * 1000;
      if (k === 47) { turned = Math.abs(wrap(p.yaw - h0)) * 57.3; vEnd = a.kmh(); }
      if (!hb && rec < 0 && slip < 5) rec = (k - 48) * DT;
    }
    return { v, angolo10_ms: +inizio.toFixed(0), angolo_max: +peak.toFixed(0), rotazione: +turned.toFixed(0), v_dopo: +vEnd.toFixed(0), riallineata_s: rec < 0 ? '>1,7' : +rec.toFixed(2) };
  });

  // 5. Freno a mano (ticket 38): 1 s senza gas (velocità sul terreno, non lungo il muso), con sterzo pieno (inversione) e senza (frenata); confronto col solo sterzo.
  out.frenomano = [20, 40, 60, 100, 150].map((v) => {
    const run = (i: In) => {
      const a = mk(); reach(a, v);
      const p0 = a.pose(); let prev = p0, peak = 0, ground = 0;
      for (let k = 0; k < 60; k++) {
        a.step(i);
        const p = a.pose(), dx = p.x - prev.x, dz = p.z - prev.z; prev = p; ground = Math.hypot(dx, dz) / DT * 3.6;
        if (Math.hypot(dx, dz) > 1e-3) peak = Math.max(peak, Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) * 57.3);
      }
      return { rot: +(Math.abs(wrap(a.pose().yaw - p0.yaw)) * 57.3).toFixed(0), v: +ground.toFixed(0), slip: +peak.toFixed(0), m: +Math.hypot(prev.x - p0.x, prev.z - p0.z).toFixed(1) };
    };
    const hs = run({ steer: 1, handbrake: true }), s = run({ steer: 1 }), h = run({ handbrake: true });
    return { v, rot_fm: hs.rot, rot_sterzo: s.rot, v_fm: hs.v, slip_fm: hs.slip, v_solo_fm: h.v, m_solo_fm: h.m };
  });
  return out;
}

