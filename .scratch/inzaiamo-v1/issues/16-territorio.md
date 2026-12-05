# Territorio: copertura del suolo e dettaglio

Type: prototype
Status: resolved
Blocked by: 13

## Question

Come si colora e si dettaglia il terreno di Erice e di Martogna?
- La copertura del suolo (WorldCover o `landuse` OSM) sceglie le texture CC0 di dettaglio.
- Sentinel-2 dà la tinta da lontano.
- Rocce sulle scarpate.
- DTM LiDAR sulla costa, se la licenza lo permette.
Aspetta il commit della sessione sulla salita (`terrain.ts`).

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Implementato (2026-12-05):
- **Pipeline di bake (`scripts/build-territorio.mjs`):** legge localmente **ESA WorldCover 10 m 2021 v200** (`~/dati/worldcover/ESA_WorldCover_10m_2021_v200_N36E012_Map.tif`, CC BY 4.0) e scarica via HTTP Range solo le 6 tessere COG di **Sentinel-2 L2A** senza nuvole (`S2A_33STC_20250501_1_L2A`, 1 maggio 2025, 0,01% nuvole, UTM 33N, Copernicus Reg. UE 1159/2013) sul riquadro di `public/data/dem.json` (`13 × 9 km`). Dilata i pixel di terra verso il mare (12 passi) per evitare sbavature blu sulla costa.
  - Distribuzione WorldCover su terraferma: Prato/erba 40,8%, Urbano 19,9%, Bosco 17,8%, Coltivi 13,4%, Acqua 4,9%, Macchia 2,4%, Roccia/nudo 0,6%, Zone umide 0,3%.
  - Asset generati in `public/data/`:
    - `terreno-s2.jpg` (`651×451`, 20 m/px, **81,2 KB**): tinta reale primaverile Sentinel-2 da lontano e da vicino (pinete di Martogna ed Erice, falesie, campi).
    - `terreno-wc.png` (`326×226`, 40 m/px, **51,5 KB**): pesi biomi WorldCover (`R` bosco/macchia, `G` roccia/nudo/urbano, `B` campi/erba).
- **Shader TSL (`src/terrain.ts`, `src/ground.ts`):**
  - `terrain.ts`: carica le due mappe in parallelo con `dem.bin` (con fallback trasparente in Node per `verifica-rete.mjs`), campiona `terreno-s2.jpg` (`S2_GAIN = 0.56` per l'albedo PBR sotto la luce di `sky.ts`) e `terreno-wc.png` in coordinate `positionLocal.xz` (funziona identico su celle vicine, rade e `backdrop()`). `colorAt(x, z)` legge la stessa immagine Sentinel-2 su canvas `160×110` così le scarpate stradali (`city.ts`) si fondono senza stacchi col terreno.
  - `ground.ts`: usa i pesi WorldCover per modulare le texture CC0 di dettaglio (grana organica a scala di chioma su bosco/macchia di Martogna, `Rock051` su roccia/nudo, `Ground110` su campi/erba) e trasforma automaticamente le facce ripide (`normalWorld.y < 0.84`, sia falesie naturali sia scarpate della SP31) in calcare siciliano stratificato (`#7c7569`, strati orizzontali procedurali + `Rock051`).
- **DTM LiDAR MASE 2 m sulla costa (verifica sulle 11 tessere in `~/dati/lidar-trapani/tif/`):**
  - 10 tessere su 11 stanno al 100% sotto i 25 m (max 1,6–15,8 m), ossia nella fascia costiera piatta che `terrain.ts` mantiene a quota 0 (`LIFT = 25 m`). Solo la tessera `C38021254` supera i 25 m sul 14% dei pixel validi ai piedi di Casa Santa.
  - Scelta: sul monte resta TINITALY 10 m (`dem.bin`, `salita.bin`, `rete.ts` e determinismo invariati al bit); il LiDAR 2 m resta dedicato al ticket 17 (altezze reali degli edifici dall'nDSM).
- **Crediti aggiunti (`index.html`):** attribuzione ESA WorldCover 2021 e Copernicus Sentinel (2021, 2025) aggiunta nella barra `#osm` e per esteso (testo letterale del consorzio) nel footer del `#menu`.
- **Misure sui 6 punti fissi (prima → dopo):**
  - `01-fardella`: `403k` tri, `183` draw call → invariati
  - `02-ligny`: `130k` tri, `15` draw call → invariati
  - `03-sp31-attacco`: `272k` tri, `182` draw call → invariati
  - `04-sp31-tornanti`: `260k` tri, `172` draw call → invariati
  - `05-porta-trapani`: `215k` tri, `127` draw call → invariati
  - `06-belvedere`: `231k` tri, `161` draw call → invariati
  - Peso: `+0,66 KB` JS gzip, `+132,7 KB` texture (`terreno-s2.jpg` + `terreno-wc.png`), `~1,4 MB` VRAM.
  - `npm test`: **5/5 verdi** (`difetti della rete: 2410` invariati). Da misurare gli fps reali sul telefono dopo il deploy.
