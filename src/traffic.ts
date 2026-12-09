// Traffico civile (ticket 06): poche auto sui viali, su un binario finché qualcuno le urta. Ognuna è un corpo
// dinamico a cui a ogni passo si impongono velocità e direzione lungo la corsia di destra; quando la velocità vera si
// scosta da quella comandata è stata urtata e da lì la lascia la fisica (si sbalza, gira, si ferma). Le auto lontane
// dal giocatore rinascono vicino a lui. Tutto nel passo fisso con un generatore pseudo-casuale fisso: deterministico.
import * as THREE from 'three/webgpu';
import type { CityData } from './city';
import { fleetMesh, setFleetShape, FLEET_BOX, FLEET_MIX } from './fleet';
import { reflectSky } from './sky';

type Pt = [number, number];
const COUNT = 14, SPEED = [11, 15], NEAR = 300, FAR = 480;
const COLORS = ['#d9d6cf', '#8c9196', '#2c3036', '#6d2a2a', '#2f4a63', '#b9b4a6', '#3d5a3a', '#f0eee8', '#9a7b4f'];

export function createTraffic(Jolt: any, world: any, scene: THREE.Scene, data: CityData, level: (x: number, z: number) => number = () => 0) {
  // Grafo dei viali: nodo -> vicini con la larghezza della strada.
  const key = (p: Pt) => p.join();
  const pos = new Map<string, Pt>(), adj = new Map<string, { k: string; w: number; one: boolean }[]>();
  for (const r of data.roads) if (r.v) for (let i = 1; i < r.pts.length; i++) {
    for (const [a, b] of r.oneway ? [[r.pts[i - 1], r.pts[i]]] : [[r.pts[i - 1], r.pts[i]], [r.pts[i], r.pts[i - 1]]]) {
      pos.set(key(a), a); pos.set(key(b), b); // anche l'arrivo: in fondo a un senso unico è solo arrivo
      (adj.get(key(a)) ?? adj.set(key(a), []).get(key(a))!).push({ k: key(b), w: r.w, one: !!r.oneway });
    }
  }
  const nodes = [...adj.keys()];
  let seed = 12345;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const bi = world.bodyInterface, v3 = new Jolt.Vec3(0, 0, 0), q = new Jolt.Quat(0, 0, 0, 1), rp = new Jolt.RVec3(0, 0, 0);
  type Car = { body: any; id: any; from: string; to: string; w: number; one: boolean; speed: number; free: number; nm: number; still: number; mark: Pt; cmd: Pt; prev: THREE.Vector3; dent: number; color: string };
  const cars: Car[] = [];
  const hits: { x: number; y: number; z: number; vx: number; vz: number; color: string }[] = [];

  const place = (c: Car, near: Pt, yaw = 0, min = 150) => {
    // un nodo dei viali tra min (40 alla partenza, 150 poi: non spunta sotto gli occhi) e NEAR metri, davanti al giocatore nei primi 60 tentativi (poi ovunque, poi uno qualsiasi)
    let k = nodes[Math.floor(rnd() * nodes.length)];
    for (let i = 0; i < 120; i++) {
      const n = nodes[Math.floor(rnd() * nodes.length)], [x, z] = pos.get(n)!, d = Math.hypot(x - near[0], z - near[1]);
      const front = ((x - near[0]) * Math.sin(yaw) + (z - near[1]) * Math.cos(yaw)) / (d || 1) > 0.5;
      if (d > min && d < NEAR && (front || i >= 60) && cars.every((o) => o === c || o.body.GetPosition().GetY() < -50 || Math.hypot(o.body.GetPosition().GetX() - x, o.body.GetPosition().GetZ() - z) > 25)) { k = n; break; }
    }
    const nb = adj.get(k)!, e = nb[Math.floor(rnd() * nb.length)];
    c.from = k; c.to = e.k; c.w = e.w; c.one = e.one; c.speed = SPEED[0] + rnd() * (SPEED[1] - SPEED[0]); c.free = 0; c.still = 0; c.dent = 0;
    const [x, z] = lane(c, 0);
    c.mark = [x, z];
    const [fx, fz] = dir(c);
    const y = level(x, z) + 0.8;
    rp.Set(x, y, z); q.Set(0, Math.sin(Math.atan2(fx, fz) / 2), 0, Math.cos(Math.atan2(fx, fz) / 2));
    bi.SetPositionAndRotation(c.id, rp, q, Jolt.EActivation_Activate);
    v3.Set(0, 0, 0); bi.SetAngularVelocity(c.id, v3);
    c.cmd = [fx * c.speed, fz * c.speed]; v3.Set(c.cmd[0], 0, c.cmd[1]); bi.SetLinearVelocity(c.id, v3);
    c.prev.set(x, y, z);
  };
  const dir = (c: Car): Pt => {
    const [ax, az] = pos.get(c.from)!, [bx, bz] = pos.get(c.to)!, l = Math.hypot(bx - ax, bz - az) || 1;
    return [(bx - ax) / l, (bz - az) / l];
  };
  // punto della corsia di destra a frazione t del tratto (sui sensi unici la corsia di destra delle due)
  const lane = (c: Car, t: number): Pt => {
    const [ax, az] = pos.get(c.from)!, [bx, bz] = pos.get(c.to)!, [fx, fz] = dir(c), off = c.one ? c.w / 5 : c.w / 4;
    return [ax + (bx - ax) * t - fz * off, az + (bz - az) * t + fx * off];
  };

  // Tutte le auto in una InstancedMesh (una chiamata di disegno, più una per l'ombra).
  const shapeOf = (i: number) => FLEET_MIX[i % FLEET_MIX.length];
  const im = fleetMesh(COUNT); // sagoma per istanza (ticket 43)
  im.castShadow = true; im.frustumCulled = false;
  const col = new THREE.Color(), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) { im.setColorAt(i, col.set(COLORS[i % COLORS.length])); setFleetShape(im, i, shapeOf(i)); }
  im.name = 'traffico';
  scene.add(im);
  reflectSky(im); // vernice lucida come prima del ticket 32
  for (let i = 0; i < COUNT; i++) {
    const { hx, hz } = FLEET_BOX[shapeOf(i)];
    const body = world.createDynamicBox({ x: 0, y: -100, z: 0, hx, hy: 0.6, hz, mass: 1300, friction: 0.6, activate: true });
    cars.push({ body, id: body.GetID(), from: '', to: '', w: 9, one: false, speed: 12, free: 0, nm: 0, still: 0, mark: [0, 0], cmd: [0, 0], prev: new THREE.Vector3(), dent: 0, color: COLORS[i % COLORS.length] });
  }
  let started = false;

  return {
    /** Passo fisso, prima della fisica. Ritorna i quasi-incidenti di questo passo (sfiorate senza toccare).
     *  off: niente traffico (prove a tempo); le auto stanno sotto terra e rinascono quando torna false. */
    step(player: { x: number; z: number; yaw: number }, playerSpeed: number, off = false) {
      if (off) {
        if (started) {
          started = false; im.visible = false;
          cars.forEach((c, i) => { rp.Set(i * 10, -100, 0); bi.SetPosition(c.id, rp, Jolt.EActivation_DontActivate); v3.Set(0, 0, 0); bi.SetLinearVelocity(c.id, v3); c.prev.set(i * 10, -100, 0); });
        }
        return 0;
      }
      im.visible = true;
      const me: Pt = [player.x, player.z];
      if (!started) { started = true; for (const c of cars) place(c, me, player.yaw, 40); }
      let nearMiss = 0;
      for (const c of cars) {
        const p = c.body.GetPosition(), x = p.GetX(), z = p.GetZ();
        c.prev.set(x, p.GetY(), z);
        if (c.nm) c.nm--;
        const dPlayer = Math.hypot(x - player.x, z - player.z);
        if (dPlayer > FAR || p.GetY() < -3 || (c.free > 600 && dPlayer > 150)) { place(c, me, player.yaw); continue; }
        if (c.free) { c.free++; continue; }
        const v = c.body.GetLinearVelocity();
        // ponytail: incastrata (spigolo, coda) per 4 s lontano dal giocatore: rinasce. Curve sui dati OSM al posto delle rette se serve.
        if (++c.still >= 240) {
          if (Math.hypot(x - c.mark[0], z - c.mark[1]) < 4 && dPlayer > 60) { place(c, me, player.yaw); continue; }
          c.still = 0; c.mark = [x, z];
        }
        // urtata dal giocatore: ora decide la fisica e il muso/coda si ammacca (ticket 05 Q12, senza salute).
        if (dPlayer < 20 && Math.hypot(v.GetX() - c.cmd[0], v.GetZ() - c.cmd[1]) > 2.5) {
          c.free = 1; c.dent = Math.min(1, c.dent + 0.75);
          hits.push({ x, y: p.GetY(), z, vx: v.GetX(), vz: v.GetZ(), color: c.color });
          continue;
        }
        // quasi-incidente: il giocatore passa a meno di 3 m dal centro, veloce, senza urto
        if (dPlayer < 3.2 && Math.abs(playerSpeed) > 18 && !c.nm) { nearMiss++; c.nm = 90; }
        // avanza: a fine tratto sceglie il prossimo (niente inversioni a U se c'è altro)
        const [ax, az] = pos.get(c.from)!, [bx, bz] = pos.get(c.to)!;
        if (Math.hypot(bx - x, bz - z) < c.w / 2 + 2) {
          const next = (adj.get(c.to) ?? []).filter((e) => e.k !== c.from);
          if (!next.length) { place(c, me, player.yaw); continue; } // vicolo cieco (fine dei dati o senso unico)
          const e = next[Math.floor(rnd() * next.length)];
          c.from = c.to; c.to = e.k; c.w = e.w; c.one = e.one;
        }
        // frena se ha un'altra auto davanti (stessa corsia o incrocio): niente tamponamenti tra civili
        let ahead = Infinity;
        for (const o of cars) if (o !== c) {
          const op = o.body.GetPosition(), dx = op.GetX() - x, dz = op.GetZ() - z, along = (dx * c.cmd[0] + dz * c.cmd[1]) / (c.speed || 1);
          if (along > 0 && along < ahead && Math.abs(dx * c.cmd[1] - dz * c.cmd[0]) / (c.speed || 1) < 2.6) ahead = along;
        }
        const sp = c.speed * Math.min(1, Math.max(0, (ahead - 7) / 12));
        // segue un punto della corsia 8 m avanti
        const [fx, fz] = dir(c), len = Math.hypot(bx - ax, bz - az) || 1;
        const t = Math.min(1, (((x - ax) * fx + (z - az) * fz) + 8) / len);
        const [tx, tz] = lane(c, t), dl = Math.hypot(tx - x, tz - z) || 1;
        c.cmd = [((tx - x) / dl) * sp, ((tz - z) / dl) * sp];
        v3.Set(c.cmd[0], v.GetY(), c.cmd[1]); bi.SetLinearVelocity(c.id, v3);
        const yaw = Math.atan2(tx - x, tz - z);
        q.Set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); bi.SetRotation(c.id, q, Jolt.EActivation_Activate);
        v3.Set(0, 0, 0); bi.SetAngularVelocity(c.id, v3);
      }
      return nearMiss;
    },
    /** Posizioni [x, z] delle auto (minimappa, test). */
    positions: () => (started ? cars.map((c) => [c.body.GetPosition().GetX(), c.body.GetPosition().GetZ()] as Pt) : []),
    /** Posizione e velocità [x, z, vx, vz] delle auto (i rivali le schivano). */
    moving: () => (started ? cars.map((c) => { const p = c.body.GetPosition(), x = p.GetX(), z = p.GetZ(), v = c.body.GetLinearVelocity(); return [x, z, v.GetX(), v.GetZ()]; }) : []),
    /** Urti appena avvenuti col traffico (per scintille e pezzi staccati, solo grafica). */
    popHits: () => hits.splice(0, hits.length),
    /** Ogni frame: pose interpolate tra il passo precedente e l'attuale (con ammaccatura longitudinale Q12). */
    sync(alpha: number) {
      cars.forEach((c, i) => {
        const p = c.body.GetPosition(), r = c.body.GetRotation();
        at.set(c.prev.x + (p.GetX() - c.prev.x) * alpha, c.prev.y + (p.GetY() - c.prev.y) * alpha, c.prev.z + (p.GetZ() - c.prev.z) * alpha);
        sc.set(1 + c.dent * 0.04, 1 + c.dent * 0.03, 1 - c.dent * 0.14);
        im.setMatrixAt(i, m4.compose(at, qt.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()), sc));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}
