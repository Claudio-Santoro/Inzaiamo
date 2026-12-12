# Città più realistica: luoghi veri, altimetria, palazzi e colori fedeli

Type: research
Status: open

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
