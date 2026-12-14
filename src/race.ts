// Gara takedown (ticket 06, rivali veri dal ticket 28): portale a scacchi in guida libera; passandoci (o dal menu) si
// va in griglia con 5 rivali, 2 per fila, e parte il countdown 3-2-1-VIA (ticket 40). GIRI giri. I rivali sono auto vere (car.ts) con un pilota: profilo di velocità del giro, sorpassi, contatti
// cercati col giocatore (spinte di lato, speronate), corsia chiusa davanti al suo boost, elastico leggero sul distacco.
// Il takedown è quello del giocatore rovesciato: urto forte di lato o da dietro, o a muro appena toccato da lui;
// il rivale rinasce dietro dopo RESPAWN passi. Classifica per metri percorsi. Tutto nel passo fisso: deterministico.
import * as THREE from 'three/webgpu';
import type { Route } from './route';
import { fleetMesh } from './fleet';
import { reflectSky } from './sky';
import { t } from './i18n';
import { buildGate, setHtml, countHtml, COUNT, GO_SHOW, type EventSummary } from './timetrial';
import { storage } from './platform';
import { createCar, TUNE, ASSIST } from './car';

type Car = ReturnType<typeof createCar>;

type Pt = [number, number];
const LAPS = 2, RIVALS = 5, PASS = 14, OFF_ROUTE = 70, RESPAWN = 120, TAKEDOWN_BOOST = 30, HW = 3.4; // HW: corsia massima dal centro (m)
const LIVERY = ['#1d6fe0', '#f2c200', '#19a35b', '#7a3fd1', '#ff7a1a'];
// Per rivale: aderenza in curva (m/s²), velocità massima (m/s; il giocatore arriva a 62, 73 col boost) e se cerca il
// contatto. Ticket 28: con 36-40 m/s l'utente vinceva da primo quasi tutta la gara sul telefono. Ticket 65: con 43-47 m/s
// (155-169 km/h) andavano ancora troppo piano; ora 55-62 m/s (198-223 km/h) e più aderenza in curva.
const SKILL: [number, number, number][] = [[14, 62, 0], [13.5, 60, 1], [13, 58, 1], [12.5, 57, 0], [12, 55, 1]];
/** Auto dei rivali (ticket 65): punta e spinta sopra quelle della Fuat, così il recupero sui rettilinei (CATCH) regge
 *  anche contro la Porcedes e il NOS del giocatore. Sterzo, freni e aiuti restano quelli di tutte le auto. */
const RIVAL_SPEC = { armor: 1, speed: 1.15, accel: 1.1 };
const BRAKE = 9, HAIRPIN = 6, SLOW = 12; // frenata del profilo (m/s²), tornanti e curve in fila (m/s); erano 8, 5,5, 16
const CATCH = 14; // recupero di chi è dietro al giocatore: m/s in più sui rettilinei, curve invariate

export function createRace(Jolt: any, world: any, scene: THREE.Scene, route: Route, level: (x: number, z: number) => number = () => 0, hint = t.raceHint, id?: string) {
  const KEY = id ? `inzaiamo.race.${id}` : null;
  let best: { pos: number; takedowns: number } | null = null;
  if (KEY) try { best = JSON.parse(storage.get(KEY) ?? 'null'); } catch { /* record illeggibile */ }
  const P = route.pts, N = P.length, L = route.length, cum = [0];
  for (let i = 0; i < N; i++) cum.push(cum[i] + Math.hypot(P[(i + 1) % N][0] - P[i][0], P[(i + 1) % N][1] - P[i][1]));
  // Punto e direzione alla distanza s lungo il giro.
  const at = (s: number): [Pt, Pt] => {
    s = ((s % L) + L) % L;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[(lo + 1) % N], l = cum[lo + 1] - cum[lo] || 1, k = (s - cum[lo]) / l;
    return [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], [(b[0] - a[0]) / l, (b[1] - a[1]) / l]];
  };
  // Proiezione di un punto sul giro vicino a s0 (cerca ±80 m): progressione del giocatore.
  const project = (x: number, z: number, s0: number) => {
    let best = s0, bd = Infinity;
    for (let ds = -80; ds <= 80; ds += 4) { const [p] = at(s0 + ds), d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = s0 + ds; } }
    for (let ds = -3; ds <= 3; ds += 0.5) { const [p] = at(best + ds), d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = best + ds; } }
    return [best, bd];
  };

  // Profilo di velocità di ogni rivale ogni DS metri: curva (v = √(a·R)) e frenata prima della curva (b m/s²), sul giro.
  const DS = 2, NS = Math.ceil(L / DS);
  const turn = (s: number, w: number) => { const [, d0] = at(s - w), [, d1] = at(s + w); return Math.abs(Math.atan2(d0[0] * d1[1] - d0[1] * d1[0], d0[0] * d1[0] + d0[1] * d1[1])); };
  const kappa = Array.from({ length: NS }, (_, i) => turn(i * DS, 6) / 12);
  // tornanti (più di 70° in 24 m, come dal Lungomare alla laterale): 22 km/h (erano 20; a 27 si urtavano 5 volte di più), il raggio minimo dell'auto è ~5 m
  const hairpin = Array.from({ length: NS }, (_, i) => turn(i * DS, 12) > 1.2);
  const profile = (aLat: number, vmax: number, b = BRAKE) => {
    const v = kappa.map((k, i) => Math.min(vmax, hairpin[i] ? HAIRPIN : 99, Math.sqrt(aLat / Math.max(k, 1e-5))));
    for (let pass = 0; pass < 2; pass++) for (let i = NS - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % NS] ** 2 + 2 * b * DS));
    return v;
  };

  // Rivali: auto vere (car.ts, stessa fisica e stessi aiuti del giocatore) con un pilota; fuori gara sono fuori dalla
  // fisica. Il loro aspetto è un'InstancedMesh leggera (una chiamata di disegno): la scocca dettagliata non si disegna.
  const hidden = new THREE.Scene(), [g0] = route.gates;
  const im = fleetMesh(RIVALS); // berline della flotta (ticket 43), fari accesi di sera
  im.castShadow = true; im.frustumCulled = false; im.visible = false;
  LIVERY.forEach((c, i) => im.setColorAt(i, new THREE.Color(c)));
  scene.add(im);
  reflectSky(im); // vernice lucida come prima del ticket 32
  type Rival = { car: Car; s: number; lat: number; lane: number; base: number; aim: number; prof: number[]; fast: number[]; aggr: boolean; down: number; touch: number; still: number; off: number; attack: number; cool: number; color: string };
  let pose = { x: 0, z: 0, yaw: 0 }; // giocatore, per il «chi c'è addosso» dei rivali
  const rivals: Rival[] = LIVERY.map((color, i) => {
    const car = createCar(Jolt, world, hidden, { x: g0.p[0], z: g0.p[1] - 500 - i * 10, heading: 0, level });
    car.active(false); car.fit(1); // aspetto da berlinetta (4,3 m): scatola di collisione intera, non quella della Fuat
    car.setSpec(RIVAL_SPEC);
    const r: Rival = { car, s: 0, lat: 0, lane: 0, base: 0, aim: 0, prof: profile(SKILL[i][0], SKILL[i][1]), fast: profile(SKILL[i][0], SKILL[i][1] + CATCH), aggr: SKILL[i][2] > 0, down: 0, touch: 1e9, still: 0, off: 0, attack: 0, cool: 0, color };
    // urto con un'auto entro 6 m: 2 il giocatore (takedown come per lui), 1 un altro rivale
    car.setNearCar((x, z) => (Math.hypot(pose.x - x, pose.z - z) < 6 ? 2 : rivals.some((o) => o !== r && !o.down && Math.hypot(o.car.pose().x - x, o.car.pose().z - z) < 6) ? 1 : 0));
    return r;
  });
  const takedownFx: { x: number; y: number; z: number; vx: number; vz: number; color: string }[] = [];
  const IDLE = { gas: 0, brake: 0, steer: 0, handbrake: false, reset: false };
  const put = (r: Rival, s: number, v: number) => {
    const [[x, z], [fx, fz]] = at(s);
    r.s = s; r.lat = r.aim = r.lane; r.down = 0; r.touch = 1e9; r.still = 0; r.off = 0; r.attack = 0;
    r.car.place(x - fz * r.lane, z + fx * r.lane, Math.atan2(fx, fz), v);
    r.car.step(IDLE, 1 / 60); // spostata subito, prima della fisica di questo passo
  };
  const park = (r: Rival) => { r.car.active(false); r.down = 0; };
  // Distanza percorsa e scarto laterale (+ a sinistra del verso di marcia, come lane) di un punto vicino a s0.
  const locate = (x: number, z: number, s0: number): [number, number, number] => {
    const [s, d] = project(x, z, s0), [[px, pz], [fx, fz]] = at(s);
    return [s, (x - px) * -fz + (z - pz) * fx, d];
  };
  // Pilota: inseguimento puro di un punto avanti sulla sua corsia, sterzo tradotto con gli angoli di ASSIST.
  // Nelle curve lente il punto inseguito sta al centro: spostato di lato sulla strada nuova di un tornante finirebbe
  // dalla parte sbagliata della curva.
  const drive = (r: Rival, target: number, slow: boolean) => {
    const p = r.car.pose(), v = r.car.speed(), look = 7 + 0.3 * Math.max(0, v), lane = slow ? 0 : r.lane;
    const [[tx0, tz0], [fx, fz]] = at(r.s + look), tx = tx0 - fz * lane, tz = tz0 + fx * lane;
    const e = Math.atan2(tx - p.x, tz - p.z) - p.yaw, err = Math.atan2(Math.sin(e), Math.cos(e)), ld = Math.hypot(tx - p.x, tz - p.z) || 1;
    const k = Math.min(1, Math.abs(v) / TUNE.topSpeed), dmax = ASSIST.steerLow + (ASSIST.steerHigh - ASSIST.steerLow) * k ** 0.85;
    const steer = Math.max(-1, Math.min(1, -Math.atan((ASSIST.L * 2 * Math.sin(err)) / ld) / dmax));
    const gas = v < target - 0.5 ? 1 : v > target + 1.5 ? 0 : 0.35, brake = v > target + 1.5 ? Math.min(1, (v - target) / 5) : 0;
    r.car.step({ gas, brake, steer, handbrake: false, reset: false }, 1 / 60);
  };
  const startGate = buildGate(scene, true), nextGate = buildGate(scene, false);
  const place = (g: THREE.Group, i: number) => { const { p, dir } = route.gates[i]; g.position.set(p[0], level(p[0], p[1]), p[1]); g.rotation.y = Math.atan2(dir[0], dir[1]); };
  place(startGate, 0);

  let state: 'free' | 'count' | 'run' | 'cool' = 'free', count = 0, grid: { x: number; z: number; yaw: number } | null = null, me = 0, meLat = 0, off = 0, cool = 0, takedowns = 0, flash = 0, next = 1, lap = 1, steps = 0;
  let result: { pos: number; takedowns: number; steps: number } | null = null, lost = false;
  const stats = { attacks: 0, passes: 0 }; // per le prove (tmp-vista/gara.html)
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(1, 1, 1);
  const position = () => 1 + rivals.filter((r) => r.s > me).length;
  // Griglia (ticket 40): 2 per fila, 8 m fra le file, la prima 6 m dietro il portale; il giocatore in terza fila a destra.
  // lane > 0 = a sinistra del verso di marcia, come in put().
  const ME = 4, SLOT = (k: number): [number, number] => [-6 - Math.floor(k / 2) * 8, k % 2 ? 1.7 : -1.7];
  const HOLD = { ...IDLE, handbrake: true }; // fermi: il freno da fermo è la retromarcia
  const arm = () => {
    state = 'count'; count = COUNT; result = null; lost = false; im.visible = true; seed = 28;
    rivals.forEach((r, i) => {
      const [s, lane] = SLOT(i < ME ? i : i + 1);
      r.base = r.lane = lane; r.cool = 120 + i * 60; r.car.active(true); put(r, s, 0);
    });
    const [s, lane] = SLOT(ME), [[x, z], [fx, fz]] = at(s);
    grid = { x: x - fz * lane, z: z + fx * lane, yaw: Math.atan2(fx, fz) };
    me = s; meLat = lane;
  };
  const end = () => { im.visible = false; rivals.forEach(park); };
  let seed = 28;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  return {
    mesh: im, // replay dello schianto (ticket 39)
    /** Passo fisso. Ritorna il boost guadagnato in questo passo (takedown). */
    step(player: { x: number; z: number; yaw: number }, playerSpeed: number, boosting = false, traffic: number[][] = []): number {
      pose = player;
      if (state === 'cool' && ++cool > 300) state = 'free';
      if (state === 'free') {
        if (Math.hypot(pose.x - route.gates[0].p[0], pose.z - route.gates[0].p[1]) < PASS) arm();
        return 0;
      }
      if (state === 'count') { // tutti fermi in griglia; al VIA si parte
        for (const r of rivals) r.car.step(HOLD, 1 / 60);
        if (--count <= 0) {
          state = 'run'; off = 0; takedowns = 0; next = 1; lap = 1; steps = 0;
          // dopo il via, metà destra della strada: a sinistra solo per sorpassare (lì arriva il traffico contromano)
          rivals.forEach((r, i) => { r.base = i % 2 ? 2.4 : 0.6; r.aim = r.lane; });
        }
        return 0;
      }
      if (state !== 'run') return 0;
      steps++;
      // Progressione del giocatore lungo il giro (sempre crescente: s totale, giri compresi).
      const [s, lat, d] = locate(pose.x, pose.z, me);
      me = s; meLat = lat;
      off = d > OFF_ROUTE ? off + 1 : 0;
      if (off > 300) { state = 'cool'; cool = 0; lost = true; end(); return 0; }
      if (Math.hypot(pose.x - route.gates[next].p[0], pose.z - route.gates[next].p[1]) < PASS) {
        if (next === 0) {
          if (lap === LAPS) {
            result = { pos: position(), takedowns, steps };
            if (KEY && (!best || result.pos < best.pos || (result.pos === best.pos && result.takedowns > best.takedowns))) {
              best = { pos: result.pos, takedowns: result.takedowns };
              try { storage.set(KEY, JSON.stringify(best)); } catch { /* quota esaurita */ }
            }
            state = 'cool'; cool = 0; end();
            return 0;
          }
          lap++;
        }
        next = (next + 1) % route.gates.length;
      }
      let boost = 0;
      if (flash) flash--;
      // tutti in gara, nel riferimento del giro: distanza percorsa, scarto laterale, velocità
      const cars = rivals.map((r) => (r.down ? null : { r, s: r.s, lat: r.lat, v: r.car.speed() }));
      const me0 = { r: null as Rival | null, s: me, lat: meLat, v: playerSpeed };
      const all = [...cars.filter((c) => c !== null), me0];
      // il traffico sul percorso vicino a un rivale: un ostacolo da sorpassare, o da scansare se viene contromano (v < 0)
      for (const [x, z, vx, vz] of traffic) {
        const near = rivals.find((r) => !r.down && Math.abs(r.car.pose().x - x) + Math.abs(r.car.pose().z - z) < 150); // contromano a 160 km/h: 2 s prima
        if (!near) continue;
        const [ts, tl, td] = locate(x, z, near.s), [, [fx, fz]] = at(ts);
        if (td < HW + 4) all.push({ r: null, s: ts, lat: tl, v: vx * fx + vz * fz });
      }
      // davanti al boost del giocatore chiude la strada solo il primo rivale davanti a lui
      const blocker = boosting ? rivals.filter((r) => !r.down && r.s - me > 3 && r.s - me < 35).sort((a, b) => a.s - b.s)[0] : undefined;
      for (const r of rivals) {
        const p = r.car.pose();
        if (r.down) { if (++r.down > RESPAWN) put(r, me - 60, 26); else r.car.step(IDLE, 1 / 60); continue; }
        r.touch = Math.hypot(p.x - pose.x, p.z - pose.z) < 6 ? 0 : r.touch + 1;
        if (r.car.wrecked()) { // salute a zero: takedown se il giocatore l'ha toccato da poco, altrimenti un incidente suo
          r.down = 1;
          if (r.touch < 120) {
            takedowns++; flash = 90; boost += TAKEDOWN_BOOST;
            const [vx, vz] = r.car.vel();
            takedownFx.push({ x: p.x, y: p.y, z: p.z, vx, vz, color: r.color });
          }
          r.car.step(IDLE, 1 / 60);
          continue;
        }
        [r.s, r.lat] = locate(p.x, p.z, r.s);
        const v = r.car.speed(), gap = r.s - me;
        // incastrato 3 s o fuori dal percorso 1,5 s: di nuovo in corsia (lontano dagli occhi del giocatore se può)
        r.still = Math.abs(v) < 2 ? r.still + 1 : 0;
        r.off = Math.abs(r.lat) > HW + 8 ? r.off + 1 : 0;
        if (r.still > 180 || r.off > 90) { r.lane = r.base; put(r, r.s, 8); continue; }
        // perso oltre 400 m dietro, fuori vista: torna in gara 80 m dietro al giocatore, lanciato
        if (gap < -400) { r.lane = r.base; put(r, me - 80, Math.max(20, playerSpeed)); continue; }
        // velocità: profilo del giro (curve, frenate); elastico sul distacco: dietro al giocatore fino al profilo veloce
        // (rettilinei più veloci, stesse curve) a 150 m, davanti fino al 4% più piano a 250 m (ticket 65: era l'8% a 200 m)
        const iv = Math.floor((((r.s % L) + L) % L) / DS) % NS, k = Math.min(1, Math.max(0, -gap / 150));
        let target = (r.prof[iv] + (r.fast[iv] - r.prof[iv]) * k) * (1 - Math.min(0.04, Math.max(0, gap) * 0.00016));
        // tornante o curva lenta nei prossimi 40 m: in fila al centro, niente sorpassi
        const ix = Math.floor((((r.s % L) + L) % L) / DS);
        let slow = false;
        for (let k = 0; k <= 40 / DS && !slow; k += 2) slow = r.prof[(ix + k) % NS] < SLOW;
        // chi c'è davanti sulla stessa traiettoria
        // davanti su una corsia (contromano: visto prima, la distanza cresce con la velocità di avvicinamento)
        // (back: anche chi è appena dietro, per non cambiare corsia addosso a chi sta arrivando di fianco)
        const first = (lat: number, back = 6) => {
          let f: (typeof all)[number] | null = null;
          for (const o of all) if (o.r !== r && o.s - r.s > -back && o.s - r.s < 25 + Math.max(0, v - o.v) * 1.2 && Math.abs(o.lat - lat) < 2.2 && (!f || o.s < f.s)) f = o;
          return f;
        };
        const ahead = first(r.lat, 0);
        if (r.cool) r.cool--;
        const dl = meLat - r.lat;
        if (r.attack) { // contatto in corso: stringe sul giocatore e tiene il suo passo
          r.attack--; r.aim = meLat; target = Math.max(target, playerSpeed + 2);
          if (!r.attack) r.cool = 360 + Math.floor(rnd() * 240);
        } else if (r.aggr && !r.cool && Math.abs(gap) < 4 && Math.abs(dl) > 1.2 && Math.abs(dl) < 4.5) { // affiancato: spinta di lato
          r.attack = 50; stats.attacks++;
        } else if (r.aggr && !r.cool && gap < -2 && gap > -14 && Math.abs(dl) < 1.8) { // dietro di lui: speronata
          target = Math.max(target, playerSpeed + 4);
          if (gap > -6) { r.attack = 30; stats.attacks++; }
        } else if (r === blocker) r.aim = meLat; // davanti al boost: chiude la corsia
        else if (slow) { r.aim = 0; if (ahead) target = Math.min(target, ahead.v + (ahead.s - r.s - 9) * 0.6); }
        else if (ahead && target > ahead.v + 1) { // più veloce di chi ha davanti: sorpasso dal lato con più spazio
          const side = ahead.lat > 0 ? -1 : 1, aim = ahead.lat + side * 3.4;
          if (Math.abs(aim) <= HW && !first(aim)) { if (Math.abs(r.aim - aim) > 1) stats.passes++; r.aim = aim; }
          else target = Math.min(target, ahead.v + (ahead.s - r.s - 9) * 0.6); // niente spazio: si accoda
        } else if (!ahead) r.aim += (r.base - r.aim) * 0.01; // strada libera: torna piano sulla sua corsia
        // di fianco (meno di 6 m avanti o indietro): non si stringe su chi c'è, e se è troppo vicino ci si scosta
        // (il giocatore lo si stringe solo di proposito, nel contatto cercato)
        for (const o of all) if (o.r !== r && Math.abs(o.s - r.s) < 6 && !(r.attack && o === me0)) {
          const side = o.lat - r.lat;
          if (Math.abs(side) < 2.4) { const away = o.lat - Math.sign(side || 1) * 2.8; if (Math.abs(away) <= HW && !first(away)) r.aim = away; else { r.aim = r.lane; if (o.s > r.s) target = Math.min(target, o.v - 2); } } // cede solo chi è dietro: appaiati, rallentavano entrambi
          else if (Math.abs(side) < 4 && Math.sign(side) === Math.sign(r.aim - r.lane)) r.aim = r.lane;
        }
        // contromano sulla corsia scelta (anche un sorpasso deciso prima di vederlo): si rientra alla sua destra
        const danger = first(r.aim);
        if (danger && danger.v < 0) r.aim = Math.max(r.base, danger.lat + 3);
        r.aim = Math.max(-HW, Math.min(HW, r.aim));
        const dl2 = ahead && ahead.v < 0 ? 0.1 : 0.05; // 3 m/s di lato al massimo, 6 per scansare chi viene contromano
        r.lane += Math.max(-dl2, Math.min(dl2, r.aim - r.lane));
        drive(r, Math.max(0, target), slow);
      }
      return boost;
    },
    /** Ogni frame: rivali interpolati, porte, HUD. */
    frame(hud: { tt: HTMLElement; banner: HTMLElement }, alpha: number) {
      if (im.visible) {
        rivals.forEach((r, i) => {
          r.car.sync(alpha);
          const dmg = 1 - r.car.health() / 100;
          im.setMatrixAt(i, m4.compose(r.car.mesh.position, r.car.mesh.quaternion, sc.set(1 + dmg * 0.05, 1 + dmg * 0.04, 1 - dmg * 0.14)));
        });
        im.instanceMatrix.needsUpdate = true;
      }
      startGate.visible = state === 'free' || (state === 'run' && next === 0);
      nextGate.visible = state === 'run' && next !== 0;
      if (nextGate.visible) place(nextGate, next);
      setHtml(hud.tt, state === 'run'
        ? `<span>${t.race} · ${t.lap} ${lap}/${LAPS}</span><b>${position()}<small>/${RIVALS + 1}</small></b><small>${t.takedowns} ${takedowns}</small>`
        : `<span>${t.race}</span><small>${hint}</small>`);
      const counting = state === 'count' || (state === 'run' && steps < GO_SHOW);
      const show = (state === 'cool' && cool < 270) || (state === 'run' && flash > 0) || counting;
      hud.banner.classList.toggle('on', show);
      if (counting) setHtml(hud.banner, countHtml(state === 'count' ? count : 0));
      else if (show) setHtml(hud.banner, state === 'run' ? `${t.takedown}<small>+${TAKEDOWN_BOOST} BOOST</small>`
        : lost ? `${t.raceLost}<small>${hint}</small>`
        : `${t.places[result!.pos - 1]}<small>${t.takedowns} ${result!.takedowns}</small>`);
    },
    target: (): Pt => route.gates[state === 'run' ? next : 0].p,
    running: () => state === 'run',
    busy: () => state !== 'free',
    /** Dal menu: griglia e countdown (ticket 40). */
    arm,
    /** Una volta sola dopo arm(): dove mettere fermo il giocatore. */
    grid: () => { const g = grid; grid = null; return g; },
    /** Countdown in corso: passi rimasti (0 = no). */
    counting: () => (state === 'count' ? count : 0),
    /** Miglior piazzamento salvato per le schede del menu. */
    summary: (): EventSummary | null => best
      ? { badge: `${t.places[best.pos - 1]}${best.takedowns ? ` · ${best.takedowns} TD` : ''}`, won: best.pos <= 3, stars: Math.max(0, 4 - best.pos) }
      : null,
    /** Dal menu: la gara in corso finisce senza risultato, i rivali tornano al parcheggio. */
    stop() { if (state === 'run') end(); state = 'free'; result = null; lost = false; },
    /** Per la minimappa: posizioni dei rivali in gara. */
    rivals: (): Pt[] => (state === 'run' || state === 'count' ? rivals.filter((r) => !r.down).map((r) => { const p = r.car.pose(); return [p.x, p.z]; }) : []),
    /** Per l'audio: posizione e velocità (m/s) dei rivali in gara. */
    rivalCars: () => (state === 'run' || state === 'count' ? rivals.filter((r) => !r.down).map((r) => { const p = r.car.pose(); return { x: p.x, z: p.z, v: r.car.speed() }; }) : []),
    /** Per le prove: rivali (distanza percorsa, velocità, salute) e contatti cercati, sorpassi. */
    debug: () => ({ me, rivals: rivals.map((r) => { const p = r.car.pose(); return { s: r.s, lat: r.lat, lane: r.lane, x: p.x, z: p.z, v: r.car.speed(), hp: r.car.health(), down: r.down > 0, touch: r.touch }; }), ...stats }),
    /** Takedown appena avvenuti (per pezzi staccati, scintille e fumo nero). */
    popTakedowns: () => takedownFx.splice(0, takedownFx.length),
  };
}
