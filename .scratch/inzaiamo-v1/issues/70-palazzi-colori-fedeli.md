# Palazzi veri e colori fedeli per quartiere

Type: task
Status: open

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 5.

Oggi su `19.197` edifici in `public/data/fardella.json` (e su tutto OpenStreetMap per Trapani/Casa Santa/Erice) ci sono **`0`** edifici con `building:colour`, **`0`** con `roof:colour` e **`0`** con `building:material`. Le facciate procedurali risultano quindi troppo chiare e uniformi lungo Via Fardella e Casa Santa (`10-palazzi-colori.png`), e alcuni edifici pubblici/non commerciali (carcere, ospedali, chiese `k='h'`, scuole) ricevono erroneamente vetrine e saracinesche di negozi al piano terra.

Da fare:
- **Stop falsi negozi** (`src/facades.ts` e `src/city.ts`): impedire la generazione di vetrine/saracinesche e insegne commerciali su chiese (`k='h'`), edifici civici/sanitari/scolastici (`k='v'`), industriali (`k='i'`), carcere e villette (`k='d'`); dare alle ~50 chiese senza modello Blender una facciata dedicata (portale, rosone/timpano, pietra chiara, nessuna saracinesca).
- **Supporto pieno `building:colour` e `roof:colour`** (`scripts/fetch-osm.mjs`, `src/city.ts`, `src/facades.ts`): preservare i colori reali OSM quando presenti e modularli con la grana intonaco/umidità di `facades.ts` senza sovrascriverli con la palette casuale.
- **Palette cromatica fedele per micro-quartieri e tipologie**: rifinire le palette di `src/city.ts` / `src/facades.ts` su riferimenti leciti (foto proprie dell'utente come il video del ticket 35, o tag `building:colour` contribuiti su OSM guardando foto proprie / Mapillary-via-OSM ODbL — **mai** texture ritagliate da Mapillary CC BY-SA né estrazioni da Google):
  - Centro storico: tufo caldo, giallo ocra, crema calce, rosa antico spento;
  - Via Fardella / viali '50–'70: intonaci panna, pesca tenue, ocra, grigio-pietra, rivestimenti travertino/klinker ai piani terra;
  - Casa Santa / Fontanelle / Periferia: palazzine residenziali mediterranee coerenti con i colori reali dei quartieri.
- **Altezze fuori LiDAR**: stimare in modo più fedele le altezze degli edifici Microsoft Footprints (`11.719`, oggi spesso al default `6,5 m`) usando `building:levels` OSM ove presenti e distribuzione realistica per tipologia/area d'impronta (es. condomini vs villette).

Vincoli: +0 draw call; fonti 100% lecite (ODbL / CC BY 4.0 / foto proprie utente; niente texture da Mapillary CC BY-SA, niente Google); nessun calo fps.

Fatto quando:
- scatti prima/dopo su Via Fardella, Lungomare, Casa Santa, una chiesa non-landmark e un edificio pubblico (nessuna saracinesca fuori posto, palette varia e realistica);
- misure `?misura` senza regressioni;
- `npm run build`, `npm run build:hd` e `npm test` passano.

## Comments

### 2026-12-14: parte Via Fardella fatta nel ticket 71 (zona 3)

`FACADES_NEW` (città nuova, x −1000..1200) ora usa le tinte campionate dalle foto Commons di Via Fardella e Piazza Vittorio
Emanuele (tabella in `docs/research/71-fardella.md`). Le chiese, gli edifici civici e quelli storici (`k` h/v/t) erano già
senza negozi nello shader (`isFormal` in `facades.ts`). Restano da fare: il centro storico, Casa Santa, `building:colour`, le altezze
fuori dal LiDAR e la facciata dedicata per le chiese senza modello.
