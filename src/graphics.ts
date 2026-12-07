// Preset grafici scalabili (ticket 04 + ticket 27): un solo codice di rendering per WebGPU e WebGL2,
// con livelli Basso / Medio / Alto / Ultra (+ Auto) che modulano risoluzione, ombre, foschia e distanza di culling.
// Il livello Ultra è pronto per l'APK HD (Fase 2–3) e per i PC più potenti.
import * as THREE from 'three/webgpu';
import { ASSET_TIER, storage } from './platform';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type QualityChoice = 'auto' | QualityLevel;

export type QualityConfig = {
  level: QualityLevel;
  maxPixelRatio: number;
  shadowSize: number;
  shadowRange: number;
  fogNear: number;
  fogFar: number;
  cullScale: number;
  cameraFar: number;
};

export const QUALITY_ORDER: readonly QualityChoice[] = ['auto', 'low', 'medium', 'high', 'ultra'];

export const PRESETS: Record<QualityLevel, QualityConfig> = {
  low: { level: 'low', maxPixelRatio: 1.0, shadowSize: 512, shadowRange: 40, fogNear: 260, fogFar: 1450, cullScale: 0.8, cameraFar: 2200 },
  medium: { level: 'medium', maxPixelRatio: 1.25, shadowSize: 1024, shadowRange: 60, fogNear: 300, fogFar: 1800, cullScale: 1.0, cameraFar: 2500 },
  high: { level: 'high', maxPixelRatio: 1.5, shadowSize: 2048, shadowRange: 75, fogNear: 340, fogFar: 2100, cullScale: 1.2, cameraFar: 2800 },
  ultra: { level: 'ultra', maxPixelRatio: 2.0, shadowSize: 2048, shadowRange: 95, fogNear: 400, fogFar: 2500, cullScale: 1.45, cameraFar: 3200 },
};

const KEY = 'inzaiamo.quality';

/** Cella di culling di un BatchedMesh (city.ts cullCity): istanze `ids`, accese se il centro `c` è entro `r` dalla
 *  camera (r scalato da cullScale). Nei batch senza ombre (perObjectFrustumCulled = false) anche se la sfera (fc, br)
 *  tocca il campo visivo: three allora non rifà il culling di ogni istanza a ogni frame. */
export type CullCell = { bm: THREE.BatchedMesh; ids: number[]; c: THREE.Vector3; r: number; vis: boolean; fc: THREE.Vector3; br: number };

const SUB = 60;
/** Celle di culling per le istanze `ids` (posizioni `xyz`, piatto) di una cella di distanza di centro `c`. Senza ombre la
 *  cella si divide in sottocelle da 60 m per il frustum (`pad`: ingombro dell'oggetto), con la distanza sempre misurata
 *  dal centro della cella grande: si accende e si spegne in lontananza esattamente come prima. */
export function cullCells(bm: THREE.BatchedMesh, c: THREE.Vector3, r: number, ids: number[], xyz: number[], pad: number): CullCell[] {
  if (bm.perObjectFrustumCulled) return [{ bm, ids, c, r, vis: true, fc: c, br: 0 }];
  const subs = new Map<number, { ids: number[]; xyz: number[] }>();
  ids.forEach((id, i) => {
    const k = (Math.floor(xyz[i * 3] / SUB) + 4096) * 8192 + Math.floor(xyz[i * 3 + 2] / SUB) + 4096;
    let s = subs.get(k);
    if (!s) subs.set(k, (s = { ids: [], xyz: [] }));
    s.ids.push(id); s.xyz.push(xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]);
  });
  return [...subs.values()].map((s) => {
    const fc = new THREE.Vector3();
    for (let i = 0; i < s.xyz.length; i += 3) fc.x += s.xyz[i], fc.y += s.xyz[i + 1], fc.z += s.xyz[i + 2];
    fc.divideScalar(s.ids.length);
    let br = 0;
    for (let i = 0; i < s.xyz.length; i += 3) br = Math.max(br, Math.hypot(s.xyz[i] - fc.x, s.xyz[i + 1] - fc.y, s.xyz[i + 2] - fc.z));
    return { bm, ids: s.ids, c, r, vis: true, fc, br: br + pad };
  });
}

type MergedDraws = {
  _updateDrawParameters(camera: THREE.Camera, geometry: THREE.BufferGeometry, material: THREE.Material, drawFormat?: string): void;
  _mergedDrawStarts: Int32Array; _mergedDrawCounts: Int32Array; _mergedDrawInstanceCounts: Int32Array; _mergedDrawCount: number;
  _multiDrawBytesPerElement: number; _indirectTexture: THREE.DataTexture;
};
/** BatchedMesh a riquadri (una istanza per geometria, matrice identità, senza colori per istanza): su WebGPU three disegna
 *  ogni riquadro visibile con una chiamata, anche quando i riquadri sono contigui nel buffer. Qui le chiamate contigue
 *  diventano una sola (stessi vertici, stessa istanza identità: stessa immagine). Il culling per riquadro resta quello di
 *  prima, anche nella mappa d'ombra; su WebGL2 c'è già il multi-draw e non si tocca nulla. Inserire i riquadri per righe
 *  (z, poi x): quelli visibili sono contigui più spesso.
 *  ponytail: avvolge _updateDrawParameters e riscrive i campi interni di BatchedMesh di three r187 (_mergedDraw*,
 *  _indirectTexture); a ogni aggiornamento di three ricontrollare BatchedMesh, Batch.js (OnObjectUpdate) e il ramo
 *  isBatchedMesh di WebGPUBackend._draw. */
export function mergeContiguousCells(bm: THREE.BatchedMesh): THREE.BatchedMesh {
  const b = bm as unknown as MergedDraws, update = b._updateDrawParameters;
  b._updateDrawParameters = function (camera, geometry, material, drawFormat) {
    update.call(this, camera, geometry, material, drawFormat);
    if (drawFormat !== 'merged') return; // WebGL2: multi-draw
    const starts = b._mergedDrawStarts, counts = b._mergedDrawCounts, inst = b._mergedDrawInstanceCounts;
    const ids = b._indirectTexture.image.data as Uint32Array, bpe = b._multiDrawBytesPerElement;
    let n = 0;
    for (let i = 0; i < b._mergedDrawCount; i++) {
      if (inst[i] !== 1) return; // non è un batch a riquadri: si lascia com'è
      if (n > 0 && starts[n - 1] + counts[n - 1] * bpe === starts[i]) { counts[n - 1] += counts[i]; continue; }
      starts[n] = starts[i]; counts[n] = counts[i]; ids[n] = ids[i]; n++; // firstInstance della chiamata n = n
    }
    b._mergedDrawCount = n; // se three non ha ricalcolato (nulla è cambiato) la lista è già unita e qui non cambia
  };
  return bm;
}

/** Risoluzione dinamica (ticket 04, fatta nel 31): ogni secondo guarda gli fps; se per 2 secondi di fila stanno sotto 50
 *  e la CPU non è il limite (JS del frame < 70% del frame), scala i pixel del 15% fino al 60% del preset. Risale
 *  dell'8% dopo 3 secondi sopra 57 fps, o se il limite è la CPU (meno pixel non servirebbero).
 *  ponytail: misura gli fps, non il tempo GPU (i timestamp query non ci sono su tutti i telefoni). */
export function createDynamicResolution(renderer: THREE.WebGPURenderer, maxRatio: () => number) {
  let scale = 1, frames = 0, time = 0, cpu = 0, good = 0, bad = 0;
  const apply = () => { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxRatio()) * scale); renderer.setSize(innerWidth, innerHeight); };
  return {
    scale: () => scale,
    /** Nuovo preset o finestra ridimensionata: si riparte dalla risoluzione piena. */
    reset() { scale = 1; frames = time = cpu = good = bad = 0; apply(); },
    /** A fine frame: durata del frame e ms di JS spesi nel frame. */
    frame(dt: number, cpuMs: number) {
      frames++; time += dt; cpu += cpuMs;
      if (time < 1) return;
      const fps = frames / time, cpuShare = cpu / frames / (1000 / fps);
      frames = time = cpu = 0;
      const gpuBound = fps < 50 && cpuShare < 0.7;
      bad = gpuBound ? bad + 1 : 0;
      good = !gpuBound && (fps > 57 || cpuShare >= 0.85) ? good + 1 : 0;
      if (bad >= 2 && scale > 0.6) { scale = Math.max(0.6, scale * 0.85); bad = 0; apply(); }
      else if (good >= 3 && scale < 1) { scale = Math.min(1, scale * 1.08); good = 0; apply(); }
    },
  };
}

export function isWebGPU(renderer: THREE.WebGPURenderer): boolean {
  return Boolean((renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend?.isWebGPUBackend);
}

/** Default prudente (ticket 04): su mobile WebGL2 parte da Basso, WebGPU da Medio; l'APK HD sale di un gradino. */
export function detectQuality(renderer: THREE.WebGPURenderer): QualityLevel {
  const webgpu = isWebGPU(renderer);
  const mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (ASSET_TIER === 'hd') return webgpu ? (mobile ? 'high' : 'ultra') : 'medium';
  if (mobile) return webgpu ? 'medium' : 'low';
  return webgpu ? 'high' : 'medium';
}

export function loadQualityChoice(): QualityChoice {
  const saved = storage.get(KEY);
  return saved && (QUALITY_ORDER as readonly string[]).includes(saved) ? (saved as QualityChoice) : 'auto';
}

export function saveQualityChoice(choice: QualityChoice): void {
  storage.set(KEY, choice);
}

export function nextQualityChoice(current: QualityChoice): QualityChoice {
  return QUALITY_ORDER[(QUALITY_ORDER.indexOf(current) + 1) % QUALITY_ORDER.length];
}

export function resolveQuality(choice: QualityChoice, renderer: THREE.WebGPURenderer): QualityConfig {
  return PRESETS[choice === 'auto' ? detectQuality(renderer) : choice];
}

export function applyQuality(
  cfg: QualityConfig,
  target: {
    renderer: THREE.WebGPURenderer;
    sky: { setShadow: (size: number, range: number) => void };
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
  },
): QualityConfig {
  target.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cfg.maxPixelRatio));
  target.renderer.setSize(innerWidth, innerHeight);
  target.sky.setShadow(cfg.shadowSize, cfg.shadowRange);
  if (target.scene.fog instanceof THREE.Fog) {
    target.scene.fog.near = cfg.fogNear;
    target.scene.fog.far = cfg.fogFar;
  }
  if (target.camera.far !== cfg.cameraFar) {
    target.camera.far = cfg.cameraFar;
    target.camera.updateProjectionMatrix();
  }
  return cfg;
}
