import * as THREE from 'three/webgpu';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildCity, type CityData } from './city';
import { createCar } from './car';
import { readInput, enableGyro } from './input';
import { t } from './i18n';

const STEP = 1 / 60; // fisica a passo fisso: stessa simulazione su ogni dispositivo (base per il multiplayer)

await RAPIER.init();
// WebGPU dove c'è, altrimenti three passa da solo a WebGL2.
const renderer = new THREE.WebGPURenderer({ antialias: true });
await renderer.init();
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // mobile-first: oltre 1.5 il costo cresce più della resa
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.getElementById('game')!.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9cc3e0');
scene.fog = new THREE.Fog('#9cc3e0', 150, 650);
scene.add(new THREE.HemisphereLight('#cfe6ff', '#8a7a5c', 1.4));
const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 });
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 1500);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = STEP;
const data: CityData = await (await fetch('/data/fardella.json')).json();
const car = createCar(world, RAPIER, scene, buildCity(data, scene, world, RAPIER));

// Camera d'inseguimento: segue solo l'imbardata (niente mal di mare), FOV che si apre con la velocità.
const back = new THREE.Vector3(), look = new THREE.Vector3(), fwd = new THREE.Vector3();
function chase(dt: number) {
  fwd.set(1, 0, 0).applyQuaternion(car.mesh.quaternion).setY(0).normalize();
  back.copy(car.mesh.position).addScaledVector(fwd, -7.5).setY(car.mesh.position.y + 2.8);
  camera.position.lerp(back, 1 - Math.exp(-dt * 6));
  look.copy(car.mesh.position).addScaledVector(fwd, 4).setY(car.mesh.position.y + 1);
  camera.lookAt(look);
  camera.fov = THREE.MathUtils.lerp(camera.fov, 62 + Math.min(Math.abs(car.speed()), 60) * 0.35, 1 - Math.exp(-dt * 3));
  camera.updateProjectionMatrix();
  sun.position.copy(car.mesh.position).add({ x: 40, y: 80, z: 25 } as THREE.Vector3);
  sun.target.position.copy(car.mesh.position);
}

const speedEl = document.getElementById('speed')!, fpsEl = document.getElementById('fps')!;
let acc = 0, last = performance.now(), fps = 60;
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  for (acc += dt; acc >= STEP; acc -= STEP) {
    car.step(readInput(), STEP);
    world.step();
    car.afterStep();
  }
  car.sync(acc / STEP);
  chase(dt);
  renderer.render(scene, camera);
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  speedEl.textContent = String(Math.round(Math.abs(car.speed()) * 3.6));
  fpsEl.textContent = `${Math.round(fps)} fps`;
});

document.getElementById('gyro')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  btn.textContent = (await enableGyro()) ? t.gyroOn : t.gyroNo;
  btn.disabled = true;
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

// Aggancio per i test automatici (Playwright).
Object.assign(window, {
  __game: {
    ready: true,
    pos: () => car.mesh.position.toArray(),
    fwd: () => new THREE.Vector3(1, 0, 0).applyQuaternion(car.mesh.quaternion).toArray(),
    triangles: () => renderer.info.render.triangles,
  },
});
