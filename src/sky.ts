// Cielo, sole e atmosfera siciliana (ticket 15 + 3 modalità: pomeriggio, tramonto sulle Egadi, sera dopo la pioggia):
// SkyMesh fisico filtrato in PMREM per riflessi veri su carrozzeria, vetri, mare e asfalto bagnato; una sola foschia
// condivisa (hazeColor uniform) tra città e monte Erice.
import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { uniform } from 'three/tsl';
import { wetness } from './ground';
import { nightMix } from './facades';

export type MoodId = 'day' | 'sunset' | 'night';
export const MOODS: MoodId[] = ['day', 'sunset', 'night'];
export const HAZE = '#c3cfd4';
/** Uniform condiviso con terrain.ts così la foschia del monte segue subito l'atmosfera scelta. */
export const hazeColor = uniform(new THREE.Color(HAZE));

type Preset = {
  elev: number; azim: number; turb: number; ray: number; mie: number; mieG: number; clouds: number;
  sunCol: string; sunInt: number; envInt: number; haze: string; fogNear: number; fogFar: number;
  wet: number; night: number; hemiSky: string; hemiGnd: string; hemiInt: number;
};

const PRESETS: Record<MoodId, Preset> = {
  // Tardo pomeriggio di Trapani (ticket 15): sole a 26° verso le Egadi, luce calda e ombre lunghe.
  day: {
    elev: 26, azim: -66, turb: 4.5, ray: 1.5, mie: 0.006, mieG: 0.85, clouds: 0.25,
    sunCol: '#ffd9ad', sunInt: 2.7, envInt: 0.42, haze: HAZE, fogNear: 300, fogFar: 1800,
    wet: 0, night: 0, hemiSky: '#bcd8f0', hemiGnd: '#8a7e68', hemiInt: 0.12,
  },
  // Tramonto dorato sulle Egadi: sole bassissimo, cielo ambra-viola, prime finestre accese, leggero velo umido costiero.
  sunset: {
    elev: 6.5, azim: -76, turb: 9.0, ray: 2.8, mie: 0.018, mieG: 0.88, clouds: 0.35,
    sunCol: '#ff964a', sunInt: 2.35, envInt: 0.50, haze: '#cfa08e', fogNear: 260, fogFar: 1700,
    wet: 0.28, night: 0.48, hemiSky: '#e8a484', hemiGnd: '#5c4b44', hemiInt: 0.24,
  },
  // Sera dopo la pioggia (ora blu): cielo crepuscolare profondo, asfalto bagnato a specchio, finestre e lampioni accesi.
  night: {
    elev: -2.2, azim: -82, turb: 6.0, ray: 3.4, mie: 0.012, mieG: 0.82, clouds: 0.42,
    sunCol: '#84a8de', sunInt: 0.95, envInt: 0.62, haze: '#243044', fogNear: 180, fogFar: 1350,
    wet: 1.0, night: 1.0, hemiSky: '#3b5278', hemiGnd: '#2b241d', hemiInt: 0.42,
  },
};

export function setupSky(renderer: THREE.WebGPURenderer, scene: THREE.Scene) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const sky = new SkyMesh();
  sky.scale.setScalar(4000);
  sky.renderOrder = -2; // prima dei fondali (backdrop.ts), che non scrivono profondità

  const sunDir = new THREE.Vector3();
  const fog = new THREE.Fog(HAZE, 300, 1800);
  scene.fog = fog;

  const sun = new THREE.DirectionalLight('#ffd9ad', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
  const hemi = new THREE.HemisphereLight('#bcd8f0', '#8a7e68', 0.12);
  scene.add(sky, sun, sun.target, hemi);

  let envRT: THREE.RenderTarget | null = null;
  let currentMood: MoodId = 'day';
  const lastPos = new THREE.Vector3();

  function setMood(id: MoodId) {
    currentMood = id;
    const p = PRESETS[id];
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - p.elev), THREE.MathUtils.degToRad(p.azim));
    sky.turbidity.value = p.turb;
    sky.rayleigh.value = p.ray;
    sky.mieCoefficient.value = p.mie;
    sky.mieDirectionalG.value = p.mieG;
    sky.cloudCoverage.value = p.clouds;
    sky.sunPosition.value.copy(sunDir);

    // Rigenera la mappa d'ambiente PMREM dal cielo attuale (riflessi coerenti su auto, mare e pozzanghere).
    const envScene = new THREE.Scene();
    const prevParent = sky.parent;
    const prevPos = sky.position.clone();
    sky.position.set(0, 0, 0);
    envScene.add(sky);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const nextRT = pmrem.fromScene(envScene, 0.02);
    if (envRT) envRT.dispose();
    envRT = nextRT;
    scene.environment = nextRT.texture;
    scene.environmentIntensity = p.envInt;
    pmrem.dispose();
    sky.position.copy(prevPos);
    if (prevParent) prevParent.add(sky); else scene.add(sky);

    sun.color.set(p.sunCol);
    sun.intensity = p.sunInt;
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGnd);
    hemi.intensity = p.hemiInt;
    fog.color.set(p.haze);
    fog.near = p.fogNear;
    fog.far = p.fogFar;
    hazeColor.value.set(p.haze);
    wetness.value = p.wet;
    nightMix.value = p.night;

    // Aggiorna subito la posizione del sole per evitare ombre da sotto l'orizzonte di notte (luna/crepuscolo alto).
    follow(lastPos);
  }

  function follow(p: THREE.Vector3) {
    lastPos.copy(p);
    sky.position.copy(p);
    // Di notte la luce direzionale lunare arriva dall'alto (elevazione minima 22°), mai da sotto terra.
    const lx = sunDir.x, ly = Math.max(0.38, sunDir.y), lz = sunDir.z, l = Math.hypot(lx, ly, lz) || 1;
    sun.position.set(p.x + (lx / l) * 150, p.y + (ly / l) * 150, p.z + (lz / l) * 150);
    sun.target.position.copy(p);
  }

  setMood('day');
  return {
    sun,
    /** Aggiorna risoluzione e raggio della mappa d'ombra dal preset grafico attivo (graphics.ts). */
    setShadow(size: number, range: number) {
      sun.shadow.mapSize.set(size, size);
      Object.assign(sun.shadow.camera, { left: -range, right: range, top: range, bottom: -range });
      sun.shadow.camera.updateProjectionMatrix();
    },
    follow,
    setMood,
    mood: () => currentMood,
    night: () => PRESETS[currentMood].night,
  };
}
