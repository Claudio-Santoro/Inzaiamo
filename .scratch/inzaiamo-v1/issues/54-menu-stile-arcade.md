# Menu in stile arcade (riferimento Burnout)

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-12: "menu in stile Burnout, non questo AI slop".

Il menu attuale è del ticket 25 (schede gara, prova a tempo, guida libera, auto, audio, comandi). Va ridisegnato con il
linguaggio dei menu arcade di corse anni 2000: grandi tipografie inclinate, movimento, colore forte, transizioni secche,
suoni di navigazione, sfondo vivo (la città in movimento o l'auto che gira), non pannelli piatti centrati.

Vincoli:
- **ispirarsi al genere, non copiare**: niente grafica, font, loghi o layout riconoscibili di Burnout/EA;
- skill `impeccable` e sistema in `DESIGN.md` (un colore per città); il logo del ticket 53 in testa;
- telefono in orizzontale, touch e tastiera/gamepad, testi IT + EN, nessuna informazione affidata solo al colore;
- il menu non deve abbassare gli fps del gioco sotto (vedi memoria: l'HUD ridisegnato a ogni frame era il limite).

Da fare: prima 2-3 bozze (prototipo, skill `prototype`) da mostrare all'utente, poi la scelta, poi l'implementazione.

Fatto quando:
- l'utente ha scelto una bozza;
- tutte le voci del ticket 25 restano raggiungibili;
- scatti su telefono e PC; `npm test` passa.

## Answer

### Bozza scelta
L'utente ha valutato 3 prototipi reali (`bozza-a`, `bozza-b`, `bozza-c` su mobile `844×390` e desktop `1280×720`) e ha scelto **Bozza C — «Pit Wall Arcade»** con etichetta del pulsante di lancio **«CORRI»** (IT) / **«RACE»** (EN).

### Cosa è stato fatto
- **Layout Pit Wall (`index.html`, `DESIGN.md`)**:
  - **Barra superiore continua (`.topbar`)** con bordo inferiore di `3px` in `--citta` (`#ff6a00`), logo `public/icons/logo.webp`, città `TRAPANI`, totale stelle (`★ X/12`) e tab inclinati a lama (`clip-path`) per **GARE**, **GARAGE · \<auto\>** (con quadratino vernice inclinato), **OPZIONI** e **COMANDI** (solo `pointer: fine`).
  - **Tab GARE**: azioni a partita in corso (`RIPRENDI`, `RICOMINCIA`, `ESCI DALLA GARA`, più atterraggio elicottero se in volo) e lista numerata `01..05` a sinistra (4 eventi + Guida libera), con barra arancione da `6px` e scorrimento di `7px` sulla voce selezionata; in basso a destra la **telemetria** live (categoria, KPI tabellari km/rivali/giri/modalità, miglior risultato + 3 stelle) e il pulsante primario **CORRI ►** (`RACE ►`). Click/tap diretto su una riga avvia subito l'evento (1-tap su touch e compatibile col selettore `#events [data-ev="-1"]`); hover/focus/`↑`/`↓` aggiornano la telemetria.
  - **Tab OPZIONI**: griglia a lame inclinate con tutte le voci del ticket 25 (Cielo, Ciclo del giorno, Qualità, FPS, Audio, Motore, Effetti, Lingua, Giroscopio su `pointer: coarse`, legenda stelle).
  - **Tab GARAGE**: integrato sotto la stessa topbar con pannello a sinistra, trascinamento auto 3D a destra (escludendo topbar, pannello e footer) e lame `SCEGLI` / `ANNULLA`.
  - **Finestra COMANDI** (`<dialog id="keys">`) e pulsante HUD `#menu-btn` riallineati allo stesso linguaggio Pit Wall.
  - **Banda inferiore (`.menu-foot`)**: suggerimento navigazione tastiera su desktop (`↑ ↓ evento · ← → tab · Invio corri`, nascosto in Garage/Opzioni e su touch) + crediti completi OSM/TINITALY/LiDAR/WorldCover/Copernicus sempre visibili.
- **Scena 3D viva e navigazione (`src/main.ts`)**:
  - `menuCam(dt)` orbita lentamente attorno all'auto (`0,14 rad/s`, ferma con `prefers-reduced-motion: reduce`) nello spazio centro-destro libero (`setViewOffset` `-17%` X, `+6%` Y); stacco istantaneo `chase(10)` all'apertura pausa e `clearViewOffset()` alla ripresa.
  - Navigazione tastiera completa (`↑`/`↓` eventi, `←`/`→` tab o auto in garage, `Invio` avvia/conferma, `Esc` torna indietro/chiude).
- **Suoni UI (`src/audio.ts`) e bilingue (`src/i18n.ts`)**:
  - Sintesi Web Audio su bus `effetti` (`audio.ui('move' | 'ok' | 'back')`, rispetta mute e volume Effetti).
  - Tutte le nuove etichette e KPI in IT + EN.

### Verifiche e misure
- **Prestazioni e assenza di regressioni**:
  - `backdrop-filter`: **0** in `index.html`.
  - Mutazioni DOM idle su `#menu` in 1 secondo: **0** su mobile (`844×390`) e **0** su desktop (`1280×720`).
  - `menu.hidden` durante `?misura` / gara: **`true`** (zero costo compositor in guida).
  - `?misura` (640×360, WebGL2 SwiftShader): Fardella Medio `485k` tri · `95` draw; Villa Margherita Medio `598k` tri · `79` draw; Erice borgo Medio `554k` tri · `79` draw; Balio sera Medio `645k` tri · `89` draw; Villa Margherita Basso/Alto/Ultra `531k/656k/708k` tri · `79/79/80` draw (FPS software 4 fps su WSL SwiftShader; gli FPS hardware reali vanno misurati su telefono fisico con `?misura`).
- **Scatti verificati** (0 errori console/pagina, zero scroll, zero sovrapposizioni):
  - Mobile landscape `844×390` (touch): GARE, OPZIONI (tutte le 9 voci + `COMANDI` nascosto), GARAGE, pausa in gara (`RIPRENDI` / `RICOMINCIA` / `ESCI DALLA GARA`).
  - Desktop `1280×720`: GARE (IT + EN con `RACE ►`), cambio evento da tastiera (`03 VIA FARDELLA`), GARAGE, OPZIONI (`GIROSCOPIO` nascosto, `COMANDI` visibile), dialog `COMANDI`.
- **Build e test**: `npm run build` (`dist/index.html` 9,12 KB gzip, `main` 20,56 KB gzip), `npm run build:hd` e `npm test` **7/7 passati** (difetti rete invariati: `884`).
