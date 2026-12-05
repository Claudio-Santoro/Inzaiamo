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
