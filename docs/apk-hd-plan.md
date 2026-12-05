# Piano APK HD (Opzione A — Capacitor + Dual-Tier)

Decisione presa il 2026-12-05 (ticket wayfinder `.scratch/inzaiamo-v1/issues/27-apk-hd-capacitor.md`).

## Scelta architetturale

Si sviluppa prima la versione completa su **browser / PWA** per mantenere velocità di iterazione, test automatici Playwright e condivisione istantanea via link. Una volta completo il gioco, si pubblica una **versione APK Android migliorata (HD)** tramite **Capacitor**, usando la **stessa codebase** (Three.js `three/webgpu` con fallback WebGL2 + Jolt Physics WASM + Vite + TS).

### Perché Opzione A (Capacitor + Asset Pack HD) e non un engine nativo
- **Il vero collo di bottiglia grafico del web oggi è il peso di download** (budget ≤ 800 KB / ≤ 5 s su 4G), non le draw call (già a 18–22 su WebGL2). L'APK sblocca 100–300 MB di asset locali offline: texture PBR KTX2 2K (albedo + normal + roughness + AO), auto e landmark Blender ad alta definizione, audio ricchi e tutte le città pronte offline.
- **Codebase unica**: zero riscrittura di guida (`src/car.ts`), città (`src/city.ts`), shader TSL, UI (`DESIGN.md`) e test.
- **Determinismo e cross-play Web ↔ APK**: mantiene lo stesso binario Jolt WASM (ticket 11) per il futuro multiplayer.
- **Esperienza nativa Android**: fullscreen immersivo, blocco landscape, `KeepAwake`, vibrazione/haptics reali, salvataggi persistenti, gestione tasto Indietro.

---

## Piano in 4 fasi

### Fase 1 — Fondamenta a prova di APK (implementata)
1. **Asset master separati** in `assets/master/` (`.blend`, texture PBR 2K/4K, audio WAV/FLAC, dati città). Mai sovrascrivere un master quando si comprime un asset per il browser; vedi `assets/master/README.md`.
2. **Layer piattaforma** in `src/platform.ts`:
   - `storage` centralizzato (usato al posto di `localStorage` diretto in `main.ts`, `timetrial.ts`, `audio.ts`, `graphics.ts`);
   - `haptic(kind, intensity)` su urti, pali, schianto, boost e UI (oggi `navigator.vibrate` su mobile, in Fase 3 ponte a `@capacitor/haptics`);
   - `onAppPause(cb)` per azzerare i comandi touch e mettere in pausa quando si cambia scheda/app;
   - `isNative`, `ASSET_TIER` (`'web' | 'hd'` via `VITE_ASSET_TIER`), `assetUrl(webUrl, hdUrl?)`, `registerServiceWorker()` (disattivo in nativo).
3. **Preset grafici scalabili** in `src/graphics.ts`:
   - Livelli `auto`, `low`, `medium`, `high`, `ultra` (risoluzione, shadow map, foschia, distanza di culling in `city.ts` e `camera.far`).
   - Fallback WebGL2 sempre supportato (default prudente `low` su mobile WebGL2, `medium` su mobile WebGPU, `high`/`ultra` su APK HD).
   - Selettore qualità bilingue IT + EN nel menu (`#opt-quality`), salvato in `storage`.
4. **Script di build HD**: `npm run build:hd` (`VITE_ASSET_TIER=hd`).

### Fase 2 — Pipeline asset Dual-Tier (`web` vs `apk-hd`)
- Script di export che generano dagli stessi master in `assets/master/`:
  - **Build `web`**: leggero per caricamento rapido su 4G;
  - **Build `hd`**: texture PBR KTX2/ASTC complete, GLB auto/landmark ad alta densità, audio motori/crash ad alta qualità, pacchetti città offline.
- Effetti scalabili sui preset `high` / `ultra` (bloom, LUT, riflessi, particelle extra).

### Fase 3 — Packaging APK con Capacitor
- Inizializzazione progetto Android (`android/`) con build `npm run build:hd`.
- Plugin nativi Capacitor: Haptics, ScreenOrientation (landscape lock), KeepAwake, StatusBar/immersive fullscreen, Preferences/Filesystem, App (tasto Indietro + `appStateChange`).
- Benchmark reali su smartphone medio (sessioni da 15 minuti per verificare FPS e thermal throttling) e taratura del preset `ultra`.
- Distribuzione APK diretto (e/o AAB + Play Asset Delivery se pubblicato su Play Store).

### Fase 4 — Eventuale bivio nativo (solo se necessario)
- Da valutare *solo* dopo il rilascio di browser + APK HD, se emergessero limiti strutturali della WebView non superabili. In quel caso l'unico candidato coerente sarebbe **Godot 4** (che integra Jolt Physics nativamente), riutilizzando tutti i master in `assets/master/`, i dati OSM/LiDAR, i circuiti e il design.

---

## Regole per ogni sessione futura (anche per Claude)
- **Storage**: usare sempre `storage` da `src/platform.ts`, mai `localStorage` diretto.
- **Asset**: tenere i sorgenti master in alta qualità in `assets/master/` e caricare varianti HD tramite `assetUrl(webUrl, hdUrl)`.
- **Grafica**: ogni nuovo effetto/shader/distanza deve rispettare `src/graphics.ts` e funzionare sia su WebGPU sia su WebGL2.
- **Feedback tattile**: agganciare nuovi eventi fisici importanti a `haptic()` in `src/platform.ts`.
