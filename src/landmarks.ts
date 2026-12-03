// Landmark modellati in Blender (ticket 18): GLB con colori nei vertici, un materiale ciascuno, coordinate del modello
// già orientate come il gioco (x est, z sud) e centrate sull'impronta OSM. Solo grafica: le collisioni restano
// quelle dell'edificio OSM in city.ts, così la fisica non cambia.
// ponytail: un GLTFLoader senza meshopt/Draco; i modelli sono piccoli (10 KB gzip). Aggiungerli quando un landmark supera ~200 KB.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import lignyUrl from './models/ligny.glb?url';

/** Centri delle impronte OSM sostituite (metri di gioco). */
export const LANDMARKS = [{ url: lignyUrl, x: -2460.3, z: -34.78 }];

export function addLandmarks(scene: THREE.Scene) {
  const loader = new GLTFLoader();
  for (const l of LANDMARKS) loader.load(l.url, (g) => {
    g.scene.position.set(l.x, 0, l.z);
    g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
    scene.add(g.scene);
  });
}
