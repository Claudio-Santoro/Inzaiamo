# Città fedele alla mappa: zone vuote, funivia e strade

Type: task
Status: claimed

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
