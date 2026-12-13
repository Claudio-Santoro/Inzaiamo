import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from './physics/jolt-world.js';
import { buildCity, cullCity, type CityData } from './city';
import { createCar } from './car';
import { setFleetLights } from './fleet';
import { ACTIONS, clearTouch, isKey, keyLabel, keysOf, readInput, resetKeys, setGyro, setKey, type Action } from './input';
import { LANG_KEY, otherLang, t, num } from './i18n';
import { createMinimap } from './minimap';
import { createBackdrop } from './backdrop';
import { loadTerrain } from './terrain';
import { dentCar, CARS, PAINT_HEX, loadCarModel, paintCar, type CarId, type PaintId } from './carModel';
import { buildRoute, ANELLO_FARDELLA, ANELLO_LUNGOMARE, ANELLO_CENTRO, SALITA_ERICE, pointAt } from './route';
import { createTimeTrial } from './timetrial';
import { createAudio, type Bus, type RivalSound } from './audio';
import { createTraffic, TRAFFIC_COUNT } from './traffic';
import { createCrashFx, instancedTrack } from './crashfx';
import { createRace } from './race';
import { createHeli } from './heli';
import { CASERMA_VARCO } from './landmarks';
import { setupSky, reflectSky, MOODS, type MoodId } from './sky';
import { ASSET_TIER, haptic, isNative, onAppPause, registerServiceWorker, storage } from './platform';
import { applyQuality, createDynamicResolution, isWebGPU, loadQualityChoice, nextQualityChoice, resolveQuality, saveQualityChoice, type QualityChoice, type QualityLevel } from './graphics';

// WebGPU dove c'è, altrimenti three passa da solo a WebGL2.
const renderer = new THREE.WebGPURenderer({ antialias: true });
// Avvio in parallelo (ticket 09): fisica, GPU e dati della città non dipendono l'uno dall'altro.
// Fisica a passo fisso 60 Hz (dentro world.step): stessa simulazione su ogni dispositivo, base per il multiplayer.
const [Jolt, data, , terrain, salita] = await Promise.all([
  initJolt(),
  fetch('/data/fardella.json').then((r) => r.json() as Promise<CityData>),
  renderer.init(),
  loadTerrain(), // rilievo di Erice (TINITALY)
  fetch('/data/salita.bin').then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : undefined)), // precalcolo (salita.ts)
]);
// Misura della GPU sul telefono (ticket 31): ?spegni=ombre,edifici,... toglie una parte alla volta, ?semplice=edifici,...
// le dà un materiale piatto (costo dello shader). Nomi: prefissi dei nomi degli oggetti (edifici, terreno, veg, arredo,
// strade, asfalto, mare, lontano, monumenti, traffico, ...). Solo per misurare: nel gioco normale non fa nulla.
const qs = new URLSearchParams(location.search), MISURA = qs.has('misura');
let OFF = qs.get('spegni')?.split(',') ?? [], PLAIN = qs.get('semplice')?.split(',') ?? [];
renderer.shadowMap.enabled = !OFF.includes('ombre');
document.getElementById('game')!.append(renderer.domElement);

const scene = new THREE.Scene();
const sky = setupSky(renderer, scene);
const backdrop = createBackdrop(scene, terrain.backdrop(), data);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 2500);
let qualityChoice: QualityChoice = loadQualityChoice();
let quality = applyQuality(resolveQuality(qualityChoice, renderer), { renderer, sky, scene, camera });
const dynRes = createDynamicResolution(renderer, () => quality.maxPixelRatio);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  dynRes.reset();
});

const world: any = createJoltWorld(Jolt); // kit JS senza tipi (src/physics/)
const city = buildCity(data, scene, world, terrain, salita), level = city.level;
const car = createCar(Jolt, world, scene, city);
const minimap = createMinimap(data, document.getElementById('minimap') as HTMLCanvasElement);
const traffic = createTraffic(Jolt, world, scene, data, level);
traffic.setCount(TRAFFIC_COUNT[quality.level]); // quante auto: secondo il preset (ticket 34)
// Elicottero della caserma (ticket 48): piazzola nel prato della Caserma Giannettino, muso verso Corso Mattarella;
// confini del volo = la città con 400 m di margine.
const HELI_PAD = { x: 1528, z: -500, yaw: Math.PI }, BASE = { x: 1528, z: -484, yaw: Math.PI }; // BASE: auto 16 m più in là
const allPts = data.roads.flatMap((r) => r.pts), xs = allPts.map((q) => q[0]), zs = allPts.map((q) => q[1]);
const heli = createHeli(scene, world, level, HELI_PAD, { x0: Math.min(...xs) - 400, x1: Math.max(...xs) + 400, z0: Math.min(...zs) - 400, z1: Math.max(...zs) + 400 });
/** Punto della strada più vicina, con la direzione della strada (rinascita dopo il volo). */
function nearestRoad(x: number, z: number) {
  let best = { x, z, yaw: 0 }, bd = Infinity;
  for (const r of data.roads) if (!r.alley && r.w >= 5) for (let i = 1; i < r.pts.length; i++) {
    const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const d = (ax + dx * k - x) ** 2 + (az + dz * k - z) ** 2;
    if (d < bd) { bd = d; best = { x: ax + dx * k, z: az + dz * k, yaw: Math.atan2(dx, dz) }; }
  }
  return best;
}
function land(at: { x: number; z: number; yaw: number }) { car.place(at.x, at.z, at.yaw); heli.leave(); }
const anello = buildRoute(data, ANELLO_FARDELLA);
const trial = createTimeTrial(anello, 'anello-fardella', scene, level);
const salitaRoute = buildRoute(data, SALITA_ERICE, 200, false, 60);
const climb = createTimeTrial(salitaRoute, 'salita-erice', scene, level, { title: t.hillclimb, hint: t.climbHint, medalSpeeds: [23.9, 20.6, 17.2] });
const lungomare = buildRoute(data, ANELLO_LUNGOMARE);
const race = createRace(Jolt, world, scene, lungomare, level, t.raceHint, 'lungomare');
const centro = buildRoute(data, ANELLO_CENTRO);
const race2 = createRace(Jolt, world, scene, centro, level, t.raceHintCentro, 'centro');
// Eventi nell'ordine del menu; ognuno parte dal suo portale a scacchi (anche guidandoci dentro in guida libera).
type Ev = typeof trial | typeof race;
const EVENTS: { ev: Ev; route: typeof anello; title: string; where: string; info: string }[] = [
  { ev: race, route: lungomare, title: t.race, where: t.lungomare, info: t.rivalsLaps },
  { ev: race2, route: centro, title: t.race, where: t.centro, info: t.rivalsLaps },
  { ev: trial, route: anello, title: t.timeTrial, where: t.fardella, info: t.ghostLaps },
  { ev: climb, route: salitaRoute, title: t.hillclimb, where: t.ericeClimb, info: t.climbInfo },
];
// Chi c'è addosso nell'urto (entro 6 m): 2 un rivale (takedown subìti), 1 il traffico, 0 niente (muro, palo).
const within = (x: number, z: number) => ([a, b]: [number, number]) => (a - x) ** 2 + (b - z) ** 2 < 36;
car.setNearCar((x, z) => EVENTS.some((e) => 'rivals' in e.ev && e.ev.rivals().some(within(x, z))) ? 2 : traffic.positions().some(within(x, z)) ? 1 : 0);
const ttHud = { tt: document.getElementById('tt')!, banner: document.getElementById('result')! };
const noHud = { tt: document.createElement('div'), banner: document.createElement('div') };
// Evento mostrato in HUD e minimappa: quello in corso, altrimenti quello col portale di partenza più vicino.
let shown: Ev = trial;
const pickEvent = (): Ev => {
  const on = EVENTS.find((e) => e.ev.running()) ?? EVENTS.find((e) => 'busy' in e.ev && e.ev.busy());
  if (on) return on.ev;
  const p = car.mesh.position, d = (e: Ev) => Math.hypot(e.target()[0] - p.x, e.target()[1] - p.z);
  return EVENTS.reduce((a, b) => (d(b.ev) < d(a.ev) ? b : a)).ev;
};
minimap.setRoute(anello.pts, anello.loop);

// Camera d'inseguimento: segue solo l'imbardata con smorzamento morbido di posizione e punto guardato, FOV dinamico.
const back = new THREE.Vector3(), look = new THREE.Vector3(), smoothLook = new THREE.Vector3(), fwd = new THREE.Vector3();
let lookInit = false;
// Sul telefono lo schermo è piccolo: camera più vicina e più bassa, l'auto si legge meglio.
// ly: altezza del punto guardato; più bassa = l'auto sale nell'inquadratura e lascia libero il tachimetro.
// pull: quanto si allontana alla velocità massima (senso di velocità, insieme al FOV).
const CAM = matchMedia('(pointer: coarse)').matches ? { d: 5.0, h: 2.05, ly: 0.1, pull: 0.9 } : { d: 5.6, h: 2.15, ly: 0.8, pull: 1.1 };
let camYaw = 0, camY = 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let garageOn = false, orbit = 0, dragX: number | null = null; // garage (vedi sotto): stato letto anche dalla camera
// Soggetto della camera: l'auto, o l'elicottero in volo (più lontano e più alto).
let subj: THREE.Object3D = car.mesh;
const HELI_CAM = { d: 13, h: 4.5, ly: 1.5, pull: 3 };
function chase(dt: number) {
  subj = heli.on() ? heli.mesh : car.mesh;
  fwd.set(0, 0, 1).applyQuaternion(subj.quaternion).setY(0).normalize();
  if (garageOn) garageCam(dt);
  else if (paused && !MISURA && !heli.on()) menuCam(dt);
  else followCam(dt);
  sky.follow(camera.position);
  terrain.update(camera.position);
  backdrop.update(camera.position);
  minimap.update(subj.position, fwd, car.speed(), shown.target(), 'rivals' in shown ? shown.rivals() : []);
}
// Rivali udibili (ticket 29): i più vicini alla camera, con distanza e lato rispetto a dove guarda.
const camDir = new THREE.Vector3();
function rivalSounds(): RivalSound[] {
  camera.getWorldDirection(camDir);
  const rx = -camDir.z, rz = camDir.x, rl = Math.hypot(rx, rz) || 1;
  return EVENTS.flatMap(({ ev }) => ('rivalCars' in ev ? ev.rivalCars() : []))
    .map((r) => { const dx = r.x - camera.position.x, dz = r.z - camera.position.z, d = Math.hypot(dx, dz) || 1; return { d, pan: (dx * rx + dz * rz) / (d * rl), v: r.v }; })
    .sort((a, b) => a.d - b.d);
}
// Menu (ticket 54): orbita lenta attorno all'auto nello spazio centro-destro libero del Pit Wall; ferma con riduzione movimento.
function menuCam(dt: number) {
  const still = reduceMotion.matches;
  if (!still) orbit += dt * 0.14;
  const p = car.mesh.position, a = Math.atan2(fwd.x, fwd.z) + 0.65 + orbit;
  back.set(p.x + Math.sin(a) * 5.8, p.y + 1.55, p.z + Math.cos(a) * 5.8);
  camera.position.lerp(back, still || dt > 1 ? 1 : 1 - Math.exp(-dt * 4));
  camera.position.y = Math.max(camera.position.y, level(camera.position.x, camera.position.z) + 0.85);
  smoothLook.set(p.x, p.y + 0.35, p.z);
  camera.lookAt(smoothLook);
  camera.fov = 50;
  camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, innerHeight * 0.06, innerWidth, innerHeight);
}
// Garage: la camera gira lenta attorno all'auto ferma (tre quarti anteriore all'apertura), più bassa e con FOV stretto;
// l'inquadratura è spostata a destra (setViewOffset) per lasciare a sinistra il pannello.
// ponytail: nessun controllo contro i palazzi; il raggio di 5,4 m resta dentro la carreggiata quasi ovunque.
function garageCam(dt: number) {
  const still = reduceMotion.matches;
  if (!still && dragX === null) orbit += dt * 0.22;
  const p = car.mesh.position, a = Math.atan2(fwd.x, fwd.z) + 0.75 + orbit;
  back.set(p.x + Math.sin(a) * 5.4, p.y + 1.45, p.z + Math.cos(a) * 5.4);
  camera.position.lerp(back, still || dt > 1 ? 1 : 1 - Math.exp(-dt * 6));
  camera.position.y = Math.max(camera.position.y, level(camera.position.x, camera.position.z) + 0.8);
  smoothLook.set(p.x, p.y + 0.3, p.z);
  camera.lookAt(smoothLook);
  camera.fov = 48;
  camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.19, 0, innerWidth, innerHeight); // aggiorna anche la proiezione
}
function followCam(dt: number) {
  // Smorzate solo la direzione (in curva si vede il fianco) e la quota (dossi): la distanza resta CAM.d a ogni velocità.
  // Prima si smorzava la posizione nel mondo e la camera restava indietro di v/5,2 m (~8 m a 150 km/h).
  const p = subj.position, target = Math.atan2(fwd.x, fwd.z), cam = heli.on() ? HELI_CAM : CAM, v = heli.on() ? heli.speed() : car.speed();
  if (!lookInit || dt > 1) { camYaw = target; camY = p.y; }
  camYaw += Math.atan2(Math.sin(target - camYaw), Math.cos(target - camYaw)) * (1 - Math.exp(-dt * 7));
  camY += (p.y - camY) * (1 - Math.exp(-dt * 8));
  const dist = cam.d + (Math.min(Math.abs(v), 60) / 60) * cam.pull;
  camera.position.set(p.x - Math.sin(camYaw) * dist, camY + cam.h, p.z - Math.cos(camYaw) * dist);
  // Vibrazione da velocità: oltre ~120 km/h, pochi cm, più forte col boost; spenta con riduzione del movimento.
  const buzz = reduceMotion.matches ? 0 : Math.max(0, Math.abs(car.speed()) - 33) / 30 * (car.boosting() ? 0.05 : 0.022);
  if (buzz) { const t = performance.now() / 1000; camera.position.y += Math.sin(t * 61) * buzz; camera.position.x += Math.sin(t * 47 + 1.3) * buzz * 0.6; }
  // mai sotto il terreno: su un pendio che sale alle spalle la camera ci finiva dentro e sembrava di cadere sotto
  camera.position.y = Math.max(camera.position.y, level(camera.position.x, camera.position.z) + 1.2);
  look.copy(p).addScaledVector(fwd, 4.2).setY(p.y + cam.ly);
  if (!lookInit || dt > 1) { smoothLook.copy(look); lookInit = true; }
  else smoothLook.lerp(look, 1 - Math.exp(-dt * 10));
  camera.lookAt(smoothLook);
  const boostFov = car.boosting() ? (car.fullBoost() ? 10 : 6) : 0;
  camera.fov = THREE.MathUtils.lerp(camera.fov, 62 + Math.min(Math.abs(v), 60) * 0.35 + boostFov, 1 - Math.exp(-dt * 4));
  camera.updateProjectionMatrix();
}

const saluteEl = document.getElementById('salute')!, hpEl = document.getElementById('hp')!, segs = [...saluteEl.querySelectorAll('i')], crashEl = document.getElementById('crash')!;
const dmgEls = [0, 1, 2, 3].map((i) => document.getElementById(`dmg-${i}`)!);
let dentVersion = 0, shownSegs = -1, lastHealth = 100, wasWrecked = false, wasBoosting = false;
const lastZones = [0, 0, 0, 0, 0], fx = createCrashFx(scene);
// nel replay dello schianto si rivedono anche traffico, rivali e auto in sosta di quel momento (ticket 39)
for (const im of [traffic.mesh, race.mesh, race2.mesh]) fx.addTrack(instancedTrack(im));
if (city.replayTrack) fx.addTrack(city.replayTrack);
let carPaint = CARS[0].paint;
let poleHits = 0, wasRunning = false;
// Countdown della partenza (ticket 40): evento da armare al prossimo passo fisso, passi di gas tenuto durante il countdown
// (partenza perfetta se premuto solo nell'ultimo mezzo secondo), cifra mostrata (bip e vibrazione a ogni cambio).
let pendingArm = -1, gasHeld = 0, shownDigit = 0;
const PERFECT = 30, LAUNCH_BOOST = 30;
// Ticket 48, solo in guida libera: contro il varco del muro della caserma si passa dentro (l'auto ricompare vicino
// all'elicottero); fermandosi accanto all'elicottero si sale a bordo.
let heliTipUntil = 0;
function freeRoamSecrets(cp: { x: number; z: number }, vx: number, vz: number) {
  const dx = CASERMA_VARCO.x - cp.x, dz = CASERMA_VARCO.z - cp.z, d = Math.hypot(dx, dz);
  if (d < 4.2 && (vx * dx + vz * dz) / (d || 1) > 1) { car.place(BASE.x, BASE.z, BASE.yaw); return; }
  if (Math.hypot(HELI_PAD.x - cp.x, HELI_PAD.z - cp.z) < 7.5 && Math.abs(car.speed()) < 4) { heli.board(); heliTipUntil = simTime + 7; }
}
const audio = createAudio();
const linesEl = document.getElementById('speed-lines')!, boostEl = document.getElementById('boost-btn')!, bvEl = document.getElementById('bv')!, bring = document.getElementById('bring')!;
const speedEl = document.getElementById('speed')!, fpsEl = document.getElementById('fps')!, arcEl = document.getElementById('arc')!, tipEl = document.getElementById('tip')!;
const ARC_MAX = 240; // km/h a fondo scala (punta dell'auto ~223)
// HUD: si scrive nel DOM solo ciò che cambia. textContent e gli stili riscritti a ogni frame, anche uguali, facevano
// ridisegnare l'HUD 60 volte al secondo: sul telefono l'HUD costava 25 fps anche da fermi (misura del ticket 31).
const drawn = new Map<string, string>();
const put = (k: string, v: string, apply: (v: string) => void) => { if (drawn.get(k) !== v) { drawn.set(k, v); apply(v); } };
let last = performance.now(), cpuAvg = 0, fps = 60, simTime = 0, alpha = 1, paused = true, frames = 0, street = '';
const lastCarPos = new THREE.Vector3();
// Via in cui si trova l'auto (accanto agli fps): il segmento con nome più vicino entro 30 m, due volte al secondo.
// ponytail: scansione di tutti i segmenti (pochi millesimi di ms); una griglia se le città crescono.
const named = data.roads.filter((r) => r.name);
function streetAt(x: number, z: number) {
  let best = '', bd = 30 * 30;
  for (const r of named) for (let i = 1; i < r.pts.length; i++) {
    const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const d = (ax + dx * k - x) ** 2 + (az + dz * k - z) ** 2;
    if (d < bd) { bd = d; best = r.name; }
  }
  return best;
}
const plainMat = new THREE.MeshBasicMaterial({ color: '#9a9a9a' }), savedMat = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
const probe = () => scene.children.forEach((o) => {
  const off = OFF.includes('tutto') || OFF.some((n) => o.name.startsWith(n)), plain = PLAIN.some((n) => o.name.startsWith(n));
  o.traverse((c) => {
    c.layers.set(off ? 31 : 0); // 31: fuori dai layer della camera e delle ombre
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    if (plain && m.material !== plainMat) { savedMat.set(m, m.material); m.material = plainMat; }
    else if (!plain && savedMat.has(m)) { m.material = savedMat.get(m)!; savedMat.delete(m); }
  });
  if (MISURA) sky.sun.castShadow = !OFF.includes('ombre') && !OFF.includes('tutto');
  hudEl.style.visibility = OFF.includes('hud') ? 'hidden' : '';
  for (const sel of HUD_PARTS) for (const el of document.querySelectorAll<HTMLElement>(sel)) el.style.visibility = OFF.includes(sel) ? 'hidden' : '';
});
const hudEl = document.querySelector<HTMLElement>('.hud')!, HUD_PARTS = ['#minimap', '#speedo', '#pad-l', '#pad-r', '#boost-btn', '#meta', '#tt', '#osm', '#salute'];
const probing = MISURA || OFF.length + PLAIN.length > 0;
if (probing) probe();
// ?misura (ticket 32): il gioco porta da solo l'auto, ferma, nei punti più pesanti della città e prova i preset, senza
// limite di fps né risoluzione dinamica; 3 s per assestarsi (shader, terreno, celle), 6 s di misura, poi una tabella
// da fotografare con fps, frame peggiore, triangoli e draw call (budget dei preset nel ticket 32).
// [etichetta, x, z, direzione come in tmp-vista/citta-shot.mjs, cielo, preset]
const BENCH: [string, number, number, number, MoodId, QualityLevel][] = [
  ['Fardella · Medio', 7.5, -25.4, 0.14, 'day', 'medium'],
  ['Villa Margherita · Medio', -805, 84, -1.35, 'day', 'medium'],
  ['Erice borgo · Medio', 5185, -1903, 0.42, 'day', 'medium'],
  ['Balio di sera · Medio', 5720, -1830, 2.23, 'night', 'medium'],
  ['Villa Margherita · Basso', -805, 84, -1.35, 'day', 'low'],
  ['Villa Margherita · Alto', -805, 84, -1.35, 'day', 'high'],
  ['Villa Margherita · Ultra', -805, 84, -1.35, 'day', 'ultra'],
];
const bench = { step: -1, t: 0, frames: 0, worst: 0, tri: 0, calls: 0, rows: [] as string[] };
function benchSet(mood: MoodId, q: QualityLevel) {
  sky.setMood(mood); city.setLampGlow(sky.night()); setFleetLights(sky.night()); car.updateLights(0, sky.night());
  quality = applyQuality(resolveQuality(q, renderer), { renderer, sky, scene, camera });
  traffic.setCount(TRAFFIC_COUNT[quality.level]);
}
function benchGo() {
  const [, x, z, h, mood, q] = BENCH[bench.step];
  car.place(x, z, Math.atan2(Math.cos(h), -Math.sin(h))); // avanti (cos h, −sin h) come negli scatti
  benchSet(mood, q);
  bench.t = 0; bench.frames = 0; bench.worst = 0; bench.tri = 0; bench.calls = 0;
}
function benchFrame(dt: number) {
  if (bench.step < 0) { bench.step = 0; benchGo(); }
  if (bench.step >= BENCH.length) return;
  bench.t += dt;
  if (bench.t > 3) {
    bench.frames++; bench.worst = Math.max(bench.worst, dt);
    bench.tri = Math.max(bench.tri, renderer.info.render.triangles); bench.calls = Math.max(bench.calls, renderer.info.render.drawCalls);
  }
  if (bench.t < 9) return;
  const avg = bench.frames / (bench.t - 3);
  bench.rows.push(`${bench.step + 1}. ${BENCH[bench.step][0]}: <b>${Math.round(avg)} fps</b> (peggiore ${Math.round(bench.worst * 1000)} ms) · ${Math.round(bench.tri / 1000)}k tri · ${bench.calls} draw`);
  if (++bench.step < BENCH.length) benchGo();
  else benchSet(moodId, resolveQuality(qualityChoice, renderer).level); // fine: cielo e preset scelti nel menu
  benchEl.innerHTML = `<b>MISURA</b> · ${innerWidth}×${innerHeight} × ${renderer.getPixelRatio().toFixed(2)} · ${isWebGPU(renderer) ? 'WebGPU' : 'WebGL2'}<br>${bench.rows.join('<br>')}${bench.step < BENCH.length ? `<br>${bench.step + 1}/${BENCH.length}…` : '<br>FINITO: fai uno screenshot'}`;
}
const benchEl = Object.assign(document.createElement('div'), { id: 'bench' });
if (MISURA) {
  benchEl.style.cssText = 'position:fixed;left:50%;top:50%;translate:-50% -50%;z-index:9;background:rgb(0 0 0/.78);color:#fff;font:600 15px/1.5 sans-serif;padding:14px 18px;border-radius:10px;pointer-events:none;max-width:92vw';
  benchEl.textContent = 'MISURA…';
  document.body.append(benchEl);
}
// Prima del primo fotogramma: camera già dietro l'auto e programmi grafici compilati, così la città non compare a pezzi
// (il WebGL compila in parallelo e intanto salta gli oggetti non pronti).
car.sync(1);
camera.position.copy(car.mesh.position);
chase(10);
cullCity(camera.position, quality.cullScale, camera);
await renderer.compileAsync(scene, camera);
// Limite a 60 fps (predefinito): sugli schermi a 90-120 Hz il gioco saltava tra 50 e 90 fps (scatti, telefono caldo).
// Accumula il tempo e disegna quando è passato quasi un sessantesimo: a 120 Hz un frame su due, a 90 Hz due su tre.
const FPS_KEY = 'inzaiamo.fps';
let fpsMax = probing || storage.get(FPS_KEY) === 'max',  // in misura: niente limite né risoluzione dinamica
    frameBudget = 0, prevTick = performance.now();
renderer.setAnimationLoop((now) => {
  frameBudget = Math.min(frameBudget + now - prevTick, 50); prevTick = now;
  if (!fpsMax && frameBudget < 1000 / 60 - 2) return;
  frameBudget = Math.max(0, frameBudget - 1000 / 60);
  const cpu0 = performance.now();
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (!paused) alpha = world.step(dt * fx.timeScale(), (h: number) => {
    if (pendingArm >= 0) { EVENTS[pendingArm].ev.arm(); pendingArm = -1; }
    const input = readInput(), counting = EVENTS.some((e) => e.ev.counting() > 0), flying = heli.on();
    // in griglia (e in volo) l'auto resta frenata: il gas fa solo salire i giri (l'audio legge l'input vero)
    car.step(counting || flying ? { ...input, gas: 0, brake: 0, steer: 0, handbrake: true, boost: false, reset: false } : input, h); // il freno da fermo è la retromarcia
    heli.step(input, h);
    if (flying && input.reset) land(nearestRoad(heli.pose().x, heli.pose().z)); // R: atterra sulla strada più vicina
    gasHeld = counting && input.gas > 0.5 ? gasHeld + 1 : counting ? 0 : gasHeld;
    const cp = car.pose(), [cvx, cvz] = car.vel();
    const knocked = city.stepProps(h, cp.x, cp.y, cp.z, cp.yaw, cvx, cvz);
    if (knocked) { car.knock(0.92 ** knocked); poleHits += knocked; }
    const run = EVENTS.find((e) => e.ev.running() || e.ev.counting() > 0)?.ev; // un evento alla volta
    if (traffic.step(cp, car.speed(), !!run && !('rivals' in run), run && 'rivals' in run ? run.rivals() : [])) car.addBoost(15); // quasi-incidente; nelle prove a tempo niente traffico
    for (const { ev } of EVENTS) {
      if (run && ev !== run) continue;
      if ('rivals' in ev) { const b = ev.step(cp, car.speed(), car.boosting(), traffic.moving()); if (b) { car.addBoost(b); car.forgive(0.7); } } // takedown
      else ev.step(cp);
    }
    for (const { ev } of EVENTS) { const g = ev.grid(); if (g) car.place(g.x, g.z, g.yaw); } // in griglia, fermo
    if (counting && !EVENTS.some((e) => e.ev.counting() > 0)) { // VIA: gas premuto da meno di mezzo secondo = partenza perfetta
      if (gasHeld > 0 && gasHeld <= PERFECT) car.addBoost(LAUNCH_BOOST);
      gasHeld = 0;
    }
    const nowRunning = EVENTS.some((e) => e.ev.running());
    if (current === -1 && !flying && !run && !nowRunning) freeRoamSecrets(cp, cvx, cvz);
    if (wasRunning && !nowRunning) city.resetProps(); // a gara finita i pali tornano su (ticket 26)
    wasRunning = nowRunning;
    simTime += h;
  });
  car.sync(alpha);
  heli.sync(alpha, paused ? 0 : dt);
  traffic.sync(alpha);
  cycleSky();
  heliTip.classList.toggle('on', heli.on() && simTime < heliTipUntil);
  menu.classList.toggle('flying', heli.on());
  if (!paused && !car.wrecked()) fx.recordPose(car.mesh, car.wheels, dt);
  const ev = pickEvent();
  if (ev !== shown) { shown = ev; const r = EVENTS.find((e) => e.ev === ev)!.route; minimap.setRoute(r.pts, r.loop); }
  for (const e of EVENTS) e.ev.frame(e.ev === ev ? ttHud : noHud, alpha);
  const dmg = car.damage();
  if (dmg.version !== dentVersion) {
    dentVersion = dmg.version;
    dentCar(car.mesh, dmg.zones, car.modelId());
    const glassEvents = car.updateGlass();
    if (glassEvents.length) {
      const anyShattered = glassEvents.some((ge) => ge.shattered);
      audio.glass(anyShattered);
      for (const ge of glassEvents) fx.shatterGlass(ge.pos, ge.out, ge.shattered, car.mesh, car.vel());
    }
    dmgEls.forEach((el, i) => {
      const z = dmg.zones[i] ?? 0;
      el.classList.toggle('bad', z >= 0.65);
      el.classList.toggle('mid', z >= 0.25 && z < 0.65);
    });
    if (car.health() < lastHealth) {
      const k = Math.min(1, (lastHealth - car.health()) / 50);
      audio.crash(k);
      haptic('crash', k);
      const d = dmg.zones.map((v, i) => v - lastZones[i]);
      fx.hit(d.indexOf(Math.max(...d)), k, car.mesh, carPaint, car.vel());
    }
    dmg.zones.forEach((v, i) => (lastZones[i] = v));
  }
  for (const th of traffic.popHits()) fx.burst(th.x, th.y, th.z, th.vx, th.vz, th.color, 1);
  for (const { ev: e } of EVENTS) if ('popTakedowns' in e) for (const td of e.popTakedowns()) fx.burst(td.x, td.y, td.z, td.vx, td.vz, td.color, 3);
  if (poleHits) { audio.pole(); haptic('pole'); fx.hit(0, 0.12, car.mesh, carPaint, car.vel()); poleHits = 0; }
  if (car.wrecked() && !wasWrecked) { fx.wreck(car.mesh, carPaint, car.vel()); audio.wreck(); haptic('wreck'); }
  wasWrecked = car.wrecked();
  if (!paused) fx.applyReplay(dt, car.mesh, car.wheels, car.wrecked());
  if (car.boosting() && !wasBoosting) haptic('boost');
  wasBoosting = car.boosting();
  lastHealth = car.health();
  const b = Math.round(car.boost());
  put('bring', String(100 - b), (v) => (bring.style.strokeDashoffset = v));
  boostEl.classList.toggle('full', b >= 100 || car.fullBoost()); boostEl.classList.toggle('on', car.boosting());
  linesEl.classList.toggle('on', car.boosting() && !paused); linesEl.classList.toggle('full', car.fullBoost());
  put('bv', b >= 100 || car.fullBoost() ? `BOOST ${t.boostMax}` : 'BOOST', (v) => (bvEl.textContent = v));
  const inp = readInput();
  const left = EVENTS.reduce((n, e) => Math.max(n, e.ev.counting()), 0), digit = left > 0 ? Math.ceil(left / 60) : 0;
  if (digit !== shownDigit) { if (digit) { audio.beep(false); haptic('ui'); } else if (shownDigit) { audio.beep(true); haptic('boost'); } shownDigit = digit; }
  if (heli.on()) audio.heli(heli.speed());
  else audio.update(car.speed(), inp.gas, car.slip(), car.boosting(), sky.wet());
  audio.rivals(rivalSounds());
  audio.lowHealth(!paused && !car.wrecked() && car.health() > 0 && car.health() <= 20, dt);
  car.updateLights(inp.brake, sky.night());
  if (!paused) fx.drive(dt, car.mesh, car.speed(), car.slip(), inp.handbrake, inp.brake, car.boosting(), car.grounded(), level, car.health());
  const on = Math.ceil(car.health() / 10);
  if (on !== shownSegs) {
    shownSegs = on;
    hpEl.textContent = `${on}/10`;
    segs.forEach((s, i) => s.classList.toggle('off', i >= on));
    saluteEl.classList.toggle('low', on > 0 && on <= 2);
  }
  crashEl.classList.toggle('on', car.wrecked());
  chase(car.mesh.position.distanceTo(lastCarPos) > 30 ? 10 : dt); // salto (menu, ripartenza): camera subito dietro
  lastCarPos.copy(car.mesh.position);
  fx.frame(dt, camera, car.mesh, car.wrecked(), level);
  city.updateLandmarks(dt);
  cullCity(camera.position, quality.cullScale, camera); // dopo scossa e orbita dello schianto: la camera vera
  if (probing) probe(); // il terreno e il lontano creano o riaccendono oggetti mentre si guida
  renderer.render(scene, camera);
  const cpuMs = performance.now() - cpu0;
  if (!paused && !probing) dynRes.frame(dt, cpuMs);
  if (MISURA && !paused) benchFrame(dt);
  cpuAvg += (cpuMs - cpuAvg) * 0.05;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const kmh = Math.round(Math.abs(heli.on() ? heli.speed() : car.speed()) * 3.6);
  put('speed', String(kmh), (v) => (speedEl.textContent = v));
  const pct = Math.min(100, (kmh / ARC_MAX) * 100);
  put('arc', String(100 - pct), (v) => (arcEl.style.strokeDashoffset = v));
  put('tip', `0 ${Math.max(0, pct - 3)} 3 200`, (v) => (tipEl.style.strokeDasharray = v)); // ultimi 3 punti dell'arco
  if (frames++ % 30 === 0) street = streetAt(car.mesh.position.x, car.mesh.position.z);
  // fps, ms di CPU (JS) per frame e risoluzione dinamica: se la CPU è molto sotto la durata del frame il limite è la GPU
  if (frames % 15 === 0) put('fps', `${Math.round(fps)} fps · CPU ${Math.round(cpuAvg)} ms · ${Math.round(dynRes.scale() * 100)}%${probing ? ` · −${[...OFF, ...PLAIN.map((n) => n + '~')].join(' −')}` : ''}${street ? ` · ${street}` : ''}`, (v) => (fpsEl.textContent = v));
});

// Menu Pit Wall (ticket 25 + 54): all'avvio e dal pulsante MENU (o Esc) mette in pausa; un evento porta l'auto 40 m
// prima del suo portale, ferma e nuova: la partenza è lanciata come in guida libera. GUIDA LIBERA riprende da dove si era.
const menu = document.getElementById('menu')!, menuStage = menu.querySelector<HTMLElement>('.menu-stage')!;
const list = document.getElementById('events')!, telemEl = document.getElementById('ev-telem')!;
const tabRaces = document.getElementById('tab-races') as HTMLButtonElement, tabOptions = document.getElementById('tab-options') as HTMLButtonElement;
const optionsView = document.getElementById('options-view')!;
type MenuTab = 'races' | 'garage' | 'options';
const MENU_TABS: MenuTab[] = ['races', 'garage', 'options'];
let menuTab: MenuTab = 'races';
// Cielo (Mattina / Pomeriggio / Tramonto / Sera bagnata): salta al momento dopo; cielo, PMREM, bagnato dell'asfalto e
// luci cambiano in tempo reale. Ciclo del giorno (ticket 46, acceso di serie): dal momento scelto i momenti si susseguono
// da soli col tempo di gioco, CYCLE secondi ciascuno (16 minuti per un giorno).
const MOOD_KEY = 'inzaiamo.mood', CYCLE_KEY = 'inzaiamo.ciclo', CYCLE = 240;
const moodLabel: Record<MoodId, string> = { morning: t.moodMorning, day: t.moodDay, sunset: t.moodSunset, night: t.moodNight };
let cycleOn = storage.get(CYCLE_KEY) !== '0' && !MISURA, cycleT0 = 0, cycleAt = -1;
const savedMood = storage.get(MOOD_KEY) as MoodId | null;
let moodId: MoodId = savedMood && MOODS.includes(savedMood) ? savedMood : 'day';
const skyBtn = document.getElementById('opt-sky') as HTMLButtonElement;
const cycleBtn = document.getElementById('opt-cycle') as HTMLButtonElement;
const showSky = () => {
  skyBtn.textContent = `${t.sky}: ${moodLabel[sky.mood()].toUpperCase()}`;
  cycleBtn.textContent = `${t.dayCycle}: ${cycleOn ? t.on : t.off}`;
};
const skyLights = () => { city.setLampGlow(sky.night()); setFleetLights(sky.night()); car.updateLights(0, sky.night()); };
function selectMood(id: MoodId) {
  moodId = id; cycleT0 = simTime; cycleAt = -1;
  storage.set(MOOD_KEY, id);
  sky.setMood(id);
  skyLights();
  showSky();
}
/** Ogni frame: col ciclo acceso il cielo avanza ogni quarto di secondo di gioco (lampioni, fari e vetrine col buio). */
function cycleSky() {
  if (!cycleOn) return;
  const k = Math.floor((simTime - cycleT0) * 4);
  if (k === cycleAt) return;
  cycleAt = k;
  const before = sky.mood();
  sky.setTime(MOODS.indexOf(moodId) + k / 4 / CYCLE);
  skyLights();
  if (sky.mood() !== before) showSky();
}
showSky();
if (moodId !== 'day') selectMood(moodId);
skyBtn.addEventListener('click', () => { selectMood(MOODS[(MOODS.indexOf(sky.mood()) + 1) % MOODS.length]); audio.ui('move'); haptic('ui'); });
cycleBtn.addEventListener('click', () => {
  cycleOn = !cycleOn; storage.set(CYCLE_KEY, cycleOn ? '1' : '0');
  selectMood(sky.mood()); // riparte (o resta fermo) dal momento che si vede
  audio.ui('move'); haptic('ui');
});

// Auto e vernice (ticket 23 e 25): la pillola AUTO apre il garage. Il GLB si carica su richiesta e l'auto cambia dal
// vivo dietro al menu, con resistenza ai danni e suono; la vernice si salva per auto.
const CAR_KEY = 'inzaiamo.car', PAINT_KEY = 'inzaiamo.vernice';
const garageEl = document.getElementById('garage')!, gSw = document.getElementById('g-swatches')!;
const gEl = (id: string) => document.getElementById(id)!;
const specOf = (id: CarId) => CARS.find((c) => c.id === id) ?? CARS[0];
const savedCar = storage.get(CAR_KEY) as CarId | null;
let carId: CarId = savedCar && CARS.some((c) => c.id === savedCar) ? savedCar : 'fuat';
let paints: Partial<Record<CarId, PaintId>> = {};
try { paints = JSON.parse(storage.get(PAINT_KEY) ?? '{}'); } catch { /* vernici illeggibili: di serie */ }
const paintOf = (id: CarId): PaintId => { const p = paints[id]; return p && specOf(id).paints.includes(p) ? p : 'stock'; };
const hexOf = (id: CarId, p: PaintId) => (p === 'stock' ? specOf(id).paint : PAINT_HEX[p]);
let modelOn: CarId = 'fuat', loadSeq = 0;
/** Mette sull'auto del giocatore modello, vernice, resistenza e suono (anche solo in anteprima, dal garage). */
async function showCar(id: CarId, paint: PaintId) {
  const seq = ++loadSeq;
  carPaint = hexOf(id, paint);
  car.setSpec(specOf(id));
  audio.setCar(id);
  if (id !== modelOn) {
    garageEl.classList.add('loading'); gEl('g-load').textContent = t.loadingCar;
    const model = await loadCarModel(id);
    if (seq !== loadSeq) return; // nel frattempo si è passati a un'altra auto
    car.setModel(model, id); modelOn = id;
  }
  garageEl.classList.remove('loading'); gEl('g-load').textContent = '';
  paintCar(car.mesh, paint === 'stock' ? null : PAINT_HEX[paint]);
  reflectSky(car.mesh);
}
const carBtn = document.getElementById('opt-car') as HTMLButtonElement, carDot = document.getElementById('car-dot')!;
function showCarPill() {
  const p = paintOf(carId), name = specOf(carId).name;
  carBtn.querySelector('span')!.innerHTML = `${t.tabGarage} · <b>${name}</b>`;
  carDot.style.setProperty('--paint', hexOf(carId, p));
  carBtn.setAttribute('aria-label', `${t.tabGarage}: ${name}, ${t.paintNames[p]}`);
}
showCarPill();
showCar(carId, paintOf(carId));

// Garage: vista dentro il menu (sotto la stessa barra tab), a destra l'auto vera e la camera che le gira attorno (chase).
// ponytail: niente gamepad qui finché il menu stesso non si naviga col pad (ticket 25, gamepad rimappabile).
const gBars = [...garageEl.querySelectorAll('.g-specs .bar')].map((b) => [...b.querySelectorAll('i')]);
let gIdx = 0, gPaint: PaintId = 'stock';
// In decimi (ticket 41), sempre con il numero accanto: resistenza dal fattore danno (Masuki 0,75 → 10, Tanky 0,82 → 10,
// Fuat 1,0 → 7, Porcedes 1,25 → 3), velocità da 150 a 250 km/h, scatto dallo 0-100 (3,2 s → 10, 4,1 s → 6).
const tenths = (v: number) => Math.round(Math.min(10, Math.max(1, v)));
const toughness = (armor: number) => tenths((1.4 - armor) / 0.06);
const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>';
function renderGarage() {
  const c = CARS[gIdx], res = toughness(c.armor);
  gEl('g-name').textContent = c.name;
  gEl('g-count').textContent = `${gIdx + 1}/${CARS.length}`;
  gEl('g-type').textContent = t.carType[c.id];
  gEl('g-res').textContent = `${res}/10`;
  gEl('g-vmax').textContent = `${c.vmax} km/h`;
  gEl('g-acc').textContent = t.zero100(num(c.zero100));
  [res, tenths((c.vmax - 150) / 10), tenths((5.3 - c.zero100) * 5)].forEach((n, k) => gBars[k].forEach((b, i) => b.classList.toggle('off', i >= n)));
  gEl('g-engine').textContent = t.engineName[c.id];
  gEl('g-paint-name').textContent = t.paintNames[gPaint];
  gSw.innerHTML = c.paints.map((p) => `<button type="button" class="sw${p === 'stock' ? ' stock' : ''}" data-paint="${p}" aria-pressed="${p === gPaint}" aria-label="${t.paintNames[p]}" style="--c: ${hexOf(c.id, p)}"><i>${tick}</i></button>`).join('');
}
function openGarage(focus = true) {
  garageOn = true; gIdx = CARS.findIndex((c) => c.id === carId); gPaint = paintOf(carId); orbit = 0;
  menu.classList.add('in-garage'); garageEl.hidden = false; menuStage.scrollTop = 0;
  renderGarage();
  if (focus) gEl('g-ok').focus({ preventScroll: true });
}
function closeGarage(ok: boolean, returnToRaces = true) {
  if (ok) {
    carId = CARS[gIdx].id; paints[carId] = gPaint;
    storage.set(CAR_KEY, carId); storage.set(PAINT_KEY, JSON.stringify(paints));
    audio.ui('ok'); haptic('ui');
  } else {
    showCar(carId, paintOf(carId)); // annulla: torna l'auto di prima
    if (returnToRaces) audio.ui('back');
  }
  garageOn = false; dragX = null;
  menu.classList.remove('in-garage'); garageEl.hidden = true;
  showCarPill();
  if (returnToRaces) setMenuTab('races', true, false);
}
function gStep(d: number) {
  gIdx = (gIdx + d + CARS.length) % CARS.length; gPaint = paintOf(CARS[gIdx].id);
  renderGarage(); showCar(CARS[gIdx].id, gPaint); audio.ui('move'); haptic('ui');
}
function setMenuTab(tab: MenuTab, focus = true, sound = true) {
  if (garageOn && tab !== 'garage') closeGarage(false, false);
  menuTab = tab;
  tabRaces.setAttribute('aria-selected', String(tab === 'races'));
  carBtn.setAttribute('aria-selected', String(tab === 'garage'));
  tabOptions.setAttribute('aria-selected', String(tab === 'options'));
  menu.classList.toggle('in-options', tab === 'options');
  optionsView.hidden = tab !== 'options';
  menuStage.scrollTop = 0;
  if (tab === 'garage') {
    if (!garageOn) openGarage(focus);
  } else if (tab === 'options') {
    if (focus) skyBtn.focus({ preventScroll: true });
  } else if (focus) {
    (list.querySelector<HTMLButtonElement>('.ev.sel') ?? list.querySelector<HTMLButtonElement>('button'))?.focus({ preventScroll: true });
  }
  if (sound) { audio.ui('move'); haptic('ui'); }
}
tabRaces.addEventListener('click', () => setMenuTab('races'));
carBtn.addEventListener('click', () => setMenuTab('garage'));
tabOptions.addEventListener('click', () => setMenuTab('options'));
gEl('g-prev').addEventListener('click', () => gStep(-1));
gEl('g-next').addEventListener('click', () => gStep(1));
gEl('g-ok').addEventListener('click', () => closeGarage(true));
gEl('g-cancel').addEventListener('click', () => closeGarage(false));
gSw.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-paint]');
  if (!b) return;
  gPaint = b.dataset.paint as PaintId;
  for (const s of gSw.querySelectorAll('[data-paint]')) s.setAttribute('aria-pressed', String(s === b));
  gEl('g-paint-name').textContent = t.paintNames[gPaint];
  showCar(CARS[gIdx].id, gPaint); audio.ui('move'); haptic('ui');
});
// Trascinando fuori dal pannello, dalla barra e dal footer l'auto gira (dito o mouse).
menu.addEventListener('pointerdown', (e) => {
  if (!garageOn || (e.target as HTMLElement).closest('#garage, .topbar, .menu-foot')) return;
  dragX = e.clientX; menu.setPointerCapture(e.pointerId);
});
menu.addEventListener('pointermove', (e) => { if (dragX !== null) { orbit -= (e.clientX - dragX) * 0.009; dragX = e.clientX; } });
for (const ev of ['pointerup', 'pointercancel'] as const) menu.addEventListener(ev, () => (dragX = null));
// Stelle (ticket 25) + telemetria evento selezionato (ticket 54): 0–3 stelle per evento, totale nella barra in alto.
const star = (on: boolean) => `<svg${on ? ' class="on"' : ''} viewBox="0 0 24 24" aria-hidden="true"><use href="#star" /></svg>`;
const progressEl = document.getElementById('progress')!;
const EVENT_IDS = [...EVENTS.map((_, i) => i), -1];
let selectedEv = 0;
function renderTelem() {
  if (selectedEv === -1) {
    telemEl.innerHTML = `<span class="t-cat">${t.freeRide}</span>`
      + `<div class="t-nums">`
      + `<div class="kpi"><b>TRAPANI</b><span>${t.freeKpi}</span></div>`
      + `<div class="kpi"><b>${t.freeLabel}</b><span>${t.modeLabel}</span></div>`
      + `</div>`
      + `<p class="t-hint">${t.freeHint}</p>`
      + `<button type="button" id="ev-start">${t.raceNow} <span aria-hidden="true">►</span></button>`;
    return;
  }
  const e = EVENTS[selectedEv], s = e.ev.summary(), n = s?.stars ?? 0;
  const km = num(e.route.length / 1000, 1);
  const kpis: [string, string][] = 'rivals' in e.ev
    ? [[km, t.kmLabel], ['5', t.rivalsLabel], ['2', t.lapsLabel]]
    : e.route.loop
      ? [[km, t.kmLabel], ['2', t.lapsLabel], [t.ghostLabel, t.modeLabel]]
      : [[km, t.kmLabel], [t.uphillLabel, t.modeLabel], [t.ghostLabel, t.modeLabel]];
  const stars = `<span class="stars" role="img" aria-label="${n} ${t.starsAria}">${[0, 1, 2].map((k) => star(k < n)).join('')}</span>`;
  telemEl.innerHTML = `<span class="t-cat">${e.title}</span>`
    + `<div class="t-nums">${kpis.map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`
    + `<div class="t-rec"><span>${t.bestResult}</span><em>${s ? s.badge : t.noRecord}</em>${stars}</div>`
    + `<button type="button" id="ev-start">${t.raceNow} <span aria-hidden="true">►</span></button>`;
}
function selectEvent(evId: number, sound = true) {
  if (evId === selectedEv) return;
  selectedEv = evId;
  for (const b of list.querySelectorAll<HTMLButtonElement>('[data-ev]')) {
    b.classList.toggle('sel', Number(b.dataset.ev) === selectedEv);
  }
  renderTelem();
  if (sound) audio.ui('move');
}
function renderEvents() {
  let total = 0;
  list.innerHTML = EVENTS.map((e, i) => {
    const s = e.ev.summary(), n = s?.stars ?? 0;
    total += n;
    const stars = `<span class="stars" role="img" aria-label="${n} ${t.starsAria}">${[0, 1, 2].map((k) => star(k < n)).join('')}</span>`;
    return `<button type="button" class="ev${selectedEv === i ? ' sel' : ''}" data-ev="${i}">`
      + `<span class="n">0${i + 1}</span>`
      + `<span class="t"><span>${e.title}</span><b>${e.where.toUpperCase()}</b></span>`
      + `<span class="r">${stars}</span>`
      + `</button>`;
  }).join('')
    + `<button type="button" class="ev${selectedEv === -1 ? ' sel' : ''}" data-ev="-1">`
    + `<span class="n">0${EVENTS.length + 1}</span>`
    + `<span class="t"><span>${t.freeRide}</span><b>${t.freePlace.toUpperCase()}</b></span>`
    + `<span class="tag">${t.freeLabel}</span>`
    + `</button>`;
  progressEl.innerHTML = `${star(true)}<b>${total}/${EVENTS.length * 3}</b>`;
  renderTelem();
}
renderEvents();
// Opzioni a partita in corso: RIPRENDI; in un evento anche RICOMINCIA (di nuovo alla partenza) ed ESCI (evento chiuso,
// si torna alla scelta). Il giroscopio sta nelle opzioni e non a schermo, così in alto al centro c'è posto per la classifica.
let current = -1, started = false; // evento scelto (-1 = guida libera); partita iniziata
function openMenu(on: boolean) {
  if (!on && garageOn) closeGarage(false, false);
  paused = on; menu.hidden = !on;
  if (on) {
    orbit = 0;
    clearTouch();
    if (started && current >= 0) selectedEv = current;
    setMenuTab('races', false, false);
    renderEvents();
    chase(10);
  } else {
    camera.clearViewOffset();
    lookInit = false;
    chase(10);
  }
  menu.classList.toggle('ingame', started); menu.classList.toggle('racing', started && current >= 0);
  if (on) {
    menuStage.scrollTop = 0;
    if (!matchMedia('(pointer: coarse)').matches) {
      menu.querySelector<HTMLButtonElement>(started ? '#opt-resume' : '.ev.sel, #events button')?.focus({ preventScroll: true });
    }
  }
}
function play(i: number) {
  current = i; started = true;
  if (heli.on()) land(BASE);
  if (i >= 0) {
    for (const { ev } of EVENTS) ev.stop();
    city.resetProps(); wasRunning = false;
    const r = EVENTS[i].route;
    shown = EVENTS[i].ev;
    minimap.setRoute(r.pts, r.loop);
    pendingArm = i; // griglia e countdown al prossimo passo fisso (ticket 40)
    const [p] = pointAt(r, -10);
    street = streetAt(p[0], p[1]);
  }
  openMenu(false);
}
list.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ev]');
  if (b) selectEvent(Number(b.dataset.ev));
});
list.addEventListener('focusin', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ev]');
  if (b) selectEvent(Number(b.dataset.ev), false);
});
list.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ev]');
  if (!b) return;
  const id = Number(b.dataset.ev);
  selectEvent(id, false);
  audio.ui('ok'); haptic('ui');
  play(id);
});
telemEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#ev-start')) { audio.ui('ok'); haptic('ui'); play(selectedEv); }
});
document.getElementById('opt-resume')!.addEventListener('click', () => { audio.ui('ok'); haptic('ui'); openMenu(false); });
const heliTip = document.getElementById('heli-tip')!;
document.getElementById('opt-land-road')!.addEventListener('click', () => { const p = heli.pose(); land(nearestRoad(p.x, p.z)); audio.ui('ok'); haptic('ui'); openMenu(false); });
document.getElementById('opt-land-base')!.addEventListener('click', () => { land(BASE); audio.ui('ok'); haptic('ui'); openMenu(false); });
document.getElementById('opt-restart')!.addEventListener('click', () => { audio.ui('ok'); haptic('ui'); play(current); });
document.getElementById('opt-exit')!.addEventListener('click', () => { for (const { ev } of EVENTS) ev.stop(); city.resetProps(); wasRunning = false; current = -1; started = false; audio.ui('back'); haptic('ui'); openMenu(true); });
const qualityBtn = document.getElementById('opt-quality') as HTMLButtonElement;
const qLabels: Record<QualityLevel, string> = { low: t.qLow, medium: t.qMed, high: t.qHigh, ultra: t.qUltra };
const showQuality = () => {
  const active = qLabels[quality.level];
  qualityBtn.textContent = qualityChoice === 'auto' ? `${t.quality}: ${t.qAuto} (${active})` : `${t.quality}: ${active}`;
};
showQuality();
qualityBtn.addEventListener('click', () => {
  qualityChoice = nextQualityChoice(qualityChoice);
  saveQualityChoice(qualityChoice);
  quality = applyQuality(resolveQuality(qualityChoice, renderer), { renderer, sky, scene, camera });
  traffic.setCount(TRAFFIC_COUNT[quality.level]);
  dynRes.reset();
  cullCity(camera.position, quality.cullScale, camera);
  showQuality();
  audio.ui('move');
  haptic('ui');
});
const gyroBtn = document.getElementById('opt-gyro') as HTMLButtonElement;
let gyroOn = false;
const showGyro = (msg?: string) => (gyroBtn.textContent = `${t.gyro}: ${msg ?? (gyroOn ? t.on : t.off)}`);
showGyro();
gyroBtn.addEventListener('click', async () => {
  const ok = await setGyro(!gyroOn);
  if (ok) gyroOn = !gyroOn;
  showGyro(ok ? undefined : t.gyroNo);
  audio.ui(ok ? 'move' : 'back');
});
// Audio sì/no: dal menu o dal suo tasto (rimappabile).
const audioBtn = document.getElementById('opt-audio') as HTMLButtonElement;
const showAudio = () => (audioBtn.textContent = `${t.audio}: ${audio.muted() ? t.off : t.on}`);
const toggleAudio = () => { audio.setMuted(!audio.muted()); showAudio(); if (!audio.muted()) audio.ui('move'); haptic('ui'); };
showAudio();
audioBtn.addEventListener('click', toggleAudio);
// Volumi Motore ed Effetti: 100 → 75 → 50 → 25 → 0 → 100%.
for (const [id, bus, label] of [['opt-vol-engine', 'motore', t.volEngine], ['opt-vol-fx', 'effetti', t.volFx]] as [string, Bus, string][]) {
  const btn = document.getElementById(id) as HTMLButtonElement;
  const show = () => (btn.textContent = `${label}: ${Math.round(audio.volume(bus) * 100)}%`);
  show();
  btn.addEventListener('click', () => { const v = audio.volume(bus); audio.setVolume(bus, v <= 0 ? 1 : Math.max(0, v - 0.25)); show(); audio.ui('move'); haptic('ui'); });
}
const fpsBtn = document.getElementById('opt-fps') as HTMLButtonElement;
const showFps = () => (fpsBtn.textContent = `FPS: ${fpsMax ? t.fpsMax : 60}`);
showFps();
fpsBtn.addEventListener('click', () => { fpsMax = !fpsMax; storage.set(FPS_KEY, fpsMax ? 'max' : '60'); showFps(); audio.ui('move'); haptic('ui'); });
// Lingua: si salva e si ricarica la pagina (si riparte dal menu).
// ponytail: ricarica invece di ridisegnare ogni testo; se un giorno si cambia lingua in gara, rendere `t` reattivo.
const langBtn = document.getElementById('opt-lang') as HTMLButtonElement;
langBtn.textContent = `${t.language}: ${t.langName}`;
langBtn.addEventListener('click', () => { storage.set(LANG_KEY, otherLang); location.reload(); });
// Aiuto in alto a sinistra: dai tasti assegnati ("WASD / frecce · Spazio freno a mano · …").
const helpEl = document.getElementById('help')!;
const kl = (code: string) => keyLabel(code, t.space);
const keysText = (a: Action) => [...new Set(keysOf(a).filter(Boolean).map(kl))].join('/') || '–';
function showHelp() {
  const drive: Action[] = ['gas', 'left', 'brake', 'right'];
  const first = drive.map((a) => kl(keysOf(a)[0]) || '–'), second = drive.map((a) => keysOf(a)[1]);
  const alt = second.every((c) => c.startsWith('Arrow')) ? t.arrows : second.map((c) => kl(c) || '–').join(' ');
  helpEl.textContent = `${first.every((l) => l.length === 1) ? first.join('') : first.join(' ')} / ${alt} · ${keysText('handbrake')} ${t.hHandbrake} · `
    + `${keysText('reset')} ${t.hReset} · ${keysText('boost')} ${t.hBoost} · ${keysText('audio')} ${t.hAudio}`;
}
showHelp();
// Comandi da tastiera: due tasti per azione; si tocca uno slot e si preme il tasto (Esc annulla).
const keysDlg = document.getElementById('keys') as HTMLDialogElement, keysList = document.getElementById('keys-list')!, keysHint = document.getElementById('keys-hint')!;
const ACT_LABEL: Record<Action, string> = { gas: t.gas, brake: t.brake, left: t.left, right: t.right, handbrake: t.handbrake, boost: 'BOOST', reset: t.actReset, audio: t.audio };
let capturing: HTMLButtonElement | null = null, swallowCancel = false;
function renderKeys() {
  keysList.innerHTML = ACTIONS.map((a) => `<span>${ACT_LABEL[a]}</span>` + ([0, 1] as const).map((slot) => {
    const label = kl(keysOf(a)[slot]);
    return `<button type="button" class="opt key${label ? '' : ' empty'}" data-act="${a}" data-slot="${slot}" aria-label="${ACT_LABEL[a]}, ${t.keySlot} ${slot + 1}: ${label || t.noKey}">${label || t.noKey}</button>`;
  }).join('')).join('');
}
document.getElementById('opt-keys')!.addEventListener('click', () => { audio.ui('ok'); renderKeys(); keysDlg.showModal(); });
document.getElementById('keys-done')!.addEventListener('click', () => { audio.ui('ok'); keysDlg.close(); });
document.getElementById('keys-reset')!.addEventListener('click', () => { resetKeys(); renderKeys(); showHelp(); audio.ui('move'); });
keysList.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]');
  if (!b || capturing) return;
  capturing = b;
  b.setAttribute('aria-busy', 'true'); b.textContent = t.pressKey;
  keysHint.textContent = t.pressKeyHint;
});
// In cattura il tasto va solo qui (fase di cattura su window): non guida, non apre il menu, non spegne l'audio.
addEventListener('keydown', (e) => {
  if (!capturing) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const { act, slot } = capturing.dataset;
  if (e.code === 'Escape') { swallowCancel = true; setTimeout(() => (swallowCancel = false)); } // annulla la cattura, non chiude la finestra
  else setKey(act as Action, Number(slot) as 0 | 1, e.code);
  capturing = null; keysHint.textContent = '';
  renderKeys(); showHelp();
  keysList.querySelector<HTMLButtonElement>(`[data-act="${act}"][data-slot="${slot}"]`)!.focus();
}, { capture: true });
keysDlg.addEventListener('cancel', (e) => { if (swallowCancel) e.preventDefault(); });
keysDlg.addEventListener('close', () => { capturing = null; keysHint.textContent = ''; });
document.getElementById('menu-btn')!.addEventListener('click', () => { audio.ui('back'); openMenu(true); });
addEventListener('keydown', (e) => {
  if (keysDlg.open) return;
  if (paused) {
    if (garageOn) {
      if (e.code === 'Escape') closeGarage(false);
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); gStep(e.code === 'ArrowLeft' ? -1 : 1); }
      return;
    }
    if (e.code === 'Escape') {
      if (menuTab !== 'races') { setMenuTab('races', true, false); audio.ui('back'); }
      else { audio.ui('back'); openMenu(false); }
      return;
    }
    if (!e.altKey && !e.ctrlKey && !e.metaKey) {
      if ((e.code === 'ArrowUp' || e.code === 'ArrowDown') && menuTab === 'races') {
        e.preventDefault();
        const next = EVENT_IDS[(EVENT_IDS.indexOf(selectedEv) + (e.code === 'ArrowUp' ? -1 : 1) + EVENT_IDS.length) % EVENT_IDS.length];
        selectEvent(next, true);
        list.querySelector<HTMLButtonElement>(`[data-ev="${next}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        const next = MENU_TABS[(MENU_TABS.indexOf(menuTab) + (e.code === 'ArrowLeft' ? -1 : 1) + MENU_TABS.length) % MENU_TABS.length];
        setMenuTab(next);
        return;
      }
    }
  } else if (e.code === 'Escape') {
    audio.ui('back'); openMenu(true);
    return;
  }
  if (isKey('audio', e.code) && !e.repeat) toggleAudio();
});
onAppPause(() => { clearTouch(); if (started && !paused) openMenu(true); });
const splashEl = document.getElementById('splash');
if (splashEl) {
  if (MISURA || reduceMotion.matches) splashEl.hidden = true;
  else {
    splashEl.classList.add('out');
    const hideSplash = () => { splashEl.hidden = true; };
    splashEl.addEventListener('transitionend', hideSplash, { once: true });
    setTimeout(hideSplash, 240);
  }
}
if (MISURA) play(-1); else openMenu(true); // ?misura parte da solo in guida libera, auto ferma


registerServiceWorker('/sw.js');

// Aggancio per i test automatici (Playwright).
Object.assign(window, {
  __game: {
    ready: true,
    pos: () => car.mesh.position.toArray(),
    fwd: () => new THREE.Vector3(0, 0, 1).applyQuaternion(car.mesh.quaternion).toArray(),
    triangles: () => renderer.info.render.triangles,
    traffic: () => traffic.positions(),
    simTime: () => simTime, // secondi simulati: i test non dipendono dagli fps
    skyAt: (t: number) => { sky.setTime(t); skyLights(); }, // ciclo del giorno a un istante (scatti, ticket 46)
    addBoost: (n: number) => car.addBoost(n),
    place: (x: number, z: number, yaw: number) => car.place(x, z, yaw),
    heli: () => ({ on: heli.on(), ...heli.pose(), v: heli.speed(), calls: renderer.info.render.drawCalls }),
    graffiti: () => city.graffiti,
    quality: () => quality.level,
    backend: () => (isWebGPU(renderer) ? 'webgpu' : 'webgl2'),
    tier: () => ASSET_TIER,
    native: () => isNative,
  },
});
