# Prompt — Rilettura repo, ottimizzazione preset Ultra e Milestone 4 (vegetazione)

Bentornato. Ho chiuso i ticket aperti, ne ho scritti di nuovi e ho rifatto il piano dell'APK con Antigravity CLI. Lavora in tre fasi, **fermandoti per una mia conferma alla fine di ciascuna**. Rispondi in italiano, segui `CLAUDE.md`.

### Fase 1 — Rilettura completa e analisi del codice
1. Rileggi **tutta** la repo, senza dare per buono quello che ricordi dalle sessioni passate: `CLAUDE.md`, `PRODUCT.md`, `DESIGN.md`, `docs/apk-hd-plan.md` (piano APK aggiornato), la mappa `.scratch/inzaiamo-v1/map.md` e i ticket in `.scratch/inzaiamo-v1/issues/` (cerca quelli nuovi o modificati), poi tutti i sorgenti in `src/` (~9k righe, i più grandi sono `urbanProps.ts`, `signage.ts`, `city.ts`, `streets.ts`, `roadnet.ts`, `carModel.ts`, `vegetation.ts`) e `scripts/`.
2. Consegnami un'**analisi del codice** breve e concreta: architettura attuale, codice morto o duplicato, rischi (oggetti Jolt non distrutti, `localStorage` diretto, testi senza IT+EN, logica legata al frame invece che al passo fisso 60 Hz) e i punti caldi di prestazioni trovati. Ogni punto con `file:riga`.
3. Dimmi se i nuovi ticket o il nuovo piano APK cambiano qualcosa di quello che segue.

### Fase 2 — Ottimizzazione del preset Ultra (oggi 30–40 fps)
**Obiettivo:** Ultra stabile verso i 60 fps sulla stessa macchina, **senza ridurre la qualità grafica**.
- **Vietato** come "ottimizzazione": abbassare i valori di `PRESETS.ultra` in `src/graphics.ts` (`maxPixelRatio 2.0`, `shadowSize 2048`, `shadowRange 95`, `cullScale 1.45`, `fogFar`, `cameraFar`), togliere dettagli, ridurre densità/LOD, accorciare le distanze di vista o spegnere effetti. Le scene devono restare identiche negli scatti a confronto.
- **Misura prima di toccare**: fps dall'HUD (`#fps`), `renderer.info` (draw call, triangoli) e profilo CPU/GPU con l'harness in `tmp-vista/` (`prof.mjs`, `tri.mjs`, `heap.mjs`), sui punti fissi di `tmp-vista/citta-shot.mjs` (Fardella, centro, lungomare, porto, SP31, Erice), di giorno e in `Sera bagnata`. Stabilisci se il collo di bottiglia è CPU o GPU, poi intervieni solo dove misuri il costo.
- Piste da verificare (non da applicare alla cieca): allocazioni per frame nel loop di `src/main.ts` e nei moduli aggiornati ogni frame (GC); aggiornamenti di matrici/istanze di `BatchedMesh` e `InstancedMesh` ricalcolati anche quando non cambia nulla (`matrixAutoUpdate`, `needsUpdate` a ogni frame); culling per cella eseguito ogni frame invece che al cambio di cella; ombre: oggetti statici o lontani che proiettano ombra senza vedersi, shadow map ridisegnata anche se sole e oggetti fermi; costo dei nodi TSL nei materiali di facciate, terreno e mare (calcoli ripetuti per pixel che possono passare al vertice o in una texture già cotta); overdraw di vegetazione/impostor e trasparenze; materiali duplicati che spezzano i batch; lavoro fisico o di traffico fuori dal passo fisso.
- Per ogni intervento: fps prima/dopo per punto fisso, draw call e triangoli invariati o minori, scatti `tmp-vista/citta-realistica/perf/` identici a `m3/`.
- La guida e la fisica non si toccano: `npm run determinismo` deve restare **identico al bit** (`0f7bd86d20c3c653`).

### Fase 3 — Milestone 4 della città realistica
Leggi `docs/prompt-citta-realistica.md` (**sezione 6**, poi le sezioni 3–5 per i vincoli) e procedi con la **Milestone 4 — Vegetazione realistica urbana e montana**, partendo da quanto già pronto nei dati (`greens`, `treeKinds` in `public/data/fardella.json`). Le ottimizzazioni della Fase 2 valgono anche qui: la nuova vegetazione deve tenere i fps raggiunti su Ultra, scalare con `cullScale` e restare solo grafica (collider dei tronchi OSM in `city.ts` invariati).

### Vincoli comuni
- Mobile-first: controlla anche il preset `low` su WebGL2 (fps HUD), non deve peggiorare.
- Draw call ≤ 100 su WebGPU (~22–33 su WebGL2), ≤ 30k triangoli per riquadro edifici.
- `storage`/`haptic`/`onAppPause`/`assetUrl` da `src/platform.ts`; grafica scalata solo tramite `src/graphics.ts`; testi IT + EN in `src/i18n.ts`.
- Oggetti WASM temporanei di Jolt sempre distrutti (`Jolt.destroy`).
- Niente commit né deploy senza mia conferma.

### Fatto quando (per ogni fase)
`npm run build` OK, `npm test` verde (Chromium in `~/.cache/ms-playwright/chromium-1228`), `npm run determinismo` identico al bit, tabella fps/draw call/triangoli prima e dopo per punto fisso, scatti a confronto in `tmp-vista/citta-realistica/`, e aggiornamento della sezione 6 di `docs/prompt-citta-realistica.md` (e del ticket relativo nella mappa) con lo stato raggiunto.
