// Confine con la piattaforma (ticket 27 — Opzione A, Fase 1): isola storage, vibrazione, ciclo di vita,
// Service Worker e risoluzione degli asset per tier (`web` vs `hd`), così il gioco resta su una sola codebase
// quando si impacchetta l'APK HD con Capacitor (Fase 3) senza toccare gameplay, fisica o UI.

export type AssetTier = 'web' | 'hd';

type CapBridge = {
  isNativePlatform?: () => boolean;
  Plugins?: {
    Haptics?: {
      impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
      vibrate?: (opts: { duration: number }) => Promise<void>;
    };
  };
};

const cap = (): CapBridge | undefined => (globalThis as { Capacitor?: CapBridge }).Capacitor;

/** True quando l'app gira dentro un contenitore nativo (Capacitor APK). */
export const isNative = cap()?.isNativePlatform?.() === true;

/** Profilo asset scelto a build-time (`VITE_ASSET_TIER=hd` per l'APK HD, default `web`). */
export const ASSET_TIER: AssetTier =
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ASSET_TIER === 'hd' ? 'hd' : 'web';

/** Storage persistente unico: gestisce modalità privata / quota piena e farà da ponte a Capacitor Preferences. */
export const storage = {
  get(key: string): string | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      /* modalità privata o spazio esaurito */
    }
  },
  remove(key: string): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {
      /* modalità privata */
    }
  },
};

export type HapticKind = 'crash' | 'pole' | 'wreck' | 'boost' | 'ui';

/** Feedback tattile su urti, pali, schianti e boost. Usa Capacitor Haptics su APK e `navigator.vibrate` su browser mobile. */
export function haptic(kind: HapticKind, intensity = 1): void {
  const k = Math.max(0, Math.min(1, intensity));
  const nativeHaptics = cap()?.Plugins?.Haptics;
  if (nativeHaptics) {
    if (kind === 'wreck') void nativeHaptics.vibrate?.({ duration: 140 });
    else if (kind === 'crash') void nativeHaptics.impact?.({ style: k > 0.55 ? 'HEAVY' : 'MEDIUM' });
    else void nativeHaptics.impact?.({ style: kind === 'boost' ? 'MEDIUM' : 'LIGHT' });
    return;
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches) return;
  const pattern: Record<HapticKind, number | number[]> = {
    ui: 10,
    pole: 18,
    boost: [15, 25, 30],
    crash: Math.round(20 + k * 55),
    wreck: [70, 40, 110],
  };
  try { navigator.vibrate(pattern[kind]); } catch { /* bloccato dal browser prima del primo gesto */ }
}

/** Notifica quando il gioco va in background (cambio scheda, chiusura schermo o app Android ridotta a icona). */
export function onAppPause(cb: () => void): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
  const onVis = () => { if (document.hidden) cb(); };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', cb);
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pagehide', cb);
  };
}

/** Risolve l'URL di un asset in base al tier di build (`web` vs `hd`), con fallback automatico alla variante web. */
export function assetUrl(webUrl: string, hdUrl?: string): string {
  return ASSET_TIER === 'hd' && hdUrl ? hdUrl : webUrl;
}

/** Registra il Service Worker solo su PWA web in produzione (mai dentro l'APK nativo dove gli asset sono già locali). */
export function registerServiceWorker(url = '/sw.js'): void {
  if (!isNative && import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register(url);
  }
}
