# Città e strade fedeli zona per zona, ricostruite su riferimenti fotografici

Type: task
Status: claimed

## Question

Richiesta dell'utente del 2026-12-14, dopo la revisione del ticket 67: "migliora la mappa della città, recupera tramite Google Maps o altre fonti con ricerche Google le immagini di ogni parte della città, e affidati ad esse per ricostruire la città in maniera fedele, come hai fatto per Cittadella della Salute e Stadio Provinciale". Aggiunta dell'utente: "il 71 serve anche a migliorare le strade, che al momento alcune sono sbagliate".

### Il metodo che ha funzionato nel 67 (da ripetere)
1. **Cercare** il luogo (ricerca web; Google Maps per capire dov'è e com'è orientato).
2. **Trovare riferimenti utilizzabili**: foto Wikimedia Commons (API `list=search&srnamespace=6`, scaricabili con `Special:FilePath/<file>?width=1000`), piantine ufficiali (es. la piantina ASP della Cittadella), pagine Wikipedia e degli enti, foto proprie dell'utente.
3. **Confrontare con i dati del gioco**: mappa dall'alto di `public/data/fardella.json` (strade con nome, edifici numerati, campi), rasterizzata con Playwright. Così si è visto che la Cittadella era a est di Viale della Provincia e non nel riquadro del 56, e che la piantina ASP era ruotata di 90°.
4. **Correggere nel gioco** con il mezzo più leggero:
   - poligoni di zona (`ISTITUTI` in `src/landmarks.ts`) per tinte e tipo di edificio;
   - `places.ts` per i campi;
   - Blender (`scripts/build-landmarks.py`) solo per i monumenti.
   I colori vanno presi dalle foto, compensando lo scurimento dell'export glTF.
5. **Verificare** con scatti dall'alto e a livello strada (`tmp-vista/shotxy.mjs`) messi accanto alle foto di riferimento.

### Licenze (vincolanti, vedi ticket 56 e `CLAUDE.md`)
- **Google Maps, Street View e Google Immagini**: solo per **trovare e guardare** (dov'è un edificio, quanti piani ha, di che colore è a occhio). Non si scaricano immagini Google nel repository, non si ricalcano contorni, non si usano come texture, non si usano le Google 3D Tiles.
- Le foto che si salvano o si citano devono avere una licenza libera:
  - Wikimedia Commons (citare il file);
  - documenti pubblici degli enti, solo come riferimento;
  - foto dell'utente.
- Mapillary (CC BY-SA): solo per ricavare metadati, niente texture.
- I dati geometrici restano OSM (ODbL) e LiDAR. Si correggono, non si sostituiscono con geometrie copiate da Google.

### Strade
Le strade vengono tutte da OSM via `scripts/fetch-osm.mjs`, senza correzioni locali: quello che è sbagliato su OSM è sbagliato nel gioco. Per ogni zona bisogna:
- **chiedere all'utente** quali strade sa che sono sbagliate (le conosce dal vivo) e partire da quelle;
- **confrontare a occhio la rete OSM con Google Maps e Street View e con le foto**, controllando:
  - strade che mancano o che non esistono più;
  - sensi unici sbagliati;
  - larghezze e numero di corsie;
  - forma di incroci e rotatorie;
  - strade pedonali o ZTL trattate come carrabili;
  - strade che passano dentro edifici o piazze;
  - nomi;
  - quote e rilevati: `level()` comprende i rilevati, e c'erano strisce sul campo polivalente a (2204, −1094);
- **correggere**:
  - in locale, con una semplice tabella di correzioni per `way id` in `fetch-osm.mjs`, con il motivo e la fonte accanto a ogni voce;
  - le stesse correzioni si possono poi portare su OSM (ODbL), ma solo dall'utente o con il suo permesso: modificare OSM è un'azione pubblica;
  - mai ricalcare i tracciati da Google;
- **verificare la rete**:
  - `node scripts/verifica-rete.mjs` sulla zona: i difetti non devono aumentare (oggi 1050 su tutta la città);
  - `npm run salita` per riscrivere `salita.bin`;
  - `npm run determinismo`: se cambia `REF`, va spiegato perché;
  - i piloti delle gare che passano nella zona (SP31, Casa Santa) arrivano in fondo;
  - checkpoint e percorsi delle gare ancora validi.

### Zone, una per sessione (ordine proposto, da confermare)
1. **Centro storico**: Corso Vittorio Emanuele, Via Garibaldi, Torre di Ligny, Mura di Tramontana, Piazza Mercato del Pesce. Si fa insieme al ticket [69](69-centro-storico-definito.md).
2. **Lungomare Dante Alighieri / Tramontana**: fronte mare, colori dei palazzi, arredo.
3. **Via Fardella e viali**: Piazza Vittorio Emanuele, Villa Margherita, Via Giovan Battista Fardella. Si fa insieme al ticket [70](70-palazzi-colori-fedeli.md).
4. **Porto e stazione marittima**: Molo Ronciglio, Piazza Garibaldi, Stazione FS.
5. **Rione Palme / Borgo Annunziata**: Santuario e via Conte Agostino Pepoli.
6. **Casa Santa e Fontanelle**: stadio e Cittadella (già fatti, 67), ospedale, PalaIlio, quartieri residenziali.
7. **Erice borgo e salita**: porta, mura elimo-puniche, Castello di Venere, Chiesa Madre.

Per ogni zona:
- elencare le strade sbagliate (dall'utente e dal confronto) e correggerle come sopra;
- censire i 5–15 punti più riconoscibili;
- per ognuno, una foto di riferimento con fonte e licenza in un report `docs/research/71-<zona>.md`;
- scatto del gioco a confronto e correzioni.

Vincoli:
- `?misura` dentro il budget (≤ 100 draw call, ≤ 688k triangoli; ultimo valore a Fardella 643k / 99), fps reali sul telefono;
- collisioni pulite sui percorsi di gara;
- testi IT + EN se compaiono nomi o insegne nel gioco;
- attribuzione OSM sempre visibile.

Fatto quando:
- ogni zona ha il suo report con riferimenti e licenze, l'elenco delle strade corrette (way id, cosa era sbagliato, fonte), gli scatti prima/dopo accanto alle foto, e le correzioni applicate;
- la verifica della rete non peggiora e i piloti delle gare della zona arrivano in fondo;
- `npm run build`, `npm run build:hd` e `npm test` passano a ogni zona.

## Comments

### 2026-12-14: zona 3, Via Fardella e viali (fatta per prima, scelta dell'utente)

Report: [`docs/research/71-fardella.md`](../../../docs/research/71-fardella.md) (riferimenti e licenze, punti riconoscibili, strade, colori).
Strade segnalate dall'utente: nessuna.

- **Monumenti nuovi** (Blender, `scripts/build-landmarks.py -- statua tritone caduti ausiliatrice`, fusi nelle mesh di zona, +0 draw call):
  statua di Vittorio Emanuele II e Fontana del Tritone in Piazza Vittorio Emanuele, Monumento ai Caduti in Piazza Vittorio Veneto
  (con collisioni: `solid` in `LANDMARKS`), Chiesa di Maria Ausiliatrice su Via Fardella. Colori dalle foto, compensati per il
  doppio passaggio in lineare dell'export glTF (`lite()`).
- **Spartitraffico di Via Fardella: ficus, non palme** (confermato dall'utente). Le palme del ticket 35 venivano dal video, che
  riprende Mattarella e Manzoni; le foto Commons del 2013 e del 2016 e i filari OSM `broadleaved` danno ficus su Fardella. Ficus
  da viale a scala 0,75 ogni ~7 m (`streets.ts` `VIALI_A_FICUS`, `vegetation.ts`); palme su Corso Mattarella invariate.
- **Strade**: nessuna way mancante, nessun senso unico diverso da OSM. Errore trovato: le corsie del parcheggio sul tetto del
  multipiano di Piazza Martiri d'Ungheria (`layer=1`, way 327481532, 327481534, 1464316358) stavano a terra, dentro l'edificio.
  `fetch-osm.mjs` ora salta le strade sopra il suolo che non sono ponti, e in `fardella.json` sono tolte le strade 1251-1252.
- **Colori (ticket 70, parte Fardella)**: `FACADES_NEW` dalle foto: bianco caldo, crema, giallo paglia, ocra, beige ocra,
  rosa antico, mattone raro.
- Verifiche:
  - `npm run salita`: difetti da 1050 a 1048;
  - `npm run determinismo`: Chromium = WebKit identici al bit; `REF` `a7da9ddf84941999` → `120b285d9b2ca5bd`. Con i dati
    delle strade di prima l'impronta è la stessa, quindi la cambiano le nuove collisioni (ficus sullo spartitraffico ogni 7 m
    invece delle palme ogni 3,6 m, e i monumenti), non le strade tolte;
  - pilota sulla gara del Lungomare (`tmp-vista/gara.mjs "v=62&boost"`): arriva in fondo (184 s). Si blocca solo nei punti già
    noti del ticket 65, (−686, 51) e (−17, −16);
  - `?misura` (Medio): Fardella 643k → 667k tri, 99 draw; Villa Margherita 685k → 688k, 87 draw (al limite, per i
    monumenti); Erice invariata. Al primo giro i ficus portavano Fardella a 708k: ora hanno 6 ciuffi e 2 rami (prima 12 e 4)
    e la chiesa ha i fianchi più semplici (532 tri);
  - `npm run build` e `npm run build:hd` passano;
  - `npm test`: 6 su 7. Va in timeout solo il test di guida, come prima di questo ticket (ticket 65); la verifica della
    rete passa (1048 difetti).
- Prossime zone: centro storico (con il ticket 69, più Palazzo delle Poste e Palazzo D'Alì in Piazza Vittorio Veneto), lungomare, porto e stazione, ecc.
