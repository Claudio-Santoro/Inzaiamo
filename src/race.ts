// Gara takedown (ticket 06): portale a scacchi in guida libera, partenza lanciata con 5 rivali, GIRI giri. I rivali
// sono corpi guidati su binario lungo il percorso (come il traffico): profilo di velocità che rallenta prima delle
// curve ed elastico sul distacco. Se il giocatore li urta forte è un takedown: il rivale va alla fisica, +boost, e
// rinasce dietro dopo 4 s. Classifica per metri percorsi. Tutto nel passo fisso: deterministico.
import * as THREE from 'three/webgpu';
import type { Route } from './route';
import { bakeCar } from './carModel';
import { t } from './i18n';
import { buildGate, setHtml, type EventSummary } from './timetrial';
import { storage } from './platform';

type Pt = [number, number];
const LAPS = 2, RIVALS = 5, PASS = 14, OFF_ROUTE = 70, RESPAWN = 240, TAKEDOWN_BOOST = 30;
const LIVERY = ['#1d6fe0', '#f2c200', '#19a35b', '#7a3fd1', '#ff7a1a'];
const PACE = [37, 35.5, 34, 33, 31.5]; // m/s sui rettilinei (il giocatore arriva a ~62)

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
  const turnAhead = (s: number) => {
    const [, d0] = at(s), [, d1] = at(s + 45);
    return Math.abs(Math.atan2(d0[0] * d1[1] - d0[1] * d1[0], d0[0] * d1[0] + d0[1] * d1[1]));
  };

  const bi = world.bodyInterface, v3 = new Jolt.Vec3(0, 0, 0), q = new Jolt.Quat(0, 0, 0, 1), rp = new Jolt.RVec3(0, 0, 0);
  const im = new THREE.InstancedMesh(bakeCar(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.3 }), RIVALS);
  im.castShadow = true; im.frustumCulled = false; im.visible = false;
  LIVERY.forEach((c, i) => im.setColorAt(i, new THREE.Color(c)));
  scene.add(im);
  type Rival = { body: any; id: any; s: number; v: number; lane: number; cmd: Pt; free: number; stuck: number; prev: THREE.Vector3; hp: number; hitT: number; color: string };
  const rivals: Rival[] = LIVERY.map((color, i) => {
    const body = world.createDynamicBox({ x: 0, y: -200 - i * 5, z: 0, hx: 0.9, hy: 0.6, hz: 2.1, mass: 1400, friction: 0.6, activate: false });
    return { body, id: body.GetID(), s: 0, v: 0, lane: 0, cmd: [0, 0], free: 0, stuck: 0, prev: new THREE.Vector3(0, -200, 0), hp: 100, hitT: 1e9, color };
  });
  const takedownFx: { x: number; y: number; z: number; vx: number; vz: number; color: string }[] = [];
  const put = (r: Rival, s: number, v: number) => {
    const [[x, z], [fx, fz]] = at(s);
    r.s = s; r.v = v; r.free = 0; r.stuck = 0; r.hp = 100; r.hitT = 1e9;
    const y = level(x - fz * r.lane, z + fx * r.lane) + 0.8;
    rp.Set(x - fz * r.lane, y, z + fx * r.lane); q.Set(0, Math.sin(Math.atan2(fx, fz) / 2), 0, Math.cos(Math.atan2(fx, fz) / 2));
    bi.SetPositionAndRotation(r.id, rp, q, Jolt.EActivation_Activate);
    v3.Set(0, 0, 0); bi.SetAngularVelocity(r.id, v3);
    r.cmd = [fx * v, fz * v]; v3.Set(r.cmd[0], 0, r.cmd[1]); bi.SetLinearVelocity(r.id, v3);
    r.prev.set(x - fz * r.lane, y, z + fx * r.lane);
  };
  const park = (r: Rival, i: number) => { rp.Set(0, -200 - i * 5, 0); bi.SetPosition(r.id, rp, Jolt.EActivation_DontActivate); v3.Set(0, 0, 0); bi.SetLinearVelocity(r.id, v3); r.prev.set(0, -200, 0); };

  const startGate = buildGate(scene, true), nextGate = buildGate(scene, false);
  const place = (g: THREE.Group, i: number) => { const { p, dir } = route.gates[i]; g.position.set(p[0], level(p[0], p[1]), p[1]); g.rotation.y = Math.atan2(dir[0], dir[1]); };
  place(startGate, 0);

  let state: 'free' | 'run' | 'cool' = 'free', me = 0, off = 0, cool = 0, takedowns = 0, flash = 0, next = 1, lap = 1, steps = 0;
  let result: { pos: number; takedowns: number; steps: number } | null = null, lost = false;
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  const position = () => 1 + rivals.filter((r) => r.s > me).length;

  return {
    /** Passo fisso. Ritorna il boost guadagnato in questo passo (takedown). */
    step(pose: { x: number; z: number; yaw: number }, playerSpeed: number, impact = 0): number {
      if (state === 'cool' && ++cool > 300) state = 'free';
      if (state === 'free') {
        if (Math.hypot(pose.x - route.gates[0].p[0], pose.z - route.gates[0].p[1]) < PASS) {
          state = 'run'; me = 0; off = 0; takedowns = 0; next = 1; lap = 1; steps = 0; result = null; lost = false; im.visible = true;
          rivals.forEach((r, i) => { r.lane = i % 2 ? 2.6 : -2.6; put(r, 18 + i * 11, Math.max(20, playerSpeed)); });
        }
        return 0;
      }
      if (state !== 'run') return 0;
      steps++;
      // Progressione del giocatore lungo il giro (sempre crescente: s totale, giri compresi).
      const [s, d] = project(pose.x, pose.z, me);
      me = s;
      off = d > OFF_ROUTE ? off + 1 : 0;
      if (off > 300) { state = 'cool'; cool = 0; lost = true; im.visible = false; rivals.forEach(park); return 0; }
      if (Math.hypot(pose.x - route.gates[next].p[0], pose.z - route.gates[next].p[1]) < PASS) {
        if (next === 0) {
          if (lap === LAPS) {
            result = { pos: position(), takedowns, steps };
            if (KEY && (!best || result.pos < best.pos || (result.pos === best.pos && result.takedowns > best.takedowns))) {
              best = { pos: result.pos, takedowns: result.takedowns };
              try { storage.set(KEY, JSON.stringify(best)); } catch { /* quota esaurita */ }
            }
            state = 'cool'; cool = 0; im.visible = false; rivals.forEach(park);
            return 0;
          }
          lap++;
        }
        next = (next + 1) % route.gates.length;
      }
      let boost = 0;
      if (flash) flash--;
      for (const r of rivals) {
        const p = r.body.GetPosition(), x = p.GetX(), z = p.GetZ();
        r.prev.set(x, p.GetY(), z);
        if (r.free) {
          // dopo RESPAWN passi rinasce 60 m dietro al giocatore, lanciato
          if (++r.free > RESPAWN) put(r, me - 60, 28);
          continue;
        }
        const v = r.body.GetLinearVelocity();
        r.hitT++;
        // Danni e takedown rivale (ticket 05 Q9): salute 0-100; colpo forte diretto o salute a 0 entro 2 s (120 passi) da un contatto col giocatore = takedown!
        const lx = (x - pose.x) * Math.cos(pose.yaw) - (z - pose.z) * Math.sin(pose.yaw), lz = (x - pose.x) * Math.sin(pose.yaw) + (z - pose.z) * Math.cos(pose.yaw);
        const dvx = v.GetX() - r.cmd[0], dvz = v.GetZ() - r.cmd[1], dv = Math.hypot(dvx, dvz);
        const playerHit = impact > 1.2 && Math.abs(lx) < 2.3 && Math.abs(lz) < 4.7 && dv > 2.6 && dvx * (x - pose.x) + dvz * (z - pose.z) > 0;
        if (playerHit) {
          r.hitT = 0;
          r.hp = Math.max(0, r.hp - (dv > 3.2 ? 100 : dv * 24));
        } else if (r.hitT < 120 && dv > 4.2) {
          // Spinto contro un muro/ostacolo entro 2 s dal tuo contatto (Q9)
          r.hp = Math.max(0, r.hp - dv * 14);
        }
        if (r.hp === 0 && r.hitT < 120) {
          r.free = 1; takedowns++; flash = 90; boost += TAKEDOWN_BOOST;
          takedownFx.push({ x, y: p.GetY(), z, vx: v.GetX(), vz: v.GetZ(), color: r.color });
          continue;
        }
        // velocità: passo del pilota, curve in arrivo, elastico sul distacco dal giocatore
        const turn = turnAhead(r.s), gap = r.s - me;
        let target = PACE[rivals.indexOf(r)] * (turn > 1 ? 0.45 : turn > 0.5 ? 0.62 : turn > 0.25 ? 0.85 : 1);
        target *= gap > 120 ? 0.82 : gap > 40 ? 0.93 : gap < -120 ? 1.25 : gap < -40 ? 1.1 : 1;
        r.v += Math.max(-9 / 60, Math.min(5 / 60, target - r.v));
        r.s += r.v / 60;
        const [[tx0, tz0], [fx, fz]] = at(r.s + 6), tx = tx0 - fz * r.lane, tz = tz0 + fx * r.lane, dl = Math.hypot(tx - x, tz - z) || 1;
        // se è rimasto indietro rispetto al suo binario (spinto, incastrato) il binario lo aspetta
        const [[bx, bz]] = at(r.s);
        if (Math.hypot(bx - fz * r.lane - x, bz + fx * r.lane - z) > 12) {
          r.s -= r.v / 60;
          if (++r.stuck > 180) { put(r, r.s, r.v * 0.5); continue; } // incastrato 3 s: torna sul binario
        } else r.stuck = 0;
        r.cmd = [((tx - x) / dl) * r.v, ((tz - z) / dl) * r.v];
        v3.Set(r.cmd[0], v.GetY(), r.cmd[1]); bi.SetLinearVelocity(r.id, v3);
        const yaw = Math.atan2(tx - x, tz - z);
        q.Set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); bi.SetRotation(r.id, q, Jolt.EActivation_Activate);
        v3.Set(0, 0, 0); bi.SetAngularVelocity(r.id, v3);
      }
      return boost;
    },
    /** Ogni frame: rivali interpolati, porte, HUD. */
    frame(hud: { tt: HTMLElement; banner: HTMLElement }, alpha: number) {
      if (im.visible) rivals.forEach((r, i) => {
        const p = r.body.GetPosition(), rot = r.body.GetRotation(), dmg = 1 - r.hp / 100;
        pv.set(r.prev.x + (p.GetX() - r.prev.x) * alpha, r.prev.y + (p.GetY() - r.prev.y) * alpha, r.prev.z + (p.GetZ() - r.prev.z) * alpha);
        im.setMatrixAt(i, m4.compose(pv, qt.set(rot.GetX(), rot.GetY(), rot.GetZ(), rot.GetW()), one.set(1 + dmg * 0.05, 1 + dmg * 0.04, 1 - dmg * 0.14)));
      });
      if (im.visible) im.instanceMatrix.needsUpdate = true;
      startGate.visible = state === 'free' || (state === 'run' && next === 0);
      nextGate.visible = state === 'run' && next !== 0;
      if (nextGate.visible) place(nextGate, next);
      setHtml(hud.tt, state === 'run'
        ? `<span>${t.race} · ${t.lap} ${lap}/${LAPS}</span><b>${position()}<small>/${RIVALS + 1}</small></b><small>${t.takedowns} ${takedowns}</small>`
        : `<span>${t.race}</span><small>${hint}</small>`);
      const show = (state === 'cool' && cool < 270) || (state === 'run' && flash > 0);
      hud.banner.classList.toggle('on', show);
      if (show) setHtml(hud.banner, state === 'run' ? `${t.takedown}<small>+${TAKEDOWN_BOOST} BOOST</small>`
        : lost ? `${t.raceLost}<small>${hint}</small>`
        : `${t.places[result!.pos - 1]}<small>${t.takedowns} ${result!.takedowns}</small>`);
    },
    target: (): Pt => route.gates[state === 'run' ? next : 0].p,
    running: () => state === 'run',
    busy: () => state !== 'free',
    /** Miglior piazzamento salvato per le schede del menu. */
    summary: (): EventSummary | null => best
      ? { badge: `${t.places[best.pos - 1]}${best.takedowns ? ` · ${best.takedowns} TD` : ''}`, won: best.pos <= 3, stars: Math.max(0, 4 - best.pos) }
      : null,
    /** Dal menu: la gara in corso finisce senza risultato, i rivali tornano al parcheggio. */
    stop() { if (state === 'run') { im.visible = false; rivals.forEach(park); } state = 'free'; result = null; lost = false; },
    /** Per la minimappa: posizioni dei rivali in gara. */
    rivals: (): Pt[] => (state === 'run' ? rivals.filter((r) => !r.free).map((r) => [r.body.GetPosition().GetX(), r.body.GetPosition().GetZ()]) : []),
    /** Takedown appena avvenuti (per pezzi staccati, scintille e fumo nero). */
    popTakedowns: () => takedownFx.splice(0, takedownFx.length),
  };
}
