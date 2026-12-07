# Feeling di guida: comandi immediati, camera più vicina, effetti di qualità

Type: prototype
Status: resolved

## Question

La guida deve sembrare più reattiva e più "arcade del genere" (richiesta dell'utente del 2026-12-07): tasti che
rispondono subito, auto più vicina nell'inquadratura, effetti visivi di qualità migliore. Cosa si cambia, misurando
prima e dopo, senza perdere stabilità, determinismo e fps sul telefono.

Oggi:
- **Sterzo** (`src/car.ts`, nel passo fisso): `smoothSteer` sale a 5,4/s da fermo e a 3,1/s in velocità massima, quindi
  sterzare a fondo richiede ~185–320 ms; ritorno 9/s, controsterzo 10,5/s; curva `0,55·|s| + 0,45·s²` che ammorbidisce
  vicino allo zero; poi `ASSIST.yaw` 0,19 per passo verso l'imbardata obiettivo. Ritardi sommati: sembra "di gomma".
- **Input** (`src/input.ts`): tastiera e touch digitali (0 o 1), zona morta del pad 0,12, giroscopio facoltativo.
  Letto una volta per fotogramma: fino a un fotogramma di ritardo prima del passo fisso.
- **Gas e freno**: tasti a gradino, spinta dal kit `TUNE`; da misurare quanto ci mette a prendere velocità.
- **Camera** (`src/main.ts`, `CAM`): telefono 5,8 m dietro e 2,3 m su, desktop 7,5 m e 2,8 m; posizione smorzata a
  5,2/s e punto guardato a 10/s; FOV 62° + velocità + boost.
- **Effetti** (`src/crashfx.ts`): scintille, fumo, tracce di frenata, fiammata del boost, detriti in 4 InstancedMesh.
  Bloom, LUT e motion blur rimandati alla RenderPipeline con i preset (ticket 15, 27).

Da provare e misurare:
- **sterzo**: tempo a fondo corsa a 50, 100, 150 km/h; attacco più rapido, curva meno morbida, `yaw` più alto, sterzo
  anticipato in curva (il gioco ruota l'auto prima che la fisica lo faccia);
- **gas, freno, freno a mano**: tempo 0–100, risposta immediata della derapata, uscita dalla derapata, boost che si sente
  nella schiena (FOV, scossa leggera, suono);
- **ritardo totale**: dal tasto al movimento sullo schermo (input letto prima del passo, interpolazione), su desktop e
  sul telefono;
- **touch**: sterzo analogico (trascinamento o pulsanti a pressione progressiva), aree più grandi, vibrazione con
  `haptic()` (`src/platform.ts`);
- **camera**: più vicina e più bassa (proposta da tarare: telefono ~4,8 m / 1,9 m, desktop ~6 m / 2,3 m), ritardo di
  imbardata che lascia vedere il fianco in curva, inclinazione e scossa leggera in velocità, rispettando
  `prefers-reduced-motion`; l'auto non deve coprire il tachimetro né la strada davanti;
- **effetti** (skill `game-feel`, `threejs-performance`, `webgpu-threejs-tsl`): linee di velocità o motion blur
  radiale col boost, fumo gomme più denso e illuminato, scintille con scia, tracce che sfumano, bloom leggero su
  fanali e fiammata, scossa e hit-stop negli urti; tutto dentro i preset grafici di `src/graphics.ts` (Basso spento).

Vincoli:
- `TUNE`/`ASSIST` sono tarati su misure (ticket 01): ogni ritocco va **rimisurato** con il banco del ticket 01
  (branch `wayfinder/01-rapier-vs-jolt`), tabella prima e dopo; niente testacoda nella derapata;
- logica nel passo fisso, determinismo identico tra browser (`npm run determinismo`); gli effetti restano solo grafica;
- fps misurati sul telefono medio (HUD): nessun effetto che faccia scendere il preset Medio;
- comandi rimappabili, testi IT + EN, nessuna informazione affidata solo al colore;
- il ticket 30 (salita) misura dopo questo, perché parte dalla guida in piano.

Fatto quando: tabella prima e dopo (tempo a fondo sterzo, ritardo tasto→schermo, 0–100, derapata, fps per preset),
camera nuova su telefono e desktop, effetti nuovi nei preset, prova dell'utente sul telefono, `npm test` e
determinismo verdi.

## Answer

Chiuso dall'utente il 2026-12-07 dopo la prova sul telefono.
- **Comandi** (`src/car.ts`, costanti in `ASSIST`): sterzo pieno al 90% in 150–167 ms (prima 283–517), ritorno 100–133 ms
  (prima 367–433), frenata 100→0 in 32 m (prima 42,5) con `ASSIST.brake`, derapata a 10° in 200–250 ms; 0-100 e raggi di
  curva invariati, niente testacoda. Banco `scripts/guida.mjs` (sostituisce quello del ticket 01).
- **Camera** (`src/main.ts`): niente più ritardo in velocità (era ~8 m in più a 150 km/h), più vicina (telefono 5,0 m,
  desktop 5,6 m), in curva si vede il fianco.
- **Effetti:** linee di velocità CSS col boost, vibrazione leggera oltre 120 km/h, rispettano `prefers-reduced-motion`.
- **Fluidità sul telefono:** da 35–44 a 60 fps fissi. Il limite era l'HUD ridisegnato a ogni frame (minimappa, testi,
  filtro del tachimetro), non la scena 3D; in più limite a 60 fps e risoluzione dinamica. Misura automatica `?misura`.
- **Rimandati:** sterzo analogico sul touch; fumo, scintille e bloom migliori (il bloom insieme al ticket 32); cronometro
  di gara ai centesimi ridisegnato a ogni frame, da guardare se in gara si sentono scatti.

## Comments

- 2026-12-07: **Prima parte: comandi e camera** (in attesa della prova dell'utente sul telefono).
  - **Banco nuovo** `scripts/guida.mjs` + `tests/guida.page.ts` (erede di `turn.prototype.mjs` del ticket 01): auto vera di
    `car.ts` su un piano; accetta ritocchi JSON di `TUNE`/`ASSIST` senza toccare il codice. Serve `npm run dev`.
  - **Costanti dello sterzo spostate in `ASSIST`** (`steerIn`, `steerInFall`, `steerOut`, `steerCounter`, `steerCurve`,
    `driftIn`, `driftOut`): con i valori di prima le misure tornano identiche al bit.
  - **Taratura nuova:** `yaw` 0,19 → 0,4; volante in attacco 5,4 → 10/s (−3 a velocità massima), ritorno 9 → 16/s,
    controsterzo 10,5 → 18/s, curva vicino al centro 0,45 → 0,25, entrata in derapata 7,5 → 12/s; nuovo `ASSIST.brake`
    = 3 m/s² oltre l'aderenza delle gomme (alzare `maxBrakeTorque` non serve: frena l'aderenza, non la coppia).

    | Misura | Prima | Dopo |
    |---|---|---|
    | Sterzo pieno, 90% dell'imbardata a 50 / 100 / 150 km/h | 283 / 517 / 400 ms | 150 / 150 / 167 ms |
    | Imbardata sotto il 10% dopo il rilascio, 50 / 100 km/h | 367 / 433 ms | 100 / 133 ms |
    | Colpetto di 150 ms a 100 km/h: rotazione, spostamento laterale in 1 s | 11°, 4,2 m | 16,8°, 6,6 m |
    | Imbardata a regime e raggio a 100 km/h | 94°/s, 16,6 m | 97°/s, 16,2 m |
    | Sovraelongazione, ritorno oltre il rilascio | 4–11%, 0° | 4–13%, 0° |
    | 0-100 km/h | 3,63 s | 3,65 s |
    | Frenata 100 → 0 | 42,5 m, 3,05 s | 32,3 m, 2,35 s |
    | Derapata a 60 / 90 km/h: tempo a 10°, angolo massimo | 317 / 350 ms, 38 / 31° | 200 / 250 ms, 42 / 36° |
    | Derapata: riallineata dopo il freno a mano | 0,25 s | 0,23 s (niente testacoda) |

    A 150 km/h il "ritorno al 10%" resta ~400 ms: è un residuo di 5–7°/s (circa 2° in tutto), non si sente.
  - **Camera** (`src/main.ts`): smorzava la posizione nel mondo, quindi in velocità restava indietro di v/5,2 m (≈ 8 m in
    più a 150 km/h). Ora si smorzano solo la direzione (7/s, in curva si vede il fianco) e la quota (8/s); la distanza è
    fissa più un piccolo arretramento in velocità. Telefono 5,0 m dietro / 2,05 m su (prima 5,8 / 2,3 più il ritardo),
    desktop 5,6 / 2,15 (prima 7,5 / 2,8). Sul telefono il paraurti sfiora il bordo alto dell'arco del tachimetro, il
    numero resta leggibile. Scatti prima/dopo in `tmp-vista/camera/` (script `tmp-vista/camera.mjs`).
  - **Effetti:** linee di velocità col boost in un solo livello CSS sopra il canvas (0 draw call, animazione di sola
    trasformazione, ridotte con `prefers-reduced-motion`); vibrazione della camera di pochi cm oltre ~120 km/h, più
    forte col boost, spenta con riduzione del movimento.
  - **Verifiche:** determinismo identico al bit su Chromium, Firefox, WebKit (`REF` `cb6d3bf8e8374e16`, aggiornato in
    `prova.html`); `npm test` 5/5; pilota automatico SP31 100% con salute 100 (615 s, prima 619 s).
  - **Ancora aperto:**
    - prova dell'utente sul telefono (sterzo, freno, camera) e fps per preset;
    - touch: sterzo analogico, aree più grandi;
    - fumo, scintille e tracce migliori, bloom (da condividere col ticket 32), hit-stop negli urti;
    - un tasto premuto e lasciato tra due fotogrammi oggi si perde (a 60 fps serve un colpo < 17 ms, raro).
- 2026-12-07: **fps sul telefono dell'utente** (qualità Media, schermo a 120 Hz). Prima 40 fps con scatti, c'erano già prima
  del ticket. Con la risoluzione dinamica (`createDynamicResolution` in `src/graphics.ts`, commit `3d81c27`) non scende
  sotto 50 fps e arriva a 90: Via Fardella 49–66 fps al 66–84% della risoluzione, Corso Mattarella 56 fps al 100%.
  CPU 7–8 ms per frame: **il limite è la GPU**. Per tenere il 100% servono risparmi di GPU (ombre, shader, sovrapposizioni).
- 2026-12-07: **Misure GPU automatiche sul telefono** (`?misura`, tabella da fotografare; commit `f634585`, `1c2d27d`, `0f41dea`).
  - Misura 1: togliendo una parte della città alla volta (ombre, facciate, edifici, alberi, terreno, arredo, lontano) 42–49 fps,
    nessuna pesa da sola.
  - Misura 2: tutto acceso 35, senza cielo 36, **senza HUD 60**, scena vuota con HUD 49, ripetizione finale 37 (niente
    riscaldamento). Il limite era l'HUD.
  - Correzioni: minimappa ridisegnata solo se l'auto si muove (max 30/s), testi e stili dell'HUD scritti solo quando cambiano,
    ombra del tachimetro come tratto SVG invece di `filter: drop-shadow`.
  - Misura 3: **tutto acceso 60 fps** (prima 35), frame peggiore 17–35 ms (prima 83); ogni variante a 60 (tetto dello schermo).
  - Anche: limite a 60 fps predefinito (pillola FPS: 60 / MAX), risoluzione dinamica che scende solo se il limite è la GPU.
  - Da verificare guidando: in gara il cronometro cambia a ogni frame (centesimi) e si ridisegna con l'ombra del testo.
