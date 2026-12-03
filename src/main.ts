import * as THREE from 'three/webgpu';
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from './physics/jolt-world.js';
import { buildCity, cullCity, type CityData } from './city';
import { createCar } from './car';
import { readInput, enableGyro } from './input';
import { t } from './i18n';
import { createMinimap } from './minimap';
import { createBackdrop } from './backdrop';
import { loadTerrain } from './terrain';
import { dentCar } from './carModel';
import { buildRoute, ANELLO_FARDELLA, ANELLO_LUNGOMARE } from './route';
import { createTimeTrial } from './timetrial';
import { createAudio } from './audio';
import { createTraffic } from './traffic';
import { createCrashFx } from './crashfx';
import { createRace } from './race';
import { setupSky } from './sky';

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // mobile-first: oltre 1.5 il costo cresce più della resa
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.getElementById('game')!.append(renderer.domElement);

const scene = new THREE.Scene();
const sky = setupSky(renderer, scene);
const backdrop = createBackdrop(scene, terrain.backdrop());

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 2500);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const world: any = createJoltWorld(Jolt); // kit JS senza tipi (src/physics/)
const city = buildCity(data, scene, world, terrain, salita), level = city.level;
const car = createCar(Jolt, world, scene, city);
const minimap = createMinimap(data, document.getElementById('minimap') as HTMLCanvasElement);
const traffic = createTraffic(Jolt, world, scene, data, level);
const anello = buildRoute(data, ANELLO_FARDELLA);
const trial = createTimeTrial(anello, 'anello-fardella', scene, level);
const lungomare = buildRoute(data, ANELLO_LUNGOMARE);
const race = createRace(Jolt, world, scene, lungomare, level);
const ttHud = { tt: document.getElementById('tt')!, banner: document.getElementById('result')! };
const noHud = { tt: document.createElement('div'), banner: document.createElement('div') };
// Evento mostrato in HUD e minimappa: quello in corso, altrimenti quello col portale di partenza più vicino.
let shown: typeof trial | typeof race = trial;
const pickEvent = () => {
  if (trial.running()) return trial;
  if (race.busy()) return race;
  const p = car.mesh.position, d = (e: typeof trial | typeof race) => Math.hypot(e.target()[0] - p.x, e.target()[1] - p.z);
  return d(race) < d(trial) ? race : trial;
};
minimap.setRoute(anello.pts);

// Camera d'inseguimento: segue solo l'imbardata (niente mal di mare), FOV che si apre con la velocità.
const back = new THREE.Vector3(), look = new THREE.Vector3(), fwd = new THREE.Vector3();
// Sul telefono lo schermo è piccolo: camera più vicina e più bassa, l'auto si legge meglio.
// ly: altezza del punto guardato; più bassa = l'auto sale nell'inquadratura e lascia libero il tachimetro.
const CAM = matchMedia('(pointer: coarse)').matches ? { d: 5.8, h: 2.3, ly: 0.4 } : { d: 7.5, h: 2.8, ly: 1 };
function chase(dt: number) {
  fwd.set(0, 0, 1).applyQuaternion(car.mesh.quaternion).setY(0).normalize();
  back.copy(car.mesh.position).addScaledVector(fwd, -CAM.d).setY(car.mesh.position.y + CAM.h);
  camera.position.lerp(back, 1 - Math.exp(-dt * 6));
  // mai sotto il terreno: su un pendio che sale alle spalle la camera ci finiva dentro e sembrava di cadere sotto
  camera.position.y = Math.max(camera.position.y, level(camera.position.x, camera.position.z) + 1.2);
  look.copy(car.mesh.position).addScaledVector(fwd, 4).setY(car.mesh.position.y + CAM.ly);
  camera.lookAt(look);
  camera.fov = THREE.MathUtils.lerp(camera.fov, 62 + Math.min(Math.abs(car.speed()), 60) * 0.35, 1 - Math.exp(-dt * 3));
  camera.updateProjectionMatrix();
  sky.follow(car.mesh.position);
  cullCity(camera.position);
  terrain.update(camera.position);
  backdrop.update(camera.position);
  minimap.update(car.mesh.position, fwd, car.speed(), shown.target(), race.rivals());
}

const saluteEl = document.getElementById('salute')!, hpEl = document.getElementById('hp')!, segs = [...saluteEl.querySelectorAll('i')], crashEl = document.getElementById('crash')!;
let dentVersion = 0, shownSegs = -1, lastHealth = 100, wasWrecked = false;
const lastZones = [0, 0, 0, 0], fx = createCrashFx(scene);
const audio = createAudio();
const boostEl = document.getElementById('boost')!, bvEl = document.getElementById('bv')!, bfill = document.getElementById('bfill')!;
const speedEl = document.getElementById('speed')!, fpsEl = document.getElementById('fps')!, arcEl = document.getElementById('arc')!, tipEl = document.getElementById('tip')!;
const ARC_MAX = 240; // km/h a fondo scala (punta dell'auto ~223)
let last = performance.now(), fps = 60, simTime = 0;
// Per le misure sul telefono: grafica usata e secondi dall'apertura della pagina al primo fotogramma.
const backend = (renderer.backend as any).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
let startup = '';
// Prima del primo fotogramma: camera già dietro l'auto e programmi grafici compilati, così la città non compare a pezzi
// (il WebGL compila in parallelo e intanto salta gli oggetti non pronti).
car.sync(1);
camera.position.copy(car.mesh.position);
chase(10);
await renderer.compileAsync(scene, camera);
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  const alpha = world.step(dt * fx.timeScale(), (h: number) => {
    car.step(readInput(), h);
    if (traffic.step(car.pose(), car.speed())) car.addBoost(15); // quasi-incidente
    if (!race.running()) trial.step(car.pose());
    if (!trial.running()) { const b = race.step(car.pose(), car.speed(), car.impact()); if (b) { car.addBoost(b); car.forgive(0.7); } } // takedown
    simTime += h;
  });
  car.sync(alpha);
  traffic.sync(alpha);
  const ev = pickEvent();
  if (ev !== shown) { shown = ev; minimap.setRoute((ev === race ? lungomare : anello).pts); }
  trial.frame(ev === trial ? ttHud : noHud, alpha);
  race.frame(ev === race ? ttHud : noHud, alpha);
  const dmg = car.damage();
  if (dmg.version !== dentVersion) {
    dentVersion = dmg.version; dentCar(car.mesh, dmg.zones);
    if (car.health() < lastHealth) {
      const k = Math.min(1, (lastHealth - car.health()) / 50);
      audio.crash(k);
      const d = dmg.zones.map((v, i) => v - lastZones[i]);
      fx.hit(d.indexOf(Math.max(...d)), k, car.mesh);
    }
    dmg.zones.forEach((v, i) => (lastZones[i] = v));
  }
  if (car.wrecked() && !wasWrecked) fx.wreck();
  wasWrecked = car.wrecked();
  lastHealth = car.health();
  const b = Math.round(car.boost());
  bvEl.textContent = String(b); bfill.style.width = `${b}%`; boostEl.classList.toggle('on', car.boosting());
  audio.update(car.speed(), readInput().gas, car.slip());
  const on = Math.ceil(car.health() / 12.5);
  if (on !== shownSegs) {
    shownSegs = on;
    hpEl.textContent = `${on}/8`;
    segs.forEach((s, i) => s.classList.toggle('off', i >= on));
    saluteEl.classList.toggle('low', on > 0 && on <= 2);
  }
  crashEl.classList.toggle('on', car.wrecked());
  chase(dt);
  fx.frame(dt, camera, car.mesh, car.wrecked());
  renderer.render(scene, camera);
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  const kmh = Math.round(Math.abs(car.speed()) * 3.6);
  speedEl.textContent = String(kmh);
  const pct = Math.min(100, (kmh / ARC_MAX) * 100);
  arcEl.style.strokeDashoffset = String(100 - pct);
  tipEl.style.strokeDasharray = `0 ${Math.max(0, pct - 3)} 3 200`; // ultimi 3 punti dell'arco
  startup ||= `${(performance.now() / 1000).toFixed(1)} s`;
  fpsEl.textContent = `${Math.round(fps)} fps · ${backend} · ${startup}`;
});

document.getElementById('gyro')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  btn.textContent = (await enableGyro()) ? t.gyroOn : t.gyroNo;
  btn.disabled = true;
  // L'esito resta 1,5 s, poi il pulsante esce di scena: in gara lo schermo resta libero.
  setTimeout(() => { btn.classList.add('out'); btn.addEventListener('transitionend', () => btn.remove(), { once: true }); }, 1500);
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

// Aggancio per i test automatici (Playwright).
Object.assign(window, {
  __game: {
    ready: true,
    pos: () => car.mesh.position.toArray(),
    fwd: () => new THREE.Vector3(0, 0, 1).applyQuaternion(car.mesh.quaternion).toArray(),
    triangles: () => renderer.info.render.triangles,
    traffic: () => traffic.positions(),
    simTime: () => simTime, // secondi simulati: i test non dipendono dagli fps
  },
});
