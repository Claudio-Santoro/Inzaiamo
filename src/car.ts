// L'auto: veicolo Jolt (kit jolt-driving in src/physics/, invariato) + aiuti arcade tarati per guidare
// come l'auto Rapier che preferiva l'utente (ticket wayfinder 01). Avanti = +Z locale, sterzo +1 = destra.
import * as THREE from 'three/webgpu';
import { uv, uniform, float, abs, exp, clamp, smoothstep, length } from 'three/tsl';
import { WheeledVehicle } from './physics/jolt-vehicle.js';
import type { Input } from './input';
import { SEA_Y } from './city';
import { buildCarMesh, buildFuatGlass, buildFuatWheel, dentCar, CARS, type CarGlass, type CarId } from './carModel';

// Auto: 1200 kg, 4WD (con le gomme di Jolt la sola trazione posteriore pattina), ~62 m/s di punta.
// Velocità massima = maxRPM·2π/60 / (gearRatio·3.42) · wheelRadius. 0-100 in 3,6 s.
export const TUNE = {
  halfExtents: [0.95, 0.5, 2.1], bodyLift: 0.15, comDrop: 0.35, mass: 1200,
  wheelRadius: 0.36, wheelWidth: 0.26, halfTrack: 0.85, halfWheelbase: 1.35, mountY: 0, restHeight: 0.75,
  suspRest: 0.4, engineTorque: 2000, maxRPM: 7000, gearRatio: 1.25, reverseRatio: -2.5,
  maxBrakeTorque: 3500, differentials: [[0, 1, 0.5], [2, 3, 0.5]], topSpeed: 62,
  // Freno a mano che fa derapare invece di frenare (il kit di serie: 24000 Nm e 12 m/s² di decelerazione).
  maxHandBrakeTorque: 1500, handbrakeDecel: 1,
  airGravity: 2.5, // ticket 30: salti brevi (il kit: 1,9)
};

// Aiuti arcade, tarati misurando (vedi ticket 01 + sterzata smooth):
//   yaw: quanto della differenza di rotazione si corregge a ogni passo (più morbido = sterzata fluida senza scatti)
//   aMax: tetto di accelerazione laterale (m/s²): quanto stringe la curva ad alta velocità
//   grip: quanto la velocità viene ruotata verso il muso a ogni passo (l'auto va dove punta)
//   drift / driftGrip / driftDecel: col freno a mano, rotazione in più (× imbardata e tetto), aderenza residua, velocità
//     persa al massimo (m/s²); hbStop / hbStopV: sotto hbStopV (m/s) il freno a mano frena fino a hbStop m/s² e taglia il gas
//   steerLow / steerHigh / L: angolo di sterzo da fermo e a velocità massima (rad), passo (m)
//   steerIn / steerInFall / steerOut / steerCounter: velocità del volante (corse al secondo) in attacco da fermo, quanto
//     cala a velocità massima, nel ritorno al centro e nel controsterzo; steerCurve: quanto ammorbidisce vicino al centro
//   driftIn / driftOut: rapidità di entrata e uscita dalla derapata col freno a mano (1/s)
//   brake: decelerazione in più del freno, oltre l'aderenza delle gomme (m/s²)
export const ASSIST = {
  // ticket 31: yaw 0,19→0,4, volante e derapata più rapidi, freno +3 m/s² (misure in scripts/guida.mjs)
  // ticket 38: freno a mano che gira davvero (drift 0,85→1,5, driftGrip 0,035→0,075) e da piano blocca (hbStop)
  yaw: 0.4, aMax: 48, grip: 0.24, drift: 1.5, driftGrip: 0.075, driftDecel: 3, hbStop: 10, hbStopV: 10, steerLow: 0.48, steerHigh: 0.14, L: 2.7,
  steerIn: 10, steerInFall: 3, steerOut: 16, steerCounter: 18, steerCurve: 0.25, driftIn: 12, driftOut: 4.2, brake: 3,
  airLevel: 4, // ticket 30: in volo beccheggio e rollio si smorzano (1/s), si atterra sulle ruote
  rollMax: 15 * (Math.PI / 180), rollBack: 1.5, // ticket 33: a terra oltre 15° di rollio l'auto torna giù (rad/s)
};

export function createCar(Jolt: any, world: any, scene: THREE.Scene, spawn: { x: number; z: number; heading: number; level?: (x: number, z: number) => number }) {
  const heightAt = spawn.level ?? (() => 0); // quota stradale (città piatta, salita a Erice): rete e ripartenze del kit
  // heading della città: avanti = (cos h, -sin h) sul piano XZ; yaw di Jolt: 0 = +Z → atan2(dx, dz).
  const yaw = Math.atan2(Math.cos(spawn.heading), -Math.sin(spawn.heading));
  const car = new WheeledVehicle(world, { ...TUNE, spawn: { x: spawn.x, z: spawn.z }, yaw, heightAt });
  // Contatto delle ruote a raggio invece della sfera del kit: con la sfera, sugli spigoli del cordolo l'auto rollava
  // fino a 61°; col raggio 4-7°. Sul piano la guida misurata è identica (ticket 12).
  const up = new Jolt.Vec3(0, 1, 0);
  car.constraint.SetVehicleCollisionTester(new Jolt.VehicleCollisionTesterRay(world.layers.MOVING, up, (80 * Math.PI) / 180));
  Jolt.destroy(up);
  const env: any = { heightAt, surfaceAt: () => 'asphalt', groundContact: true, wetness: 0 };
  // Mare: sotto il livello della terraferma si è in acqua (il kit fa galleggiare e frena); dopo SPLASH passi si
  // riparte da dove si era in strada almeno un secondo prima, fermi e dritti. Tutto in passi fissi: deterministico.
  const SPLASH = 90, sea = () => SEA_Y;
  let wet = 0, tick = 0;
  // Danni (ticket 05): salute 0-100 che cala con la forza degli urti; a zero l'auto è distrutta, scivola per WRECK passi
  // e riparte nuova dal punto sicuro. L'urto si misura come salto di velocità orizzontale in un passo, oltre quello che
  // possono dare motore, freni e aiuti (~0,8 m/s per passo in curva al limite). Tutto a passo fisso: deterministico.
  // Danni (salute 100 = 10 tacche), scelta dell'utente: un urto qualunque, muro o frontale, costa poco (55 km/h = 1 tacca,
  // 100 km/h = 2, 150 km/h ≈ 3; frontale contro un'auto ×1,5) e da solo non distrugge. La salute va a zero solo con un
  // takedown subìto (un rivale ti colpisce forte di lato o da dietro) o se, appena toccato da un rivale, finisci a muro.
  const HIT = 2, PER_MS = 3.5, K = 0.8, FREE = 2.8, TAKEN = 6, PUSHED = 8, PUSH_WINDOW = 90, WRECK = 150;
  let nearCar: (x: number, z: number) => number = () => 0; // chi c'è addosso: 0 niente, 1 traffico, 2 rivale (lo dice main)
  let rivalT = 1e9; // passi dall'ultimo contatto con un rivale
  let armor = 1.0; // fattore danno subito (ticket 05 Q7: auto pesante perde meno, leggera di più; Fuat = 1.0)
  let top = TUNE.topSpeed, accelK = 1, gain = 0, lastGas = 0; // velocità massima e spinta dell'auto scelta (ticket 41)
  let health = 100, wreck = 0, lvx = 0, lvz = 0, placeAt: { x: number; z: number; yaw: number; v: number } | null = null;
  const zones = [0, 0, 0, 0, 0]; // ammaccature 0-1: muso, coda, fianco destro (+x), fianco sinistro, tetto
  let dented = 0, held = false; // held: riferimento in più al vincolo del veicolo (vedi active)
  // Boost alla Burnout: si carica derapando (scivolata laterale > 4 m/s sopra 36 km/h), si usa tenendo premuto:
  // spinta di 10 m/s² in avanti fino al 118% della velocità massima, consuma 30 punti al secondo.
  let boost = 0, boosting = false, full = false, jolt = 0, lastDmg = 0; // jolt: salto di velocità dell'ultimo passo (m/s) // contatore: cambia quando le ammaccature cambiano (la grafica rideforma solo allora)
  const safe: { x: number; z: number; yaw: number }[] = [];
  const bi = world.bodyInterface, id = car.bodyId, sv = new Jolt.Vec3(0, 0, 0);
  let driftSpeed = 0; // velocità da mantenere durante la derapata (0 = non in derapata)
  let smoothSteer = 0, driftMix = 0; // filtri deterministici nel passo fisso (60 Hz) per sterzata e derapata morbide

  function assist(steerVal: number, handbrake: boolean, h: number) {
    const a = ASSIST, v = car.fwdSpeed as number;
    if (Math.abs(v) < 1 || car.airborne) return;
    const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
    const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1; // muso sul piano

    // Transizione morbida in ingresso/uscita derapata (elimina lo strappo quando si rilascia il freno a mano).
    const dmRate = handbrake ? a.driftIn : a.driftOut;
    driftMix += ((handbrake ? 1 : 0) - driftMix) * Math.min(1, dmRate * h);

    // Sterzata: curva progressiva verso la velocità angolare "da binario" (v·tan δ / L), con tetto di aderenza laterale.
    const k = Math.min(1, Math.abs(v) / TUNE.topSpeed);
    const delta = steerVal * (a.steerLow + (a.steerHigh - a.steerLow) * Math.pow(k, 0.85));
    const boost = 1 + (a.drift - 1) * driftMix, cap = (a.aMax * boost) / Math.abs(v);
    const w = Math.max(-cap, Math.min(cap, (boost * v * Math.tan(delta)) / a.L));
    const av = bi.GetAngularVelocity(id), wy = av.GetY();
    const yawResp = a.yaw * (1 - k * 0.22); // più vellutata ad alta velocità
    sv.Set(av.GetX(), wy + (-w - wy) * yawResp, av.GetZ()); // destra = rotazione oraria vista dall'alto = -Y
    bi.SetAngularVelocity(id, sv);

    // Aderenza: ruota la velocità verso il muso conservandone il modulo; in derapata scivola con rientro graduale.
    const grip = a.grip + (a.driftGrip - a.grip) * driftMix;
    const lv = bi.GetLinearVelocity(id), vx = lv.GetX(), vz = lv.GetZ();
    const nx = fx / fl, nz = fz / fl, sp = Math.hypot(vx, vz), dir = Math.sign(vx * nx + vz * nz) || 1;
    const tx = vx + (dir * nx * sp - vx) * grip, tz = vz + (dir * nz * sp - vz) * grip, tl = Math.hypot(tx, tz) || 1;
    // ticket 38: piano il freno a mano non tiene più su la velocità ma frena fino a fermare l'auto
    const stop = a.hbStop * Math.max(0, 1 - sp / a.hbStopV);
    driftSpeed = handbrake ? Math.max(0, Math.max(sp, (driftSpeed || sp) - a.driftDecel * h) - stop * h) : 0;
    const out = handbrake ? driftSpeed : sp;
    sv.Set((tx / tl) * out, lv.GetY(), (tz / tl) * out);
    bi.SetLinearVelocity(id, sv);
  }

  // Aspetto: contenitori stabili per scocca, luci e 4 ruote sterzanti (di serie Fuat, sostituibili dal menu con setModel).
  const mesh = new THREE.Group(), bodySlot = new THREE.Group();
  const wheels = [0, 1, 2, 3].map(() => new THREE.Group());
  // Luci posteriori (stop in frenata + posizione di sera) e coni fari anteriori sfumati (TSL, zero bordi netti).
  const tailAlpha = uniform(0), headAlpha = uniform(0), beamAlpha = uniform(0);
  const softGlow = clamp(float(1).sub(length(uv().sub(0.5).mul(2))), 0, 1).pow(1.4);
  const tailMat = new THREE.MeshBasicNodeMaterial({ color: '#ff2818', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  tailMat.opacityNode = softGlow.mul(tailAlpha);
  const tailGeo = new THREE.PlaneGeometry(0.46, 0.22);
  const tailL = new THREE.Mesh(tailGeo, tailMat), tailR = new THREE.Mesh(tailGeo, tailMat);
  tailL.position.set(-0.66, -0.04, -2.23); tailR.position.set(0.66, -0.04, -2.23);
  tailL.rotation.y = tailR.rotation.y = Math.PI;
  const beamMat = new THREE.MeshBasicNodeMaterial({ color: '#ffefc8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
  const bd = float(1).sub(uv().y), bx = uv().x.sub(0.5).mul(2);
  const cx = float(0.15).add(bd.mul(0.24)), bw = float(0.10).add(bd.mul(0.44));
  const coneL = exp(bx.add(cx).div(bw).pow(2).negate()), coneR = exp(bx.sub(cx).div(bw).pow(2).negate());
  beamMat.opacityNode = clamp(coneL.add(coneR), 0, 1.15).mul(smoothstep(0.0, 0.14, bd)).mul(float(1).sub(bd).pow(1.55)).mul(smoothstep(1.0, 0.72, abs(bx))).mul(beamAlpha);
  const beamGeo = new THREE.PlaneGeometry(8.0, 24).rotateX(-Math.PI / 2).translate(0, -0.50, 14.3);
  const headBeam = new THREE.Mesh(beamGeo, beamMat);
  const headMat = new THREE.MeshBasicNodeMaterial({ color: '#fff7e0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  headMat.opacityNode = softGlow.mul(headAlpha);
  const headGeo = new THREE.PlaneGeometry(0.48, 0.48);
  const headL = new THREE.Mesh(headGeo, headMat), headR = new THREE.Mesh(headGeo, headMat);
  headL.position.set(-0.62, -0.02, 2.24); headR.position.set(0.62, -0.02, 2.24);
  const lights = new THREE.Group();
  lights.add(tailL, tailR, headBeam, headL, headR);
  lights.traverse((o) => (o.userData.noDent = true));
  let modelId: CarId = 'fuat';
  let glass: CarGlass = buildFuatGlass();
  const glassSlot = new THREE.Group();
  glassSlot.userData.noDent = true;
  // Scala del modello (ticket 42): scocca, vetri e luci in `look`, rimpiccioliti attorno al suolo; anche la scatola di
  // collisione segue (massa e inerzia invariate: guida identica). Ruote fisiche invariate, quelle visive spostate in sync.
  const GROUND = -0.64; // suolo nel riferimento della scocca, auto ferma (misurato)
  const look = new THREE.Group(), wp = new THREE.Vector3();
  look.add(bodySlot, glassSlot, lights);
  mesh.add(look);
  let scale = 1, kx = 1; // kx: carreggiata visiva / fisica, già in scala
  const fit = (s: number, wheelX = TUNE.halfTrack) => {
    scale = s; kx = (s * wheelX) / TUNE.halfTrack; look.scale.setScalar(s); look.position.y = GROUND * (1 - s);
    const [hx, , hz] = TUNE.halfExtents;
    car.fitChassisBox(hx * s, -hz * s, hz * s);
  };

  const applyModel = (model: { body: THREE.Group; wheel: (right: boolean) => THREE.Group; glass?: CarGlass }, id: CarId = 'fuat') => {
    modelId = id;
    const spec = CARS.find((c) => c.id === id);
    fit(spec?.scale ?? 1, spec?.wheelX);
    bodySlot.clear();
    bodySlot.add(model.body);
    glassSlot.clear();
    glass = model.glass ?? buildFuatGlass();
    glassSlot.add(glass.group);
    wheels.forEach((w, i) => { w.clear(); const m = model.wheel(i % 2 === 0); m.scale.setScalar(scale); w.add(m); });
    [bodySlot, ...wheels].forEach((o) => o.traverse((c) => (c.castShadow = true)));
    if (zones.some((z) => z > 0)) { dentCar(bodySlot, zones, modelId); glass.update(zones, wreck > 0); }
  };
  applyModel({ body: buildCarMesh('#7cc8a8'), wheel: buildFuatWheel, glass }, 'fuat');
  mesh.name = 'auto'; wheels.forEach((w) => (w.name = 'auto-ruota'));
  scene.add(mesh, ...wheels);

  const api = {
    mesh,
    speed: () => car.fwdSpeed as number,
    /** Un passo di fisica (dentro world.step). */
    step(input: Input, h: number) {
      if (placeAt) { // dal menu: auto nuova, ferma, alla partenza scelta (nel passo fisso: deterministico)
        car.reset({ x: placeAt.x, z: placeAt.z }, placeAt.yaw);
        wet = 0; driftSpeed = 0; smoothSteer = 0; driftMix = 0; safe.length = 0; env.waterLevelAt = undefined; env.heightAt = heightAt;
        wreck = 0; health = 100; zones.fill(0); dented++;
        lvx = Math.sin(placeAt.yaw) * placeAt.v; lvz = Math.cos(placeAt.yaw) * placeAt.v; // partenza lanciata (rivali)
        if (placeAt.v) { sv.Set(lvx, 0, lvz); bi.SetLinearVelocity(id, sv); }
        placeAt = null;
        return;
      }
      if (input.reset) { car.flip(); lvx = lvz = 0; } // raddrizzare non è un urto
      const p = car.body.GetPosition(), y = p.GetY();
      if (y < 0) wet ||= 1; // il centro dell'auto sotto il suolo: in acqua, e ci resta fino alla ripartenza
      env.waterLevelAt = wet ? sea : undefined;
      env.heightAt = wet ? () => -50 : heightAt; // niente rete del kit che la rimetterebbe sul pelo dell'acqua
      if ((wet && ++wet > SPLASH) || (wreck && ++wreck > WRECK)) {
        const s = safe[0] ?? { x: p.GetX(), z: p.GetZ(), yaw: 0 };
        car.reset({ x: s.x, z: s.z }, s.yaw);
        wet = 0; driftSpeed = 0; smoothSteer = 0; driftMix = 0; safe.length = 0; env.waterLevelAt = undefined; env.heightAt = heightAt;
        wreck = 0; health = 100; zones.fill(0); dented++; lvx = lvz = 0; // auto nuova
        return;
      }
      // Urto: salto di velocità dall'ultimo passo (dopo gli aiuti) a ora.
      const v = car.body.GetLinearVelocity(), vx = v.GetX(), vz = v.GetZ(), dvx = vx - lvx, dvz = vz - lvz, dv = Math.hypot(dvx, dvz);
      jolt = wet ? 0 : dv;
      if (accelK !== 1) { // ticket 41: guadagno di velocità in avanti dell'ultimo passo di Jolt (motore + gomme)
        const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
        const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1;
        gain = lastGas > 0 ? (dvx * fx + dvz * fz) / fl : 0;
      }
      if (dv > HIT && !wet) {
        const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
        const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1;
        const lz = (dvx * fx + dvz * fz) / fl, lx = (dvx * fz - dvz * fx) / fl; // nel riferimento dell'auto
        const zone = Math.abs(lz) >= Math.abs(lx) ? (lz < 0 ? 0 : 1) : lx < 0 ? 2 : 3;
        const dent = (dv - HIT) * PER_MS; // ammaccatura: si vede anche quando la salute scende poco
        const cp = car.body.GetPosition(); // riletta: i valori di ritorno di Jolt si sovrascrivono a vicenda
        const near = nearCar(cp.GetX(), cp.GetZ()); // 0 niente, 1 traffico, 2 rivale
        if (near === 2) rivalT = 0;
        const takenDown = (near === 2 && zone !== 0 && dv > TAKEN) || (!near && rivalT < PUSH_WINDOW && dv > PUSHED);
        // Q7: chi è colpito di lato/dietro perde di più di chi colpisce col muso; auto pesante (Masuki) perde meno.
        const sideK = zone === 0 ? 1 : 1.3;
        const dmg = takenDown ? health : K * Math.max(0, dv - FREE) * (near && zone === 0 ? 1.5 : sideK) * armor;
        zones[zone] = Math.min(1, zones[zone] + dent / 60);
        if (dv > 14) zones[4] = Math.min(1, zones[4] + (dv - 14) / 35); // urto violento schiaccia anche il tetto
        dented++;
        if (!wreck) {
          lastDmg = Math.min(health, dmg);
          health = Math.max(0, health - dmg);
          if (health === 0) {
            wreck = 1;
            // Q6: salute zero = ammaccature al massimo sulla zona colpita e danno pesante diffuso.
            zones[zone] = 1;
            for (let k = 0; k < 5; k++) zones[k] = Math.max(zones[k], k === zone ? 1 : 0.48);
          }
        }
      }
      rivalT++;
      if (wreck) input = { ...input, gas: 0, brake: 0.15, steer: 0, handbrake: false }; // distrutta: scivola e si ferma
      if (++tick % 60 === 0 && !wet && !wreck && !car.airborne) { // un punto sicuro al secondo, gli ultimi due
        // posizione riletta: dopo un urto nearCar legge le auto del traffico e GetPosition() riusa lo stesso buffer di `p`
        const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW(), sp = car.body.GetPosition();
        safe.push({ x: sp.GetX(), z: sp.GetZ(), yaw: Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy)) });
        if (safe.length > 2) safe.shift();
      }
      // Sterzata smooth speed-sensitive nel passo fisso (deterministica su touch, tastiera e gamepad):
      // attacco morbido e progressivo, ritorno al centro pulito, controsterzo reattivo e curva dolce vicino allo zero.
      const vk = Math.min(1, Math.abs(car.fwdSpeed as number) / TUNE.topSpeed);
      const targetSteer = input.steer;
      const counter = targetSteer * smoothSteer < -0.01;
      const returning = Math.abs(targetSteer) < Math.abs(smoothSteer);
      const steerRate = counter ? ASSIST.steerCounter : returning ? ASSIST.steerOut : ASSIST.steerIn - vk * ASSIST.steerInFall;
      const maxDelta = steerRate * h;
      const diff = targetSteer - smoothSteer;
      smoothSteer += Math.abs(diff) <= maxDelta ? diff : Math.sign(diff) * maxDelta;
      const curvedSteer = Math.sign(smoothSteer) * ((1 - ASSIST.steerCurve) * Math.abs(smoothSteer) + ASSIST.steerCurve * smoothSteer * smoothSteer);
      const hbGas = input.handbrake ? Math.min(1, Math.abs(car.fwdSpeed as number) / ASSIST.hbStopV) : 1; // ticket 38: piano il freno a mano blocca
      car.update(h, { throttle: input.gas * hbGas, brake: input.brake, steer: curvedSteer, handbrake: input.handbrake }, env);
      assist(curvedSteer, input.handbrake, h);
      const fv = car.fwdSpeed as number;
      if (!wreck && !wet && Math.abs(fv) > 10 && api.slip() > 4) boost = Math.min(100, boost + 25 * h);
      const was = boosting;
      boosting = !!input.boost && boost > 0 && !wreck && !wet && !car.airborne && fv > -1;
      // Carica piena: il boost partito da 100 spinge più forte e più in alto, finché non si lascia o si svuota.
      full = boosting && (full || (!was && boost >= 100));
      if (boosting) {
        boost = Math.max(0, boost - 30 * h);
        if (fv < top * (full ? 1.3 : 1.18)) {
          const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW(), lv = bi.GetLinearVelocity(id);
          const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1;
          const a = full ? 16 : 10; // m/s²
          sv.Set(lv.GetX() + (fx / fl) * a * h, lv.GetY(), lv.GetZ() + (fz / fl) * a * h);
          bi.SetLinearVelocity(id, sv);
        }
      }
      // Frenata arcade: le gomme del kit tengono ~9 m/s², il freno aggiunge ASSIST.brake (solo in avanti: da fermo è retro).
      if (input.brake > 0 && fv > 2 && !car.airborne && !wreck && !wet) {
        const lv = bi.GetLinearVelocity(id), sp = Math.hypot(lv.GetX(), lv.GetZ()), k = Math.max(0, 1 - (ASSIST.brake * input.brake * h) / sp);
        sv.Set(lv.GetX() * k, lv.GetY(), lv.GetZ() * k);
        bi.SetLinearVelocity(id, sv);
      }
      if (car.airborne && !wreck && !wet) {
        const av = bi.GetAngularVelocity(id), k = Math.max(0, 1 - ASSIST.airLevel * h);
        sv.Set(av.GetX() * k, av.GetY(), av.GetZ() * k); bi.SetAngularVelocity(id, sv);
      }
      // Anti-ribaltamento (ticket 33): il kit ferma il rollio a 60° e l'auto restava su due ruote in curva a 1,4 g.
      if (!car.airborne && !wreck && !wet) {
        const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
        const ry = 2 * (qx * qy + qw * qz); // quota del fianco destro: seno del rollio
        if (Math.abs(ry) > Math.sin(ASSIST.rollMax)) {
          const fx = 2 * (qx * qz + qw * qy), fy = 2 * (qy * qz - qw * qx), fz = 1 - 2 * (qx * qx + qy * qy); // muso
          const av = bi.GetAngularVelocity(id), wf = av.GetX() * fx + av.GetY() * fy + av.GetZ() * fz, target = -Math.sign(ry) * ASSIST.rollBack;
          if ((wf - target) * Math.sign(ry) > 0) { const d = (target - wf) * Math.min(1, 10 * h); sv.Set(av.GetX() + fx * d, av.GetY() + fy * d, av.GetZ() + fz * d); bi.SetAngularVelocity(id, sv); }
        }
      }
      // Spinta per auto (ticket 41): 0-100 è limitato dalle gomme, non dalla coppia; si scala il guadagno di velocità del
      // passo precedente lungo il muso (solo col gas, a terra, senza boost, sotto la punta; urti e spinte esclusi).
      if (accelK !== 1 && gain > 0 && gain < 0.5 && !boosting && !car.airborne && !wreck && !wet && fv > 0 && fv < top) {
        const q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW(), lv = bi.GetLinearVelocity(id);
        const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1, d = (accelK - 1) * gain;
        sv.Set(lv.GetX() + (fx / fl) * d, lv.GetY(), lv.GetZ() + (fz / fl) * d); bi.SetLinearVelocity(id, sv);
      }
      lastGas = input.gas;
      const after = car.body.GetLinearVelocity(); lvx = after.GetX(); lvz = after.GetZ();
    },
    /** Velocità orizzontale (m/s) nel passo fisso, per urti leggeri come i pali (ticket 26). */
    vel: (): [number, number] => [lvx, lvz],
    /** Urto leggero (lampione): frena un po' l'auto senza far scendere la salute né ammaccare. */
    knock(factor: number) {
      const lv = bi.GetLinearVelocity(id), nx = lv.GetX() * factor, nz = lv.GetZ() * factor;
      sv.Set(nx, lv.GetY(), nz); bi.SetLinearVelocity(id, sv);
      lvx = nx; lvz = nz;
    },
    /** Posa fisica (non interpolata), da leggere dentro il passo fisso. */
    pose() {
      const p = car.body.GetPosition(), q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
      return { x: p.GetX(), y: p.GetY(), z: p.GetZ(), yaw: Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy)) };
    },
    /** Velocità laterale (m/s): quanto l'auto scivola di fianco (per lo stridio delle gomme). */
    slip() {
      const v = car.body.GetLinearVelocity(), q = car.body.GetRotation(), qx = q.GetX(), qy = q.GetY(), qz = q.GetZ(), qw = q.GetW();
      const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy), fl = Math.hypot(fx, fz) || 1;
      return Math.abs((v.GetX() * fz - v.GetZ() * fx) / fl);
    },
    health: () => health,
    boost: () => boost,
    /** Salto di velocità dell'ultimo passo (m/s): c'è stato un urto. */
    impact: () => jolt,
    /** Takedown: chi sperona paga poco, restituisce la parte `f` del danno dell'ultimo urto (se non l'ha distrutta). */
    /** Sposta l'auto (nuova, ferma o lanciata a v m/s) al prossimo passo fisso. `yaw` = atan2(dir x, dir z). */
    place(x: number, z: number, yaw: number, v = 0) { placeAt = { x, z, yaw, v }; },
    /** Dentro o fuori dalla fisica (rivali fuori gara: niente ostacoli invisibili, niente costo). */
    active(on: boolean) {
      const ps = world.physicsSystem;
      if (on === bi.IsAdded(id)) return;
      if (on) { bi.AddBody(id, Jolt.EActivation_Activate); ps.AddConstraint(car.constraint); ps.AddStepListener(car.stepListener); }
      else {
        if (!held) { car.constraint.AddRef(); held = true; } // tolto dal sistema, Jolt libererebbe il vincolo: lo teniamo noi
        ps.RemoveStepListener(car.stepListener); ps.RemoveConstraint(car.constraint); bi.RemoveBody(id);
      }
    },
    /** Chi dice se l'urto è con un'altra auto: cambia il danno (vedi WALL). */
    setNearCar(f: (x: number, z: number) => number) { nearCar = f; },
    forgive(f: number) { if (!wreck) { health = Math.min(100, health + lastDmg * f); lastDmg = 0; } },
    /** Boost guadagnato (quasi-incidenti, e poi takedown e contromano). */
    addBoost(n: number) { boost = Math.min(100, boost + n); },
    boosting: () => boosting,
    /** Boost a carica piena in corso (spinta più forte). */
    fullBoost: () => full,
    wrecked: () => wreck > 0,
    grounded: () => !car.airborne && !wet,
    /** Aggiorna intensità stop e fari anteriori (frenata, atmosfera serale). */
    updateLights(brake: number, night: number) {
      const stopOn = brake > 0.1 || car.fwdSpeed < -0.5;
      tailAlpha.value = stopOn ? 0.95 : night * 0.5;
      tailL.visible = tailR.visible = tailAlpha.value > 0.02;
      headAlpha.value = night * 0.88;
      beamAlpha.value = Math.max(0, (night - 0.3) / 0.7) * 0.44;
      headL.visible = headR.visible = night > 0.05;
      headBeam.visible = beamAlpha.value > 0.01;
    },
    /** Ammaccature per zona (muso, coda, destra, sinistra, tetto) e contatore versione. */
    damage: () => ({ zones, version: dented }),
    /** Aggiorna parabrezza, lunotto e finestrini dx/sx e ritorna i vetri appena incrinati/sfondati. */
    updateGlass: () => glass.update(zones, wreck > 0),
    /** Ripristina tutti i vetri integri (cambio auto/ripartenza). */
    resetGlass: () => glass.reset(),
    /** ID del modello auto corrente (per proteggere la fascia vetri in dentCar). */
    modelId: () => modelId,
    /** Caratteristiche dell'auto scelta (ticket 41): fattore danno e moltiplicatori di velocità massima e spinta sulla
     *  base TUNE (Fuat = 1, 1, 1: guida tarata invariata). Sterzo, freni, aiuti e massa restano uguali per tutte. */
    setSpec(s: { armor: number; speed: number; accel: number }) {
      armor = s.armor; top = TUNE.topSpeed * s.speed; car.o.topSpeed = top;
      const e = car.controller.GetEngine();
      e.mMaxRPM = TUNE.maxRPM * s.speed; // una marcia sola: la punta scala con i giri massimi
      accelK = s.accel;
    },
    /** Ruote visive (per il replay rallentatore dello schianto, ticket 05). */
    wheels,
    /** Sostituisce il modello visivo di scocca e 4 ruote (selettore auto nel menu) e adatta la scatola di collisione. */
    setModel: applyModel,
    /** Scala della scatola di collisione e della grafica (i rivali, disegnati come berlinette, restano a 1). */
    fit,
    /** Ogni frame: posa interpolata tra gli ultimi due passi (alpha da world.step). */
    sync(alpha: number) {
      car.applyPoseTo(mesh, wheels, alpha);
      if (scale === 1 && kx === 1) return;
      // ruote visive nel modello in scala (stessa trasformazione della scocca, attorno al suolo) e dentro i parafanghi
      // ponytail: girano alla velocità delle ruote fisiche (r 0,36), il 23% più lente del dovuto; poco visibile in corsa
      mesh.updateMatrixWorld();
      for (const w of wheels) {
        mesh.worldToLocal(wp.copy(w.position));
        wp.set(wp.x * kx, (wp.y - GROUND) * scale + GROUND, wp.z * scale);
        w.position.copy(mesh.localToWorld(wp));
      }
    },
  };
  return api;
}
