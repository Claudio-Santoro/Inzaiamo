# Inzaiamo: menu più ordinato e garage delle auto

Rispondi in italiano. Leggi prima CLAUDE.md, PRODUCT.md e DESIGN.md (sezioni Menu, Opzioni, Do's and Don'ts), poi il
ticket 25 (`.scratch/inzaiamo-v1/issues/25-menu.md`) e il ticket 23 (`.scratch/inzaiamo-v1/issues/23-auto.md`).
Per la UI usa la skill `impeccable` con il sistema di `DESIGN.md`. Lavora sul ticket 25: è la sua parte "garage
completo" più il riordino del menu.

## Stato attuale (commit 0223423)
- Il menu è un solo pannello (`#menu .panel` in `index.html`, largo al massimo 780 px, allineato a sinistra sopra la
  città ferma), con in colonna e senza gerarchia:
  - INZAIAMO, TRAPANI, totale stelle ("STELLE 2/12") e riga d'invito;
  - pillole a partita in corso: RIPRENDI, RICOMINCIA, ESCI DALLA GARA;
  - **Auto:** 4 pillole con il solo nome (Fuat, Porcedes, Masuki, Tanky). Si sceglie al buio: nessuna anteprima,
    nessuna differenza visibile;
  - **Cielo:** 3 pillole (Pomeriggio, Tramonto, Notte bagnata);
  - **Eventi:** 4 schede (2 gare, prova a tempo, cronoscalata) + GUIDA LIBERA, con stelle e record;
  - **Opzioni:** QUALITÀ, AUDIO, LINGUA, COMANDI, GIROSCOPIO;
  - crediti LiDAR / ESA / Copernicus.
- Su un telefono in orizzontale (844 × 390) il pannello scorre: le schede degli eventi, cioè l'azione principale,
  finiscono sotto la piega, dopo auto e cielo. Scatto vecchio di riferimento: `tmp-vista/porcedes-menu.png`.
- Le auto (`CARS` in `src/carModel.ts`) sono GLB caricati solo quando si scelgono (`loadCarModel`). Il selettore
  (`selectCar` in `src/main.ts`) salva la scelta in `storage` (`inzaiamo.car`) e scambia l'auto dal vivo
  (`car.setModel`), insieme ad `armor` e al profilo audio (`audio.setCar`).
- Le auto differiscono **solo** per resistenza ai danni (`armor`: Fuat 1,0, Porcedes 1,12, Masuki 0,80, Tanky 0,85)
  e per il suono. La fisica (`TUNE`/`ASSIST` in `src/car.ts`) è la stessa per tutte: è tarata su misure (ticket 01) e
  non va toccata senza rimisurare.
- `paint` in `CARS` serve oggi solo al colore dei detriti (`crashfx`): la vernice delle auto GLB è nella texture
  baseColor.

## Cosa voglio

### 1. Menu con una gerarchia chiara
- Prima schermata = **scegliere dove guidare**. Eventi e guida libera vanno in vista senza scorrere, anche a
  844 × 390; titolo, stelle e auto scelta restano visibili ma compatti.
- Auto e cielo **escono** dalla schermata principale:
  - l'auto va nel garage (punto 2); nel menu resta una scheda o pillola "AUTO: Tanky" che lo apre;
  - il cielo va dove ha più senso (opzioni o garage): proponilo tu.
- A partita in corso il menu fa da pausa: RIPRENDI in primo piano, poi RICOMINCIA / ESCI, e da lì il garage.
- Opzioni e crediti in una zona secondaria. L'attribuzione OSM resta sempre visibile (ODbL), anche a menu aperto;
  gli altri crediti devono restare raggiungibili.
- Rispetta `DESIGN.md`:
  - niente pannelli dietro il testo informativo (il velo solo sui comandi da toccare);
  - un solo accento `--citta`;
  - stato mai affidato al solo colore;
  - IT + EN da `src/i18n.ts`;
  - fuoco da tastiera e Esc come oggi;
  - `prefers-reduced-motion` con transizioni da 1 ms, non da 0.

### 2. Garage
Una schermata dedicata, aperta dal menu:
- **Anteprima 3D dell'auto** sulla scena già esistente: niente secondo renderer né seconda scena. Proposta: camera
  da showroom che gira attorno all'auto vera del giocatore, ferma con il gioco in pausa; trascinando col dito o col
  mouse la si ruota. Il modello si carica con `loadCarModel`, come oggi.
- **Scorrimento tra le 4 auto** (frecce, swipe, tasti ← →), con nome, carattere in una riga ("la bilanciata",
  "la veloce", "tank" dal ticket 23) e caratteristiche **vere**:
  - resistenza ai danni da `armor`;
  - suono del motore (per esempio un'anteprima del minimo con `audio.setCar`);
  - niente statistiche inventate di velocità o accelerazione finché la fisica è uguale per tutte. Se le vuoi
    diverse, chiedimelo prima: vanno misurate (CLAUDE.md).
- **SCEGLI** conferma, salva in `storage` e torna al menu. Uscire senza confermare lascia l'auto di prima.
- **Colori della carrozzeria (da decidere con me prima di costruirli).** La vernice è nella texture, quindi
  cambiare colore vuol dire tingere solo i pixel della vernice: per esempio in TSL, una maschera dalla tinta della
  texture originale che risparmia vetri, gomme, fari e cromature. Prima prova su tutte e 4 le auto che la maschera
  regga (scatti prima/dopo), poi proponimi 4–6 tinte per auto. Il colore scelto va salvato per auto e passato anche a
  `paint` (detriti).
- Le auto bloccate dalle stelle (ticket 06: seconda auto a 10 stelle, terza a 22) **non** sono implementate: chiedimi
  se le vuoi adesso o se restano tutte libere.

## Vincoli
- Mobile-first: misura fps e draw call con il garage aperto su un telefono medio (`threejs-performance`). Il garage
  non deve aggiungere peso all'avvio: i GLB restano lazy.
- Usa sempre `storage`, `haptic` e `onAppPause` di `src/platform.ts`, mai `localStorage` diretto (vale anche per l'APK,
  ticket 27).
- Nessun marchio reale: solo i nomi inventati.
- Comandi touch, tastiera e gamepad (almeno frecce/A/B) per muoversi nel garage.

## Verifica
- Scatti a 1280 × 720 e a 844 × 390 (telefono in orizzontale), IT ed EN, per:
  - menu all'avvio;
  - menu a partita in corso;
  - garage su ognuna delle 4 auto.
  Parti da `tmp-vista/menu-check.mjs` e allargalo.
- Controlla che a 844 × 390 eventi e guida libera siano visibili senza scorrere.
- Percorso solo tastiera: aprire, scegliere l'auto, tornare e partire, senza mouse.
- `npm run build` (peso JS gzip prima/dopo) e `npm test` verdi.
- Aggiorna `DESIGN.md` (sezioni Menu e Garage, dal codice) e il ticket 25 con un commento come i precedenti.

## Fatto quando
Il menu si legge in un colpo d'occhio sul telefono e il garage mostra e fa scegliere le 4 auto in 3D. Le decisioni
aperte (colori, auto bloccate, dove va il cielo) sono state chieste a me e registrate nel ticket. Commit e deploy solo
su mia richiesta.
