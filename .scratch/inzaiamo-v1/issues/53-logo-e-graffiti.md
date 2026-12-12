# Logo Inzaiamo nel gioco e graffiti in città

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-12: inserire il logo Inzaiamo nel gioco, e anche come graffiti in alcune zone della
città.

Sorgenti dati dall'utente (in `assets/master/logo/`, mai da modificare):
- `inzaiamo-logo.jpg` (1408×768): bianco/arancio su fondo nero, per menu, schermata di avvio, icona PWA;
- `inzaiamo-graffiti.jpg` (1408×768): versione a colori (ciano, rosa, giallo) con "ARCADE STREET RACING / 90S EDITION"
  su un vicolo scuro, per i muri della città.

Da fare:
1. **ritaglio**: tutti e due sono JPG con fondo; serve una versione con trasparenza (PNG/WebP con alfa, o KTX2) senza
   il fondo nero e senza il vicolo. Per il graffito decidere se tenere la scritta "ARCADE STREET RACING 90S EDITION";
2. **nel gioco**: logo in schermata di avvio e in testa al menu (ticket 54 lo ridisegna: coordinarsi), icone PWA in
   `public/icons/` e `manifest.webmanifest`;
3. **graffiti**: decalcomanie su muri ciechi, muri di sostegno (ticket 50) e sotto i cavalcavia, in 5-8 punti scelti a
   mano in zone credibili (periferia, porto, lungomare), non sui monumenti né nel centro storico. Una texture in
   atlante, +1 draw call al massimo, con lieve usura (alfa a rumore) perché sembri spruzzata sul muro;
4. peso misurato (web ≤ ~150 KB in più), versione HD in `assets/master/`.

Fatto quando:
- logo visibile all'avvio e nel menu, icona PWA aggiornata;
- scatti dei graffiti in almeno 3 punti, di giorno e di sera;
- draw call e fps del telefono invariati (`?misura`);
- `npm test` passa.

## Answer

### Cosa è stato fatto
1. **Ritaglio riproducibile e asset HD/Web (`scripts/build-logo.mjs`)**:
   - I sorgenti master `assets/master/logo/inzaiamo-logo.jpg` e `assets/master/logo/inzaiamo-graffiti.jpg` non sono stati modificati.
   - Chiusura morfologica + decontaminazione bordi sui due sorgenti: per il logo preserva i neri interni (pneumatico e ombra 3D); per il graffito rimuove il vicolo scuro, i riflessi neon e — su richiesta dell'utente — tutta la scritta *"ARCADE STREET RACING / 90S EDITION"*, lasciando solo la tag colorata *"INZAIAMO"* con le sue colature.
   - **Master HD** salvati in `assets/master/logo/`: `inzaiamo-logo-hd.png` (`1066×513`, `755,1 KB`), `inzaiamo-graffiti-hd.png` (`1071×627`, `1027,7 KB`).
   - **Asset web**: `public/icons/logo.webp` (`680×327`, `43,9 KB`) e `public/tex/graffiti-atlas.webp` (`1024×512`, `82,5 KB`) → **126,4 KB totali** caricati in gioco (sotto il budget `≤ ~150 KB`).
   - **Icone PWA**: aggiornate `public/icons/icon-192.png` (`29,2 KB`), `public/icons/icon-512.png` (`164,8 KB`), aggiunta `public/icons/icon-maskable-512.png` (`113,2 KB`, safe zone centrale su `#0d0f14`) e aggiornato `public/manifest.webmanifest`.
2. **Schermata di avvio e testata del menu (`index.html`, `src/i18n.ts`, `src/main.ts`)**:
   - Aggiunta schermata di avvio `#splash` visibile subito al primo paint con il logo precaricato (`/icons/logo.webp`), barretta inclinata 15° nel colore città `--citta` e dicitura bilingue IT/EN (`Caricamento Trapani…` / `Loading Trapani…`); svanisce prima dell'apertura del menu (o subito in `?misura` / moto ridotto).
   - Testata del menu `#menu .head`: sostituito il testo `INZAIAMO` con `<h1 class="brand"><img class="brand-logo" src="/icons/logo.webp" alt="Inzaiamo" /></h1>` (`138×66 px` su `844×390`, riga eventi tutta visibile senza scorrere fino a `y = 256 / 390 px`, pronta per il riuso nel ticket 54).
3. **Graffiti 3D in città (`src/graffiti.ts`, `src/city.ts`, `src/urbanProps.ts`)**:
   - **6 punti scelti** esclusivamente su **muri naturalmente vuoti** (nessun palazzo residenziale toccato, zero centro storico, zero monumenti):
     - **2 campate del muro di cinta alto `3,4 m`** su Via Montalto e Corso Piersanti Mattarella (centrate tra lesene, lontane dal varco segreto);
     - **3 muri di cinta reali** (`builtWalls` esportati da `urbanProps.ts`, così ogni decalcomania poggia su un muro realmente disegnato): Lungomare Dante Alighieri (muretto compatto `1,3×0,6 m` lungo il circuito), Porto industriale · Via Isola Zavorra (`3,2×1,6 m` su muro di recinzione `2,25 m`), Periferia · Via Libica (`3,2×1,6 m` su muro di recinzione `2,25 m`);
     - **1 muro di sostegno in scavo** (ticket 50, `C_WALL` a scarpa 8:1 con `ny > 0,06`, altezza locale esatta verificata su 5 sezioni verticali e margine `≥ 20 cm` sotto il bordo superiore): **Via Argenteria** (`y = 55,5 m`, `2,4×1,2 m`).
   - 1 solo `BatchedMesh` (`name = 'graffiti'`), 1 sola texture atlante via `assetUrl('/tex/graffiti-atlas.webp')`, 1 materiale TSL (`MeshStandardNodeMaterial`) con usura procedurale da spray (alfa a rumore multi-scala), roughness sensibile a `wetness`, luce PBR giorno/tramonto/sera e culling a celle (`260 m` scalato da `quality.cullScale`). 100% solo grafica: zero impatto su Jolt/determinismo.

### Misure e verifiche
- **Peso web runtime aggiunto**: **126,4 KB** (`logo.webp` 43,9 KB + `graffiti-atlas.webp` 82,5 KB), più aggiornamento icone PWA in `public/icons/`.
- **Scatti verificati**: schermata di avvio (`844×390`), menu (`844×390`), e 4 punti graffiti (Muro di cinta Corso Mattarella, Muro porto industriale Via Isola Zavorra, Muretto Lungomare Dante Alighieri, Muro di sostegno Via Argenteria) sia di **giorno** sia di **sera bagnata**, zero errori di pagina.
- **Draw call (`844×390`, confronto con `?spegni=graffiti`)**:
  - Partenza Via Fardella (nessun graffito in vista): `94 vs 94` (**+0 draw call**);
  - Davanti al graffito su Corso Piersanti Mattarella: `95 vs 94` (**+1 draw call max**).
- **`?misura` (Chromium headless SwiftShader `640×360` touch)**:
  - `1. Fardella · Medio`: `4 fps` (software) · `485k tri` · `95 draw`;
  - `2. Villa Margherita · Medio`: `4 fps` (software) · `597k tri` · `79 draw`;
  - *Nota*: in WSL SwiftShader gli fps sono limitati dal rendering software su CPU; gli fps hardware sul telefono fisico con `?misura` restano da confermare sul dispositivo (a parità di draw call `+0` nei punti di `?misura` e `+1` davanti a un graffito).
- **Build & test**: `npm run build` OK (`1,07 s`), `npm run build:hd` OK (`1,03 s`), **`npm test` 7/7 passati** (`difetti della rete: 884`, invariati).
