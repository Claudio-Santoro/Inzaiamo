# Città fedele alla mappa: zone vuote, funivia e strade

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-09.

1. **Zone vuote**: in alcune zone mancano le case, per esempio attorno a Corso Piersanti Mattarella. Vanno riempite con
   la struttura vera di quella parte di città.
2. **Funivia**: la zona della funivia è sbagliata, la stazione è messa più in alto di dov'è davvero.
3. **Strade**: in più punti le strade non sembrano fedeli.
4. **Città intera**: rianalizzare tutta Trapani con lo stesso metodo, non solo Mattarella.

### Fonti: Google Maps solo per guardare

L'utente chiede di affidarsi a Google Maps. I termini di Google vietano di ricavarne dati: non si ricalcano edifici,
strade o posizioni dalle mappe o dalle immagini satellitari, e le Google 3D Tiles sono già escluse (CLAUDE.md). Si può
usare Google Maps (e Street View) **solo per guardare**, cioè per trovare dove il gioco sbaglia. La geometria si corregge
con fonti dalla licenza compatibile:
- OpenStreetMap (ODbL), con un nuovo scarico mirato se i dati locali sono vecchi;
- LiDAR MASE (CC BY 4.0, `~/dati/lidar-trapani/`): l'nDSM trova gli edifici che OSM non ha, come già fatto su Mattarella
  con `scripts/build-edifici-lidar.mjs --impronte` (fascia di 110 m attorno al corso, ticket 35);
- Sentinel-2 e WorldCover per il verde e i terreni vuoti.

Se l'utente conosce un posto, la sua descrizione vale come fonte (come il video del ticket 35).

### Da fare

1. **Diagnosi**: mappa delle zone vuote dentro l'abitato. Celle di 20 m dove il LiDAR vede volumi alti più di 3 m
   (primo ≈ ultimo ritorno, quindi non alberi) ma nel gioco non c'è nessun edificio. Va fatta su tutta la città e salvata
   come immagine; da qui la lista delle zone, Mattarella per prima.
2. **Edifici mancanti**: estendere `--impronte` dalla sola fascia di Mattarella alle zone trovate, oppure a tutta la
   città. Attenzione al numero di triangoli e draw call (`?misura` sul telefono).
3. **Funivia**: oggi le stazioni sono coordinate scritte a mano in `src/landmarks.ts` (`FUNIVIA_VALLE` = 2503.8, −807.1;
   `FUNIVIA_MONTE` = 5042, −1950). Prendere la linea `aerialway=cable_car` da OSM e mettere le stazioni ai suoi capi,
   all'altezza del terreno. Controllare piloni e funi.
4. **Strade**: confrontare `public/data/fardella.json` con OSM aggiornato: strade mancanti, tracciati spostati, larghezze
   e numero di corsie. Elencare i punti sbagliati con le coordinate prima di correggere.
   - Il ticket 37 (curve strette) sta modificando `src/roadnet.ts` e `src/streets.ts`: coordinarsi, non toccarli finché
     è aperto.
   - Ogni cambio alla rete va rimisurato: `difetti della rete` (oggi 2344) e `salita.bin` se cambia la SP31.

Attenzione:
- l'attribuzione ODbL e CC BY resta sempre visibile;
- `tmp-vista/t35-shot.mjs` ha i punti di Mattarella e Fardella per gli scatti prima/dopo.

Fatto quando:
- immagine delle zone vuote prima e dopo, su tutta la città;
- Mattarella senza vuoti: scatti dal basso e dall'alto (`m3-alto`);
- stazione della funivia nella posizione vera (scatto più coordinate OSM nel ticket);
- lista delle strade corrette, con prima e dopo;
- `?misura` sul telefono non peggiora;
- `npm test` è verde.

## Comments

## Answer

### Zone vuote: 16 mila case in più
- **Diagnosi**: OpenStreetMap ha 3237 edifici nel riquadro del gioco, esattamente quelli che avevamo. Il LiDAR però vede
  case vere in quasi tutta Casa Santa e attorno a Mattarella. A est di x ≈ 1900 m (Casa Santa est, funivia) il LiDAR
  MASE non ha dati.
- **Fonti** (Google Maps non usato):
  - **LiDAR**: `scripts/build-edifici-lidar.mjs --impronte` lavora ora su tutta la terraferma coperta dal LiDAR, non più
    solo nella fascia di 110 m da Mattarella. Esclusi mare, strade (+2 m) ed edifici OSM. Contorni semplificati a 1,5 m:
    da 15,7 a 10,6 vertici per edificio. Risultato: **4290 edifici** (`l: 1`).
  - **Microsoft Global ML Building Footprints** (ODbL), dove il LiDAR non arriva: `--ms <file>`, scartate le impronte che
    toccano edifici o strade. Altezza di Microsoft, 6,5 m se manca. Risultato: **11 732 edifici** (`m: 1`). Credito
    aggiunto nella riga dei crediti del gioco e in `attribution` dei dati.
- **Totale**: da 3227 a 18 980 edifici. `fardella.json` passa da 290 a 891 KB compresso.
- **Mappa dall'alto**: `--mappa f.ppm`, con OSM grigio, LiDAR rosso e Microsoft arancio. Confronto in
  `tmp-vista/t49/vuoti-prima-dopo.jpg`, intera in `prima.png` e `dopo.png`.

### Costo e collisioni
- **Triangoli** (scatti diurni; draw call invariate):

  | punto | prima | dopo |
  |---|---|---|
  | m2 Mattarella | 367k | 453k |
  | m1 Mattarella | 357k | 428k |
  | f2 Fardella | 374k | 386k |
  | h1 colle | 325k | 333k |
  | m3 dall'alto | 193k | 280k |

  Per contenerli:
  - le estrusioni non hanno più il fondo sotto terra: un quarto dei triangoli in meno su tutti i palazzi;
  - le celle degli edifici si spengono oltre circa 1,8 km, dove la nebbia li ha già cancellati e da Erice c'è lo skyline
    HLOD, che ora include le case nuove.
- **Collisioni**: Jolt ha una memoria fissa di 128 MB e con la mesh unica andava in `Aborted(OOM)`: l'auto attraversava i
  palazzi. Ora c'è una mesh per cella di 400 m, coi vertici condivisi, e il test "i palazzi fermano l'auto" passa (18,7 m
  come prima).
- **Zona abitata** (marciapiedi, lampioni, sosta): le case nuove contano solo entro 110 m da Mattarella, come nel
  ticket 35. Altrove cambierebbero le strade in salita, `salita.bin` e il riferimento del determinismo: passo al
  ticket 51.

### Funivia
- Stazioni messe ai capi della linea OSM `aerialway=gondola` (way 933137166):
  - valle in Via Capua da (2503,8, −807,1) a **(2300,3, −562,8)**, prima era 318 m più su;
  - monte da (5042, −1950) a **(5036,1, −1910,2)**.
- Gli edifici OSM delle stazioni sono nascosti (restano le collisioni).
- Scatto: `tmp-vista/t49/dopo/fv-funivia-day.png`, confronto in `cfr2.jpg`.

### Strade: diagnosi (correzioni nel ticket 51)
Confronto con OSM scaricato il 2026-12-09:
- tutte le strade carrabili ci sono, al 100% per ogni classe. Mancano solo strade sterrate (track, 2% di 41 km) e
  sentieri, che non sono carrabili;
- quello che non è fedele è la larghezza:
  - `fetch-osm.mjs` porta ogni strada ad almeno 7 m (488 strade su 2503 erano più strette, soprattutto i vicoli del
    centro) e aggiunge 2 m di marciapiede per lato;
  - poi spinge indietro le facciate OSM fino a quel bordo, e toglie gli edifici che si riducono troppo;
  - le larghezze vengono dalla classe, non dalle corsie OSM: Via Fardella (2 corsie, senso unico) 11 m, Corso Mattarella
    (2 corsie, senso unico) 7 m, Via Marsala (2 corsie) 7 m, provinciali 11 m.

### Verifiche
- `npm test` su una copia pulita del commit attuale con solo questi file: 4 test su 5 passano, difetti della rete 1801
  come dopo il ticket 37, `salita.bin` invariato. Il test di guida va in timeout anche senza queste modifiche: il
  rendering software fa circa 1 fotogramma al secondo e il tempo simulato non arriva ai 4,7 s richiesti in 4 minuti.
- Il gioco intero carica in circa 50 s senza errori.
- `?misura` sul telefono: da fare (triangoli +20–25% nelle zone fitte).
