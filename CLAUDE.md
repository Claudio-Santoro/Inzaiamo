# Inzaiamo: istruzioni per Claude

Rispondi in italiano. Prodotto e vincoli in `PRODUCT.md`; brief originale in `PROMPT.md`.

## Decisioni fisse
- Three.js (`three/webgpu`, fallback WebGL2 automatico) + Jolt Physics (`jolt-physics/wasm-compat`) + Vite + TS. Niente Unity/Unreal/Godot.
- Fisica a passo fisso 60 Hz con rendering interpolato (base per il multiplayer): non legare la logica al frame.
- L'auto vive in `src/car.ts`: veicolo del kit `jolt-driving` (copiato invariato in `src/physics/`) + aiuti arcade (`ASSIST`).
  La guida è tarata su misure (ticket 01 e 31: sterzata, spinta, frenata, derapata): se si cambia `TUNE`/`ASSIST`, rimisurare con `node scripts/guida.mjs` (serve `npm run dev`).
- Jolt: ogni oggetto WASM temporaneo va distrutto (`Jolt.destroy`), vedi le insidie nella skill `jolt-driving`.
- Mobile-first: ogni aggiunta va misurata su telefono medio (fps nell'HUD, `threejs-performance`).
- Strategia APK HD (ticket 27, piano completo in `docs/apk-hd-plan.md`): prima si completa il gioco su browser/PWA, poi si impacchetta l'APK Android HD con Capacitor sulla **stessa codebase** (build `npm run build:hd` con `VITE_ASSET_TIER=hd`). Usare sempre `storage`, `haptic`, `onAppPause` e `assetUrl` da `src/platform.ts` (mai `localStorage` diretto), scalare la grafica tramite `src/graphics.ts` (WebGPU + WebGL2) e tenere i sorgenti HD in `assets/master/`.
- Città da OpenStreetMap (ODbL, attribuzione sempre visibile). Vietati Google 3D Tiles e marchi di auto reali senza licenza.
- Testi sempre IT + EN (`src/i18n.ts`); nessuna informazione affidata solo al colore; comandi rimappabili.
- Hosting Cloudflare (`wrangler.toml`, solo asset). Deploy e commit solo su richiesta.

## Lavoro
- Le decisioni aperte stanno nella mappa wayfinder `.scratch/inzaiamo-v1/map.md` (tracker locale: `docs/agents/issue-tracker.md`). Un ticket per sessione.
- Prima di dire "fatto": `npm test` (smoke test Playwright con i suoi browser: `npx playwright install chromium firefox webkit`; `CHROME=<percorso>` per un altro Chromium).
- UI e HUD: skill `impeccable`, con il sistema in `DESIGN.md` (ticket 08: lo standard del genere, un colore per città).
