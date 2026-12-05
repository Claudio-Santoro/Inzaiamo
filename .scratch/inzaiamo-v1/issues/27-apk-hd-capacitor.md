# 27 — Versione APK HD via Capacitor (piano Dual-Tier)

Type: task
Status: claimed
Doc: `docs/apk-hd-plan.md`

## Decisione

Si mantiene **una sola codebase** (Three.js `three/webgpu` con fallback WebGL2 + Jolt Physics WASM + Vite + TS).
L'obiettivo è completare prima il gioco velocemente su browser/PWA, e poi distribuire un **APK Android HD** via Capacitor con asset ad alta qualità locali e integrazioni native — senza riscrivere il gioco su un altro engine (evitando doppia manutenzione e mantenendo il determinismo Jolt per il multiplayer Web ↔ APK).

## Piano in 4 fasi

### Fase 1 — Fondamenta a prova di APK (completata, `npm test` 5/5)
- Convenzione asset master HD in `assets/master/` (sorgenti `.blend`, texture PBR 2K/4K, audio WAV separati dagli asset compressi web).
- Layer piattaforma `src/platform.ts`: `storage` centralizzato, `haptic()`, `onAppPause()`, rilevamento `isNative` + `ASSET_TIER` (`web` / `hd`), helper `assetUrl()`, Service Worker disattivato automaticamente in nativo.
- Sistema preset grafici scalabile `src/graphics.ts` (`auto` / `low` / `medium` / `high` / `ultra`) con selettore nel menu IT+EN e compatibilità piena WebGPU + WebGL2.

### Fase 2 — Pipeline asset Dual-Tier (`web` vs `apk-hd`)
- Script di export che producono due pacchetti dagli stessi master in `assets/master/`:
  - `web`: leggero per caricamento ≤ 5 s su 4G;
  - `hd`: texture PBR KTX2/ASTC (albedo + normal + roughness + AO), GLB auto/landmark ad alta definizione, audio motori/crash completi, città extra offline.
- Post-processing e shader scalabili per i preset `high`/`ultra` (bloom, LUT, riflessi, particelle).

### Fase 3 — Packaging APK con Capacitor
- Progetto Android Capacitor (`android/`) che usa il build `VITE_ASSET_TIER=hd`.
- Plugin nativi: Haptics, ScreenOrientation (landscape lock), KeepAwake, StatusBar/immersive fullscreen, Preferences/Filesystem per salvataggi, tasto Indietro Android.
- Benchmark prolungati (15 min) su smartphone medio reale per misurare FPS e thermal throttling.

### Fase 4 — Bivio futuro (opzionale)
- Solo se dopo il rilascio dell'APK HD emergessero limiti strutturali della WebView non superabili (es. traffico/deformazioni pesanti), valutare porting verso Godot 4 (Jolt nativo) riutilizzando tutti gli asset master, i dati OSM/LiDAR e il design.
