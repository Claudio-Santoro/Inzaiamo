# Città più realistica: luoghi veri, altimetria, palazzi e colori fedeli

Type: research
Status: resolved

## Question

Richiesta dell'utente del 2026-12-12: città più realistica e fedele alla realtà, con più case e più fedeli. Per
ricavarle, analizzare Google Earth, Google Maps, il LiDAR, ecc.

Precisazione dell'utente (stesso giorno), cosa deve esserci:
- **benzinai**;
- **Stadio Provinciale** e gli **altri campetti** sparsi per la città;
- **Villa Margherita** e **Villa Pepoli**;
- **chiese**;
- **Cittadella della Salute**;
- **carcere**;
- **spiagge** (legato al ticket 58);
- **centro storico più definito**;
- **altimetria di tutta la città**;
- **palazzi veri con i colori fedeli**.

### Fonti

- **Google Earth / Maps / Street View: solo come riferimento a occhio** (come l'ortofoto SITR nel ticket 13): guardare
  per confrontare e decidere, mai ricalcare, scaricare, estrarre altezze o colori in automatico, né usare tile o
  immagini nel gioco (termini d'uso; Out of scope della mappa). Le 3D Tiles restano escluse.
- **OSM** (ODbL, già in `scripts/fetch-osm.mjs`): `amenity=fuel`, `leisure=stadium|pitch|park`,
  `amenity=place_of_worship`, `amenity=prison`, `amenity=hospital|clinic`, `natural=beach`, `building:colour`,
  `roof:colour`, `building:levels`. Dove OSM manca o sbaglia, si corregge OSM (con fonti lecite) e si ricuoce.
- **LiDAR MASE 2 m** (CC BY 4.0, ticket 13): DTM per l'altimetria, nDSM (DSM − DTM) per le altezze vere dei palazzi
  (`scripts/build-edifici-lidar.mjs`, `public/data/dem.bin`). Sul monte e dove il volo non copre: TINITALY.
- **Mapillary** (foto a livello strada, CC BY-SA): per i colori delle facciate dove OSM non li ha; licenza da
  verificare per l'uso commerciale prima di adottarla.
- Foto proprie dell'utente (come il video del ticket 35): la fonte più libera per colori e dettagli.

### Da fare

1. **censimento**: per ogni voce dell'elenco, cosa c'è già nel gioco (scatto), cosa ha OSM, cosa manca. Tabella;
2. **altimetria**: oggi il terreno con dislivello è solo sul percorso della salita (`salita.bin`) e nella zona del
   DEM; misurare quanta città è ancora piatta e il costo di estendere il DEM a tutta la città (peso, draw call, fisica
   heightfield, strade sul profilo come nel ticket 50);
3. **palazzi**: quante case mancano rispetto all'ortofoto (stima per quartiere), quanti hanno l'altezza dal LiDAR,
   quanti un colore vero; proposta per riempire i buchi;
4. **luoghi notevoli**: quali meritano un modello dedicato (Blender, ticket 18: stadio, chiese principali, carcere,
   Cittadella) e quali bastano generati da OSM (benzinai con pensilina, campetti con righe e porte, ville con viali
   e alberi);
5. dividere il lavoro in ticket task (uno per gruppo), ordinati, e chiedere conferma all'utente.

Fatto quando:
- tabella del censimento con scatti, fonti e licenze;
- misure di costo per altimetria e palazzi;
- ticket task aperti e ordinati, confermati dall'utente.

## Answer

Report completo con tabella del censimento, analisi costi, licenze e scatti di riferimento in [docs/research/56-citta-piu-realistica.md](../../../docs/research/56-citta-piu-realistica.md) (10 scatti reali catturati dal gioco su `844×390`).

### Sintesi del censimento e misure chiave
- **OSM (Overpass live, ODbL)** sul bbox di Trapani/Casa Santa/Erice:
  - `21` benzinai (`amenity=fuel`, oggi solo POI generici `'g'`);
  - `2` stadi (`Stadio Polisportivo Provinciale` `(1821,-1049)`, `PalaIlio` `(48,539)`) + `84` campetti/impianti sportivi (`31` calcio, `9` tennis, `9` padel, `4` basket, `Campo CONI` sul Lungomare) — oggi non scaricati da `fetch-osm.mjs`;
  - `64` parchi/giardini (`Villa Regina Margherita` `(-788,210)`, `Villa Pepoli` `(1408,26)` oggi solo prato piatto);
  - `64` chiese (`6` già in Blender, `58` scatole anonime `facades.ts` incluso il `Santuario dell'Annunziata`);
  - `1` carcere (`Casa Circondariale Pietro Cerulli` `(1648,-1874)`, oggi con saracinesche di negozi al piano terra);
  - `Ospedale Sant'Antonio Abate` `(2181,-963)` su OSM; `Cittadella della Salute` (Viale della Provincia 2 / Via Cesarò 125) non taggata per nome;
  - `6` spiagge (`5` way già in `fardella.json`, coordinate con il ticket 58);
  - **`0`** `building:colour`, **`0`** `roof:colour`, **`0`** `building:material` su tutta Trapani/Erice (`76` `building:levels`, `22` `height`).
- **Altimetria**: `LIFT = 25` in `src/terrain.ts` schiaccia a `0 m` l'**81,7%** dell'area urbana e l'**87,3%** dei punti stradali urbani (azzerando `15–21 m` di salita reale su Annunziata, Carcere, Cittadella, Stadio). Fondere il **LiDAR MASE DTM 2 m** (11 tessere già in `~/dati/lidar-trapani/tif/`, CC BY 4.0) dentro `dem.bin` costa **`+0 KB`** e **`+0` draw call** WebGL2; con **`LIFT = 4 m`** (confermato dall'utente) le strade 3D passano da `635` (`25,3%`) a **`1.750` (`69,8%`, `304,1 km`)**, `salita.bin` da `327 KB` a **`~743 KB`**, `+43` chunk Jolt (`~0,7 MB` RAM), lasciando porto, banchine e centro storico raccordati puliti a `0 m`.
- **Palazzi e licenze**: `19.197` edifici (`3.159` OSM, `4.319` LiDAR 2 m, `11.719` Microsoft; `42,1%` coperti dal LiDAR 2 m; centro storico solo `501` poligoni monolitici e `7` tetti a falde). **Mapillary (CC BY-SA 4.0)** vieta texture/ritagli nel gioco commerciale (clausola ShareAlike), ma **consente** di derivare metadati (`building:colour`, `building:levels`) verso OSM (ODbL); le foto proprie dell'utente restano la fonte più libera.

### Ticket task aperti e confermati dall'utente (in ordine di esecuzione)
1. [66 — Luoghi procedurali da OSM: benzinai, campetti sportivi e ville storiche](66-luoghi-osm-benzinai-campetti-ville.md)
2. [67 — Landmark Blender: Stadio Provinciale, Carcere, Cittadella della Salute e chiese maggiori](67-landmark-stadio-carcere-cittadella-chiese.md)
3. [68 — Altimetria urbana estesa a Trapani e Casa Santa (LiDAR DTM 2 m + LIFT 4 m)](68-altimetria-urbana-lidar-lift4.md)
4. [69 — Centro storico di Trapani più definito](69-centro-storico-definito.md)
5. [70 — Palazzi veri e colori fedeli per quartiere](70-palazzi-colori-fedeli.md)

*(Le spiagge restano nel [ticket 58](58-costa-spiaggia-acqua.md) per evitare duplicazioni.)*
