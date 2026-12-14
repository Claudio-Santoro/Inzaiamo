// Traffico civile (ticket 06): poche auto sui viali, su un binario finché qualcuno le urta. Ognuna è un corpo
// dinamico a cui a ogni passo si impongono velocità e direzione lungo la corsia di destra; quando la velocità vera si
// scosta da quella comandata è stata urtata e da lì la lascia la fisica (si sbalza, gira, si ferma). Le auto lontane
// dal giocatore rinascono vicino a lui. Tutto nel passo fisso con un generatore pseudo-casuale fisso: deterministico.
// Ticket 34: precedenza a destra agli incroci, frenata davanti al giocatore e ai rivali, quante auto secondo il preset.
import * as THREE from 'three/webgpu';
import type { CityData } from './city';
import { fleetMesh, setFleetShape, FLEET_BOX, FLEET_MIX } from './fleet';
import { reflectSky } from './sky';
import { roadWidth } from './roadnet';

type Pt = [number, number];
const MAX = 22, SPEED = [11, 15], NEAR = 300, FAR = 480;
/** Auto per preset grafico (ticket 34). ponytail: il numero entra nella fisica, quindi due telefoni con preset diversi
 *  non hanno lo stesso mondo: per il multiplayer servirà un numero unico per la partita. */
export const TRAFFIC_COUNT = { low: 8, medium: 14, high: 18, ultra: 22 } as const;
/** Luce sotto la scatola sul binario (m): toccando la strada lo spigolo picchiava sulle pieghe delle rampe (ticket 34).
 *  Il disegno scende di altrettanto, così le ruote restano sull'asfalto. */
const LIFT = 0.15;
const WAIT_MAX = 120; // passi (2 s) di attesa all'incrocio dopo cui si passa comunque: niente blocchi in cerchio
const COLORS = ['#d9d6cf', '#8c9196', '#2c3036', '#6d2a2a', '#2f4a63', '#b9b4a6', '#3d5a3a', '#f0eee8', '#9a7b4f'];

type Adj = Map<string, { k: string; w: number; one: boolean }[]>;
/** Ticket 64: la componente fortemente connessa più grande (da ogni nodo si arriva a ogni altro): niente auto
 *  intrappolate in fondo a un senso unico o su un pezzo staccato dopo il filtro sulle larghezze. I doppi sensi senza
 *  uscita restano (SP31 e SR1 verso Erice, le statali al bordo dei dati: togliendo i rami ciechi sparivano 65 km su
 *  142); in fondo l'auto rinasce vicino al giocatore, come prima. */
export function largestLoop(adj: Adj): Adj {
  const live = [...adj.keys()];
  const out = (k: string) => (adj.get(k) ?? []).map((e) => e.k);
  const rev = new Map<string, string[]>();
  for (const a of live) for (const b of out(a)) (rev.get(b) ?? rev.set(b, []).get(b)!).push(a);
  // Kosaraju iterativo: ordine di uscita della visita in avanti, poi componenti sulla rete rovesciata
  const order: string[] = [], seen = new Set<string>();
  for (const s of live) {
    if (seen.has(s)) continue;
    seen.add(s);
    const stack: [string, number][] = [[s, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1], next = out(top[0])[top[1]++];
      if (next === undefined) { order.push(top[0]); stack.pop(); }
      else if (!seen.has(next)) { seen.add(next); stack.push([next, 0]); }
    }
  }
  const comp = new Map<string, number>(), size: number[] = [];
  for (let i = order.length - 1; i >= 0; i--) {
    if (comp.has(order[i])) continue;
    const c = size.length, stack = [order[i]];
    comp.set(order[i], c); size.push(0);
    while (stack.length) { const k = stack.pop()!; size[c]++; for (const p of rev.get(k) ?? []) if (!comp.has(p)) { comp.set(p, c); stack.push(p); } }
  }
  const big = size.indexOf(Math.max(...size)), keep = (k: string) => comp.get(k) === big;
  const res: Adj = new Map();
  for (const [a, list] of adj) if (keep(a)) { const l = list.filter((e) => keep(e.k)); if (l.length) res.set(a, l); }
  return res;
}

export function createTraffic(Jolt: any, world: any, scene: THREE.Scene, data: CityData, level: (x: number, z: number) => number = () => 0) {
  // Grafo dei viali: nodo -> vicini con la larghezza della strada.
  const key = (p: Pt) => p.join();
  let adj = new Map<string, { k: string; w: number; one: boolean }[]>();
  const pos = new Map<string, Pt>();
  // Ticket 64: niente traffico nelle strade strette. Solo sensi unici da 7 m (una corsia più la sosta) e doppi sensi da
  // 8 m in su, larghezza della strada disegnata (SP3 6,5 m, non gli 11 di OSM): fuori i vicoli del centro (Corso
  // Vittorio Emanuele 4,2 m, Via Libertà…), la SP3 Ericina coi tornanti e Via Erice. Con lo spostamento di sorpasso
  // (3,2 m) l'auto resta dentro anche sulla strada più stretta ammessa (senso unico 7 m: corsia a 1,4 m dal centro).
  const wide = (w: number, one: boolean) => w >= (one ? 7 : 8);
  const roads = data.roads.filter((r) => r.v && wide(roadWidth(r), !!r.oneway));
  // Punti uniti da tratti sotto i 3 m diventano un nodo solo, nel loro baricentro: le minirotonde OSM (anelli di 5 m di
  // raggio a tratti da 1-2 m) erano il posto dove le auto si incastravano (ticket 34 e 64); così sono un incrocio, con
  // le sue precedenze.
  const root = new Map<string, string>();
  const find = (k: string): string => { let r = k; while (root.has(r) && root.get(r) !== r) r = root.get(r)!; return r; };
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const [a, b] = [r.pts[i - 1], r.pts[i]];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 3) { const ra = find(key(a)), rb = find(key(b)); if (ra !== rb) root.set(rb, ra); }
  }
  const sum = new Map<string, [number, number, number]>(); // radice -> somma x, somma z, quanti punti
  for (const k of new Set([...root.keys(), ...root.values()])) {
    const r = find(k), s = sum.get(r) ?? sum.set(r, [0, 0, 0]).get(r)!, [x, z] = k.split(',').map(Number);
    s[0] += x; s[1] += z; s[2]++;
  }
  const node = (p: Pt): Pt => { const s = sum.get(find(key(p))); return s ? [s[0] / s[2], s[1] / s[2]] : p; };
  for (const r of roads) for (let i = 1, w = roadWidth(r); i < r.pts.length; i++) {
    const [p0, p1] = [node(r.pts[i - 1]), node(r.pts[i])];
    if (key(p0) === key(p1)) continue; // tratto dentro un nodo unito
    for (const [a, b] of r.oneway ? [[p0, p1]] : [[p0, p1], [p1, p0]]) {
      pos.set(key(a), a); pos.set(key(b), b); // anche l'arrivo: in fondo a un senso unico è solo arrivo
      (adj.get(key(a)) ?? adj.set(key(a), []).get(key(a))!).push({ k: key(b), w, one: !!r.oneway });
    }
  }
  adj = largestLoop(adj);
  const nodes = [...adj.keys()];
  // incroci veri: nodi con 3 o più strade (contando anche i sensi unici in arrivo)
  const links = new Map<string, Set<string>>();
  for (const [a, list] of adj) for (const { k } of list) { (links.get(a) ?? links.set(a, new Set()).get(a)!).add(k); (links.get(k) ?? links.set(k, new Set()).get(k)!).add(a); }
  const junction = (k: string) => (links.get(k)?.size ?? 0) >= 3;
  let seed = 12345;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const bi = world.bodyInterface, v3 = new Jolt.Vec3(0, 0, 0), q = new Jolt.Quat(0, 0, 0, 1), rp = new Jolt.RVec3(0, 0, 0);
  type Car = { body: any; id: any; from: string; to: string; w: number; one: boolean; speed: number; free: number; nm: number; still: number; mark: Pt; cmd: Pt; prev: THREE.Vector3; dent: number; color: string; go: boolean; wait: number; block: number; pass: number; nap: number };
  const cars: Car[] = [];
  const hits: { x: number; y: number; z: number; vx: number; vz: number; color: string }[] = [];

  const place = (c: Car, near: Pt, yaw = 0, min = 150) => {
    // un nodo dei viali tra min (40 alla partenza, 150 poi: non spunta sotto gli occhi) e NEAR metri, davanti al giocatore nei primi 60 tentativi (poi ovunque, poi uno qualsiasi)
    let k = '';
    for (let i = 0; i < 120; i++) {
      const n = nodes[Math.floor(rnd() * nodes.length)], [x, z] = pos.get(n)!, d = Math.hypot(x - near[0], z - near[1]);
      const front = ((x - near[0]) * Math.sin(yaw) + (z - near[1]) * Math.cos(yaw)) / (d || 1) > 0.5;
      if (d > min && d < NEAR && (front || i >= 60) && cars.every((o) => o === c || o.body.GetPosition().GetY() < -50 || Math.hypot(o.body.GetPosition().GetX() - x, o.body.GetPosition().GetZ() - z) > 25)) { k = n; break; }
    }
    // Ticket 64: nessun viale largo vicino (in cima a Erice, ora che la SP3 è fuori): l'auto aspetta sotto terra e riprova
    // fra 1 s. Prima finiva su un nodo qualsiasi della città, oltre FAR, e rinasceva a ogni passo.
    if (!k) { park(c, cars.indexOf(c)); c.nap = 60; return; }
    const nb = adj.get(k)!, e = nb[Math.floor(rnd() * nb.length)];
    c.from = k; c.to = e.k; c.w = e.w; c.one = e.one; c.speed = SPEED[0] + rnd() * (SPEED[1] - SPEED[0]); c.free = 0; c.still = 0; c.dent = 0; c.go = false; c.wait = 0; c.block = 0; c.pass = 0;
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
    const [ax, az] = pos.get(c.from)!, [bx, bz] = pos.get(c.to)!, [fx, fz] = dir(c), off = (c.one ? c.w / 5 : c.w / 4) - (c.pass ? 3.2 : 0); // in sorpasso: 3,2 m a sinistra
    return [ax + (bx - ax) * t - fz * off, az + (bz - az) * t + fx * off];
  };

  const shapeOf = (i: number) => FLEET_MIX[i % FLEET_MIX.length];
  // Tutte le auto in una InstancedMesh (una chiamata di disegno, più una per l'ombra).
  const im = fleetMesh(MAX); // sagoma per istanza (ticket 43)
  im.castShadow = true; im.frustumCulled = false;
  const col = new THREE.Color(), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
  for (let i = 0; i < MAX; i++) { im.setColorAt(i, col.set(COLORS[i % COLORS.length])); setFleetShape(im, i, shapeOf(i)); }
  im.name = 'traffico';
  scene.add(im);
  reflectSky(im); // vernice lucida come prima del ticket 32
  for (let i = 0; i < MAX; i++) {
    const { hx, hz } = FLEET_BOX[shapeOf(i)];
    const body = world.createDynamicBox({ x: 0, y: -100, z: 0, hx, hy: 0.6, hz, mass: 1300, friction: 0.6, activate: true });
    cars.push({ body, id: body.GetID(), from: '', to: '', w: 9, one: false, speed: 12, free: 0, nm: 0, still: 0, mark: [0, 0], cmd: [0, 0], prev: new THREE.Vector3(), dent: 0, color: COLORS[i % COLORS.length], go: false, wait: 0, block: 0, pass: 0, nap: 0 });
  }
  let started = false, count: number = TRAFFIC_COUNT.medium, stuck = 0, me: Pt = [0, 0];
  // auto oltre il numero del preset: sotto terra, ferme, fuori dal disegno
  const park = (c: Car, i: number) => { rp.Set(i * 10, -100, 0); bi.SetPosition(c.id, rp, Jolt.EActivation_DontActivate); v3.Set(0, 0, 0); bi.SetLinearVelocity(c.id, v3); c.prev.set(i * 10, -100, 0); bi.DeactivateBody(c.id); };
  cars.forEach(park); // a dormire finché non servono: Jolt non le simula
  const active = () => cars.slice(0, count);

  return {
    mesh: im, // replay dello schianto (ticket 39)
    /** Passo fisso, prima della fisica. Ritorna i quasi-incidenti di questo passo (sfiorate senza toccare).
     *  off: niente traffico (prove a tempo); le auto stanno sotto terra e rinascono quando torna false. */
    step(player: { x: number; z: number; yaw: number }, playerSpeed: number, off = false, rivals: Pt[] = []) {
      if (off) {
        if (started) { started = false; im.visible = false; cars.forEach(park); }
        return 0;
      }
      im.visible = true;
      me = [player.x, player.z];
      if (!started) { started = true; for (const c of active()) place(c, me, player.yaw, 40); }
      let nearMiss = 0;
      const live = active();
      for (const c of live) {
        const p = c.body.GetPosition(), x = p.GetX(), y = p.GetY(), z = p.GetZ(); // p è un temporaneo di Jolt: le altre GetPosition lo riscrivono
        c.prev.set(x, y, z);
        if (c.nm) c.nm--;
        const dPlayer = Math.hypot(x - player.x, z - player.z);
        if (c.nap && --c.nap) continue;
        if (dPlayer > FAR || y < -3 || (c.free > 600 && dPlayer > 150)) { place(c, me, player.yaw); continue; }
        if (c.free) { c.free++; continue; }
        const v = c.body.GetLinearVelocity();
        // ponytail: incastrata (spigolo, coda, minirotonde) per 4 s lontano dal giocatore, o 12 s anche vicino: rinasce.
        // Curve sui dati OSM al posto delle rette se serve.
        if (++c.still >= 240 && c.still % 60 === 0) {
          if (Math.hypot(x - c.mark[0], z - c.mark[1]) >= 4) { c.still = 0; c.mark = [x, z]; }
          else if (dPlayer > 60 || c.still >= 720) { stuck++; place(c, me, player.yaw); continue; }
        }
        // urtata dal giocatore: ora decide la fisica e il muso/coda si ammacca (ticket 05 Q12, senza salute).
        // Ticket 64: entro 8 m (a contatto i centri distano meno di 6 m), non 20: a 17 m dal giocatore fermo le auto che
        // sbandavano da sole sulle minirotonde fatte di tratti da 1-2 m diventavano rottami e tappavano l'incrocio.
        if (dPlayer < 8 && Math.hypot(v.GetX() - c.cmd[0], v.GetZ() - c.cmd[1]) > 2.5) {
          c.free = 1; c.dent = Math.min(1, c.dent + 0.75);
          hits.push({ x, y, z, vx: v.GetX(), vz: v.GetZ(), color: c.color });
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
          c.from = c.to; c.to = e.k; c.w = e.w; c.one = e.one; c.go = false; c.wait = 0;
        }
        // frena se ha qualcuno davanti (stessa corsia o incrocio): altre auto, il giocatore, i rivali
        let ahead = Infinity;
        const [fx, fz] = dir(c);
        const front = (ox: number, oz: number) => {
          const dx = ox - x, dz = oz - z, along = dx * fx + dz * fz;
          if (along > 0 && along < ahead && Math.abs(dx * fz - dz * fx) < 2.6) ahead = along;
        };
        for (const o of live) if (o !== c) { const op = o.body.GetPosition(); front(op.GetX(), op.GetZ()); }
        front(player.x, player.z);
        for (const [rx, rz] of rivals) front(rx, rz);
        let sp = c.speed * Math.min(1, Math.max(0, (ahead - 7) / 12));
        // ferma 3 s dietro qualcuno fermo (non a un incrocio): lo supera a sinistra per 4 s
        // ponytail: non guarda chi arriva nell'altra corsia, lo evita solo la frenata; controllo dell'altra corsia se serve
        if (c.pass) c.pass--;
        else if (ahead < 12 && sp < 1) { if (++c.block > 180) { c.pass = 240; c.block = 0; } }
        else c.block = 0;
        // incrocio vero davanti: precedenza a chi è già dentro e a chi arriva da destra; si ferma prima della linea
        const dn = Math.hypot(bx - x, bz - z), stop = c.w / 2 + 4;
        if (!c.go && junction(c.to) && dn < stop + 14) {
          const free = c.wait >= WAIT_MAX || live.every((o) => {
            if (o === c || o.free || (o.to !== c.to && o.from !== c.to)) return true;
            const op = o.body.GetPosition(), [ox, oz] = [op.GetX() - bx, op.GetZ() - bz], od = Math.hypot(ox, oz);
            if (o.from === c.to) return od > o.w / 2 + 4; // ne sta uscendo
            if (o.go) return od > o.w / 2 + 6; // dentro l'incrocio: si aspetta che esca
            const [gx, gz] = dir(o);
            return !(od < stop + 14 && Math.abs(gx * fx + gz * fz) < 0.7 && ox * -fz + oz * fx > 0); // da destra, di traverso
          });
          if (free) c.go = true;
          else { c.wait++; sp = Math.min(sp, Math.max(0, dn - stop) * 0.8); }
        }
        // segue un punto della corsia 8 m avanti
        const len = Math.hypot(bx - ax, bz - az) || 1;
        const t = Math.min(1, (((x - ax) * fx + (z - az) * fz) + 8) / len);
        const [tx, tz] = lane(c, t), dl = Math.hypot(tx - x, tz - z) || 1;
        // anche la velocità verticale segue la strada (pendenza più una molla verso la quota, LIFT sopra) e il muso si
        // inclina: con la sola orizzontale in salita la scatola picchiava contro la rampa, saltava e perdeva fino a
        // 15 m/s, scambiato per un urto del giocatore entro 20 m (l'auto restava ferma in corsia).
        const ux = (tx - x) / dl, uz = (tz - z) / dl, gr = (level(x + ux * 2, z + uz * 2) - level(x - ux * 2, z - uz * 2)) / 4;
        c.cmd = [ux * sp, uz * sp];
        v3.Set(c.cmd[0], gr * sp + (level(x, z) + 0.6 + LIFT - y) * 8, c.cmd[1]); bi.SetLinearVelocity(c.id, v3);
        const yaw = Math.atan2(tx - x, tz - z);
        qt.setFromEuler(eu.set(-Math.atan(gr), yaw, 0));
        q.Set(qt.x, qt.y, qt.z, qt.w); bi.SetRotation(c.id, q, Jolt.EActivation_Activate);
        v3.Set(0, 0, 0); bi.SetAngularVelocity(c.id, v3);
      }
      return nearMiss;
    },
    /** Quante auto (preset grafico: TRAFFIC_COUNT); quelle in più vanno sotto terra. */
    setCount(n: number) {
      n = Math.max(0, Math.min(MAX, n));
      if (started) { for (let i = n; i < count; i++) park(cars[i], i); for (let i = count; i < n; i++) place(cars[i], me); }
      count = n;
    },
    /** Auto rinate perché incastrate (prove del ticket 34). */
    stuck: () => stuck,
    /** Stato delle auto (prove del ticket 34). */
    debug: () => active().filter((c) => !c.nap).map(({ body, free, wait, go, block, pass, from, to }) => ({ free, wait, go, block, pass, j: junction(to), from, to, y: body.GetPosition().GetY(), vy: body.GetLinearVelocity().GetY() })),
    /** Posizioni [x, z] delle auto (minimappa, test). */
    positions: () => (started ? active().filter((c) => !c.nap).map((c) => [c.body.GetPosition().GetX(), c.body.GetPosition().GetZ()] as Pt) : []),
    /** Posizione e velocità [x, z, vx, vz] delle auto (i rivali le schivano). Chi aspetta sotto terra (nap) non c'è. */
    moving: () => (started ? active().filter((c) => !c.nap).map((c) => { const p = c.body.GetPosition(), x = p.GetX(), z = p.GetZ(), v = c.body.GetLinearVelocity(); return [x, z, v.GetX(), v.GetZ()]; }) : []),
    /** Urti appena avvenuti col traffico (per scintille e pezzi staccati, solo grafica). */
    popHits: () => hits.splice(0, hits.length),
    /** Ogni frame: pose interpolate tra il passo precedente e l'attuale (con ammaccatura longitudinale Q12). */
    sync(alpha: number) {
      cars.forEach((c, i) => {
        if (i >= count) { im.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
        const p = c.body.GetPosition(), r = c.body.GetRotation();
        at.set(c.prev.x + (p.GetX() - c.prev.x) * alpha, c.prev.y + (p.GetY() - c.prev.y) * alpha - (c.free ? 0 : LIFT), c.prev.z + (p.GetZ() - c.prev.z) * alpha);
        sc.set(1 + c.dent * 0.04, 1 + c.dent * 0.03, 1 - c.dent * 0.14);
        im.setMatrixAt(i, m4.compose(at, qt.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()), sc));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}
