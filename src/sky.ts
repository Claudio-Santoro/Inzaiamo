// Cielo, sole e luce ambientale: un cielo fisico (SkyMesh) fa da sfondo e, filtrato una volta in una mappa
// d'ambiente (PMREM), dà a carrozzeria, vetri e mare i riflessi del cielo vero. La foschia ha il colore dell'orizzonte.
import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';

// Pomeriggio di Trapani: sole alto a sud-ovest (in gioco -z è nord, +x è est).
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(-130));
const HAZE = '#b7cddd';

export function setupSky(renderer: THREE.WebGPURenderer, scene: THREE.Scene) {
  const sky = new SkyMesh();
  sky.scale.setScalar(4000);
  sky.renderOrder = -2; // prima dei fondali (backdrop.ts), che non scrivono profondità
  sky.turbidity.value = 3;
  sky.rayleigh.value = 1.2;
  sky.mieCoefficient.value = 0.004;
  sky.mieDirectionalG.value = 0.85;
  sky.cloudCoverage.value = 0.25;
  sky.sunPosition.value.copy(SUN_DIR);

  // Mappa d'ambiente calcolata una volta sola dal cielo (le nuvole che scorrono non servono nei riflessi).
  const envScene = new THREE.Scene();
  envScene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();
  scene.add(sky);

  scene.fog = new THREE.Fog(HAZE, 300, 1800);

  const sun = new THREE.DirectionalLight('#fff0d8', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
  scene.add(sun, sun.target);

  return {
    sun,
    /** Il sole (e la sua mappa d'ombra) segue l'auto, sempre dalla stessa direzione; il cielo (un cubo di 4 km) le sta
     *  centrato attorno, se no salendo a Erice se ne esce. */
    follow(p: THREE.Vector3) {
      sky.position.copy(p);
      sun.position.copy(p).addScaledVector(SUN_DIR, 150);
      sun.target.position.copy(p);
    },
  };
}
