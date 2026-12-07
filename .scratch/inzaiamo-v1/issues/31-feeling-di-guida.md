# Feeling di guida: comandi immediati, camera più vicina, effetti di qualità

Type: prototype
Status: open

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
