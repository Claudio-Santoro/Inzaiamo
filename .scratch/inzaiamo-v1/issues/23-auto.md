# Auto del gioco: modelli Fuat, Porcedes, Masuki, Tanky

Type: task
Status: resolved

## Question

Quattro auto ispirate a modelli reali, con forme proprie, senza loghi e con nomi inventati (decisione dell'utente):
- Fuat, dalla Panda 4x4 del 1980: la bilanciata;
- Porcedes, dalla A35: la veloce;
- Masuki, dalla Jimny: tank;
- Tanky, dalla berlina A4 del 2004: tank.

Modellate in Blender e caricate in GLB. Le ammaccature di `dentCar` devono restare visibili.
Prima la grafica: la fisica (`TUNE`) resta quella misurata nel ticket 01. Ruote, passo e carreggiata vengono da lì.
Statistiche diverse per auto vanno rimisurate (CLAUDE.md).
Fatto quando: le quattro auto sono nel gioco, ciascuna con ≤ 15k triangoli, e lo scatto prima/dopo è registrato.
Prima auto: la Fuat (pilota).

## Comments

- 2026-12-03, branch `wayfinder/23-auto`, commit `2f90053`. **Fuat pilota nel gioco.**
  - Modello costruito in Blender via script: fiancata estrusa con passaruota squadrati, remesh "sharp" (depth 5) per
    avere vertici fitti per `dentCar`.
  - Una mesh per materiale: Paint, Glass, Trim, Lamp, Tail. `carModel.ts` la carica con top-level await e la clona
    (geometria per auto); vernice ed emissione si danno in codice.
  - Misure: ~2,8k triangoli, 19 KB gzip; fisica e `TUNE` invariati; `npm test` 4/4.
  - Insidie:
    - le scatole create con l'asse Y specchiato hanno le facce rovesciate (`recalc_face_normals`);
    - i vetri piani vanno girati verso l'esterno.
  - Il lunotto quasi verticale, guidando contro il sole basso, riflette il disco del sole e sembra grigio: è il
    riflesso, non un errore.
  - Da fare: il traffico usa ancora la berlinetta procedurale (`bakeCar`), ci vorrà una versione leggera per auto;
    poi Porcedes e Tanky.
- 2026-12-05: **Masuki 4x4 integrata nel gioco + selettore auto nel menu (Fuat / Masuki).**
  - Pipeline riproducibile (`scripts/optimize-masuki.py`, Meshy raw 93 MB / 2,71M tri → Blender 5.2 → `src/models/masuki.glb`):
    - allineata al passo (`±1,35 m`), carreggiata (`±0,85 m`) e muso (`+Z`) di `TUNE` (`src/car.ts`),
    - 4 ruote fisse cotte ritagliate nettamente con cilindro ellittico (mantenendo la ruota di scorta MASUKI sul portellone e il portapacchi),
    - `MasukiBody` (`12,0k` tri) + `MasukiWheel` 4x4 a 5 razze sterzante (`~1,0k` tri) + `WheelWells` sigillati (`~140` tri) = `~13,1k` tri totali (`≤ 15k`),
    - texture scalate a `1024×1024` (base/normal) e `512×512` (roughness/metallic) JPEG: **`1000 KB`** (93× più leggero del raw).
  - Caricamento lazy (`loadCarModel` in `src/carModel.ts`): 0 byte aggiunti all'avvio con la Fuat; scelta persistita in `localStorage` (`inzaiamo.car`); scambio dal vivo dietro al menu (`car.setModel`), `dentCar` e fisica `TUNE` invariati.
  - Verifiche: scatti 4 angoli + menu + Via Fardella (`tmp-vista/masuki3-*.png`, `tmp-vista/masuki-ingame.png`), `npm run build` (`+0,24 KB` gzip su `main`), `npm test` **5/5 verdi**.
- 2026-12-05: **Porcedes hatchback integrata nel gioco + profilo sonoro turbo + selettore a 3 auto (Fuat / Porcedes / Masuki).**
  - Pipeline riproducibile (`scripts/optimize-porcedes.py`, Meshy raw 74 MB / 1,77M tri → Blender 5.2 → `src/models/porcedes.glb`):
    - allineata al passo (`±1,35 m`), carreggiata (`±0,85 m`) e muso (`+Z`) di `TUNE` (`src/car.ts`), lunghezza `4,41 m`, larghezza `1,84 m`;
    - 4 ruote fisse cotte ritagliate con cilindro ellittico tarato sui passaruota bassi (`RY=0,395`, `RZ=0,375`);
    - `PorcedesBody` (`12,0k` tri) + `WheelWells` sigillati (`~168` tri) + `PorcedesWheel` 19" a 5 doppie razze con pinza freno rossa (`1,1k` tri) = `13,3k` tri nel GLB (`≤ 15k`);
    - texture scalate a `1024×1024` (base 248 KB, normal 102 KB) e `512×512` (mr 68 KB) JPEG: **`952 KB`** (78× più leggero del raw).
  - Caricamento lazy (`loadCarModel` in `src/carModel.ts`): 0 byte aggiunti all'avvio con la Fuat; scelta persistita via `storage` (`inzaiamo.car`); profilo audio dedicato 2.0 turbo con scoppiettio in rilascio in `src/audio.ts`.
  - Verifiche: scatti studio 3 angoli + menu + Via Fardella (`tmp-vista/porcedes-*.png`), verifica dedicata `loadCarModel`/`dentCar` (`5490` vertici deformati, `0` errori), `npm run build` OK (`975 KB` lazy), `npm test` 4/5 verdi (il test 1 su Fuat non ha errori ma ha sfiorato il timeout di 180 s in SwiftShader dopo gli ultimi commit grafici su `main`). Resta solo la Tanky.
- 2026-12-07: **Tanky berlina integrata nel gioco + selettore a 4 auto (Fuat / Porcedes / Masuki / Tanky).**
  - Pipeline riproducibile (`scripts/optimize-tanky.py`, derivato da quello della Porcedes; Meshy raw 72 MB / 1,65M tri → Blender 5.2 → `src/models/tanky.glb`):
    - muso verso −X nel grezzo, passo grezzo 1,129 → scala uniforme 2,391: lunghezza 4,55 m, larghezza 1,89 m, altezza 1,47 m; centro ruota a −0,39 come la Masuki;
    - `TankyBody` (12,0k tri) + `WheelWells` più ampi (`0,40 × 0,39`, arco 5–175°: niente sfondo visibile tra gomma e passaruota) + `TankyWheel` 10 razze gunmetal (1,1k tri) = 13,3k tri nel GLB (≤ 15k);
    - texture 1024/512 JPEG: **904 KB**, caricata solo se scelta.
  - `armor` 0,85 (tank, poco sopra la Masuki), vernice `#24497a`, profilo audio berlina V6 (rombo basso e rotondo).
  - `GLASS_BOUNDS.tanky` misurati sul GLB: parabrezza 550 tri, lunotto 264, finestrini 531/447; `dentCar` deforma 11 886 vertici e il parabrezza si sfonda (`tmp-vista/tanky-*.png`).
  - Stemma posteriore: macchia informe, nessun marchio reale; restano solo "TANKY" e la "T" inventate.
  - Verifiche: `npm run build` OK, `npm test` 5/5 verdi. Le quattro auto sono nel gioco.
- 2026-12-07: **Tolti dalla Porcedes gli stemmi del marchio reale.** Erano rimasti dal modello Meshy: stella nel cerchio sul baule, sua impronta sulla targa e stemma tondo sul cofano.
  - Come: `scripts/debadge-porcedes.py` (Blender) ridipinge quelle facce col colore della carrozzeria attorno e appiattisce la normal map. `scripts/glb-replace-images.mjs` rimette le due texture nel GLB, senza toccare il resto (952 KB).
  - Va rilanciato dopo `optimize-porcedes.py`.
  - La "P" sulla calandra è la marca inventata e resta.
  - Sul baule si intravede ancora l'arco del rilievo geometrico, senza stella.

