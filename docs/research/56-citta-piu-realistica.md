# Ricerca — Ticket 56: Città più realistica (Trapani, Casa Santa, Erice)

Data: 2026-12-13  
Fonti analizzate: `public/data/fardella.json` (`2.929 KB`), `public/data/dem.bin` (`2.289 KB`), `public/data/salita.bin` (`327 KB`), 33 tessere LiDAR MASE PST-A 2 m (`~/dati/lidar-trapani/tif/`, CC BY 4.0), query live Overpass OpenStreetMap (ODbL, bbox `[38.0060, 12.4920, 38.0480, 12.6060]`), scatti reali del gioco (`844×390`).

---

## 1. Censimento dei 10 gruppi richiesti

| # | Voce richiesta | Stato attuale nel gioco (scatto) | Dati presenti oggi su OSM (Overpass) | Cosa manca | Approccio consigliato | Fonti e licenze |
|---|---|---|---|---|---|---|
| 1 | **Benzinai** | Salvati in `pois` come generici `'g'` (nessuna pensilina né colonnine; `01-benzinaio.png`) | **21** `amenity=fuel` (lungo Fardella, Mattarella, Lungomare, Casa Santa, Marsala) | Pensiline, colonnine, isole di rifornimento, totem prezzi, marchi inventati (niente loghi Q8/Esso/IP/Eni) | **Procedurale OSM** (`BatchedMesh` / `InstancedMesh`, +1 draw call) | OSM (ODbL) + livree inventate (come ticket 47) |
| 2 | **Stadio Provinciale e campetti** | Spianata grigia anonima allo Stadio (`02-stadio.png`) e vuoto sabbioso al Campo CONI sul Lungomare (`03-campetto.png`) | **2** `leisure=stadium` (`Stadio Polisportivo Provinciale` `(1821,-1049)`, `PalaIlio` `(48,539)`) + **84** `leisure=pitch`/`sports_centre` (`31` calcio, `9` tennis, `9` padel, `4` basket, `1` atletica Campo CONI, `1` pattinodromo, ecc.) — oggi **non scaricati** da `fetch-osm.mjs` | Modello dello Stadio Provinciale (tribune, curve, prato, torri faro); scarico `pitch` da OSM e rendering procedurale di campi da calcio/tennis/padel/basket/atletica (righe, porte, recinzioni) | **Stadio Provinciale (+ PalaIlio): Blender dedicato**; **84 campetti + Campo CONI: procedurale OSM** | OSM (ODbL) + LiDAR 2 m (CC BY 4.0) + Blender proprio |
| 3 | **Villa Margherita e Villa Pepoli** | Semplici poligoni prato `greens` (`k='p'`) con pochi alberi sparsi (`04-villa-margherita.png`, `05-villa-pepoli-annunziata.png`) | `way/58288977` **Villa Regina Margherita** `(-788, 210)`, `way/105490997` **Villa Pepoli** `(1408, 26)` + altri 62 parchi/giardini (Balio, San Cusumano, Martogna, Giardino degli Aromi) | Viali interni in ghiaia/pietra, muro/recinzione storica con cancelli, aiuole, fontana/laghetto, fitta chioma di ficus e palme | **Procedurale OSM** potenziato (viali, aiuole, recinzione, densità alberi) + piccoli arredi | OSM (ODbL) + LiDAR DSM-DTM per chiome (CC BY 4.0) |
| 4 | **Chiese** | **6** modelli Blender (`San Lorenzo`, `Gesuiti`, `Purgatorio`, `Sant'Agostino`, `Badia Nuova`, `Duomo Erice`); le altre **58** (`k='h'`) sono scatole `facades.ts` senza campanile né croce (`05-villa-pepoli-annunziata.png`) | **64** `place_of_worship` / `building=church|...` (**35** con nome a Trapani/Casa Santa, **29** Erice/senza nome) | Modelli dedicati per le 4–5 chiese più riconoscibili fuori dal set attuale (**Santuario dell'Annunziata**, **Basilica di San Nicolò**, **San Domenico**, **San Pietro**, **Sacro Cuore / Ausiliatrice**); profilo architettonico dedicato (timpano/croce, niente serrande negozi) per le altre chiese `k='h'` | **Ibrido**: 4–5 chiese maggiori in **Blender**; le restanti 50+ con variante facciata dedicata in `facades.ts` | OSM (ODbL) + LiDAR 2 m (CC BY 4.0) + foto utente/Commons per riferimento a occhio |
| 5 | **Cittadella della Salute** | Palazzine residenziali beige generiche con persiane verdi e piazzale grigio (`06-cittadella.png`), appiattite a `0 m` (quota reale `20,7 m`) | Su OSM oggi c'è `way/137082746` **Ospedale Sant'Antonio Abate** `(2181, -963)`, mentre la **Cittadella della Salute** (Viale della Provincia 2 / Via Cesarò 125, `x∈[1650,1950], z∈[-1550,-1180]`) **non è taggata per nome** | Riconoscibilità del comprensorio sanitario (Palazzo Verde, padiglioni storici, muro di cinta su Via Vecchia Martogna, accesso e insegna sanitaria) + Ospedale Sant'Antonio Abate distinto dalle case | **Blender leggero / sagome dedicate** per Palazzo Verde e ingresso Cittadella + tag `k='v'` (civico/sanitario, zero serrande) | OSM (ODbL, integrabile) + LiDAR 2 m (CC BY 4.0) + Blender proprio |
| 6 | **Carcere (Pietro Cerulli)** | Blocco basso anonimo **con saracinesche di negozi al piano terra** (`07-carcere.png`), appiattito a `0 m` (quota reale `14,6 m`) | `way/243766050` **Casa Circondariale Pietro Cerulli** `(1648, -1874)` (`amenity=prison`) | Muro di cinta continuo in cemento (6–7 m), torrette/garitte d'angolo, corpi detentivi grigio-ocra senza negozi/balconi residenziali | **Blender dedicato** (o geometria recinto + corpi dedicata) + esclusione negozi | OSM (ODbL) + LiDAR 2 m (CC BY 4.0) + Blender proprio |
| 7 | **Spiagge** | 5 fasce sabbiose beige piatte (`08-spiaggia.png`), stacco secco sul muretto, niente battigia/vegetazione dunale | **6** `natural=beach` (`5` way già in `fardella.json`: Mura di Tramontana, 2 tratti Lungomare, San Giuliano nord, Caletta San Liberale; + 1 nodo). Litorale San Giuliano solo parzialmente mappato | Raccordo sabbia-acqua-schiuma, vegetazione costiera, continuità spiaggia San Giuliano | **Già coperto dal Ticket 58** (costa, spiaggia, vegetazione, acqua) — da coordinare senza duplicare | OSM (ODbL) + Sentinel-2 / WorldCover (CC BY 4.0) |
| 8 | **Centro storico più definito** | Lastricato in pietra e tufo dorato presenti, ma solo `501` poligoni (isolati monolitici fusi), solo `7` tetti a falde, intonaco ocra uniforme e spigoli piatti (`09-centro-storico.png`) | `363` edifici OSM + `138` impronte LiDAR (`100%` coperto dal LiDAR 2 m) | Suddivisione degli isolati lunghi in singole unità edilizie tramite discontinuità nDSM LiDAR 2 m, tetti a falde/terrazze, cornicioni, maggiore varietà toni tufo/calce/ocra e slarghi storici | **Pipeline LiDAR + `facades.ts` / `city.ts`** (no nuovi GLB pesanti) | LiDAR MASE 2 m (CC BY 4.0) + OSM (ODbL) |
| 9 | **Altimetria di tutta la città** | **81,7%** dell'area urbana e **87,3%** dei punti stradali urbani schiacciati a `y = 0` dal `LIFT = 25` in `src/terrain.ts` | `dem.bin` (TINITALY 10 m) copre già l'intera città (`x∈[-3200,9800]`), e le 11 tessere LiDAR DTM 2 m coprono Trapani fino a Casa Santa | Ripristinare il dislivello reale in città (Annunziata `15,7 m`, Carcere `14,6 m`, Cittadella `20,7 m`, Stadio `20,9 m`, Casa Santa `25→182 m`) senza rompere banchine/porto né far esplodere i difetti stradali | **Fusione LiDAR DTM 2 m in `dem.bin` + abbassamento `LIFT`** (vedi §2) | TINITALY/1.1 (CC BY 4.0) + LiDAR MASE DTM 2 m (CC BY 4.0) |
| 10 | **Palazzi veri e colori fedeli** | `19.197` edifici con palette procedurale molto chiara/uniforme (`10-palazzi-colori.png`); **`0`** edifici con colore reale | **`0`** `building:colour`, **`0`** `roof:colour`, **`0`** `building:material` su tutta Trapani/Erice; solo `76` `building:levels` e `22` `height` | Colori facciate fedeli per micro-quartiere/tipologia + supporto `building:colour`/`roof:colour` reali dove mappati; stop saracinesche su edifici non commerciali (carcere, chiese, ospedali, ville) | **Pipeline OSM (`building:colour`) + `facades.ts` per sotto-quartieri + contributo da foto utente / Mapillary→OSM** (vedi §3) | OSM (ODbL), foto proprie utente (libere), Mapillary CC BY-SA **solo** per derivare tag verso OSM |

---

## 2. Altimetria di tutta la città — Misure e costi

### Stato attuale
- `public/data/dem.bin` (`2.289 KB`, griglia `1301×901` passo `10 m`) copre già tutta Trapani, Casa Santa e Monte Erice.
- In `src/terrain.ts` (`const LIFT = 25`), ogni quota `≤ 25 m slm` viene forzata a `0`:
  - **81,7%** della terraferma urbana (`x ∈ [-2600, 3200], z ∈ [-1800, 1500]`) è oggi piatta.
  - **74,7%** delle strade totali (`1.872` su `2.507`) e **87,3%** dei punti stradali urbani (`x < 3200`) sono a `y = 0`.
  - Dislivelli reali oggi completamente cancellati: Santuario Annunziata / Villa Pepoli **`15,7 m`**, Carcere **`14,6 m`**, Cittadella della Salute **`20,7 m`**, Stadio Provinciale **`20,9 m`**.

### Confronto scenari `LIFT` (calcolato sulle `2.507` strade reali, `377,1 km`)

| Scenario `LIFT` | Strade 3D (`hill`) | % strade 3D | Lunghezza 3D | Celle `640 m` attive | Δ chunk Jolt heightfield | Peso stimato `salita.bin` | Draw call WebGL2 | Rischio banchine/centro storico |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`25 m` (oggi)** | 635 | 25,3% | 134,0 km | 167 | `0` | `327 KB` | `0` (base) | Nullo (ma città piatta) |
| `10 m` | 1.355 | 54,0% | 249,0 km | 194 | `+27` | `~608 KB` | `+0` | Basso (recupera Stadio/Cittadella/Annunziata/Carcere) |
| `5 m` | 1.699 | 67,8% | 296,3 km | 207 | `+40` | `~723 KB` | `+0` | Basso-medio |
| **`4 m` (consigliato)** | **1.750** | **69,8%** | **304,1 km** | **210** | **`+43`** | **`~743 KB`** | **`+0`** | **Basso: centro storico (`2,1–2,7 m`), Fardella (`1,6–2,7 m`) e banchine porto restano raccordati a `0 m` mentre tutta la salita urbana (Annunziata, Carcere, Cittadella, Stadio, Casa Santa, Fontanelle) prende vita** |
| `3 m` | 1.877 | 74,9% | 317,7 km | 217 | `+50` | `~776 KB` | `+0` | Medio (tocca i bordi di Fardella e Villa Margherita) |
| `0 m` (tutta fino al mare) | 2.507 | 100,0% | 377,1 km | 244 | `+77` | `~921 KB` | `+0` | **Alto**: ogni vicolo del centro storico (4–6 m) genera scarpate `roadnet.ts` (`REACH = 48 m`) e va riprogettato il raccordo tra `land` piatto, banchine `SEA_Y = -0.8`, moli e `dem.bin` |

### Note tecniche e LiDAR DTM 2 m
- **Draw call**: `coarseBatch` e `fineBatch` (pool fisso `FINE_POOL = 20`) sono già `BatchedMesh`: passare da `167` a `210–244` celle aggiunge **`+0` draw call su WebGL2** e al più `+1..2` su WebGPU solo dove visibili.
- **RAM fisica Jolt**: `+43` chunk statici `64×64` a `LIFT = 4 m` pesano `~0,7 MB` (trascurabile nei 128 MB di Jolt).
- **Precisione LiDAR DTM 2 m vs TINITALY 10 m**: nei punti urbani il LiDAR MASE 2 m corregge errori di TINITALY fino a `13 m` in prossimità di grandi fabbricati/scavi (es. Cittadella `6,5 m` LiDAR vs `19,7 m` TINITALY dove TINITALY 10 m includeva volumi edilizi; Via Fardella `1,6 m` LiDAR vs `2,7 m` TINITALY). **Fondere il LiDAR DTM 2 m nei nodi urbani di `dem.bin`** costa **`0 KB`** extra su `dem.bin` e rimuove dossi fantasma in città!
- **Raccomandazione**: fondere il LiDAR DTM 2 m in `dem.bin` + abbassare `LIFT` a **`4 m`** (o **`3,5 m`**), salvando la piana portuale/centro storico da falsi gradini sulle banchine e portando subito in 3D il 70% della rete e tutti i dislivelli percettibili (Annunziata, Carcere, Cittadella, Stadio, Casa Santa). Eventuale passo successivo a `0 m` solo dopo aver rifatto il raccordo banchine/vicoli.

---

## 3. Palazzi veri e colori fedeli — Analisi per quartiere

### Copertura attuale (`public/data/fardella.json`: `19.197` edifici)

| Quartiere / Zona | Totale edifici | Da OSM | Da LiDAR 2 m (`l:1`) | Da Microsoft (`m:1`) | Dentro copertura LiDAR 2 m | Chiese (`k='h'`) | Tetti a falde (`rf`) | Altezza media |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Centro storico (`x < -900`)** | 501 | 363 | 138 | 0 | **100%** (501) | 21 | 7 | 13,3 m |
| **Via Fardella e fascia centrale** | 1.691 | 627 | 1.064 | 0 | **100%** (1.691) | 5 | 0 | 11,2 m |
| **Casa Santa / Stadio / Cittadella** | 5.123 | 552 | 2.266 | 2.305 | **69,7%** (3.573) | 5 | 4 | 8,3 m |
| **Trapani sud / Fontanelle / Periferia** | 3.337 | 605 | 851 | 1.881 | **69,5%** (2.318) | 3 | 20 | 7,8 m |
| **Erice borgo e monte (`x ≥ 4200`)** | 8.545 | 1.012 | 0 | 7.533 | **0%** (0) | 24 | 3 | 4,8 m |
| **Totale** | **19.197** | **3.159** | **4.319** | **11.719** | **42,1%** (8.083) | **58** | **34** | — |

### Diagnosi dei buchi e dei colori
1. **Altezze**: dove il LiDAR copre (`8.083` edifici, tutta Trapani centro + Fardella + metà Casa Santa/sud), le altezze sono già reali al decimetro (`build-edifici-lidar.mjs`). Fuori dal volo LiDAR (`11.114` edifici tra Casa Santa est, periferia sud-est ed Erice), il `90%+` proviene da Microsoft Footprints con altezza stimata o default `6,5 m` (su OSM solo `76` edifici hanno `building:levels` e `22` hanno `height`).
2. **Isolati del centro storico**: `501` poligoni per l'intera Trapani vecchia sono pochi (~3× meno dei corpi reali) perché su OSM molti isolati sono un singolo blocco continuo; si possono spezzare automaticamente lungo i salti dell'nDSM LiDAR 2 m (soglia `1,5 m`) senza nuovi asset.
3. **Colori delle facciate (`0` su OSM)**:
   - Su OSM oggi ci sono **`0` tag `building:colour`**, **`0` `roof:colour`**, **`0` `building:material`**.
   - **Verifica legale Mapillary (CC BY-SA 4.0)**:
     - **NO texture / ritagli fotografici** nel gioco (clausola virale ShareAlike incompatibile con gioco commerciale + privacy/proprietà).
     - **SÌ derivazione metadati verso OSM**: l'eccezione ufficiale OSM di Mapillary consente di leggere colori e piani dalle foto stradali e inserirli come tag `building:colour` / `roof:colour` / `building:levels` su OpenStreetMap, per poi reimportarli via `fetch-osm.mjs` sotto ODbL!
   - **Strategia consigliata a 3 livelli (100% lecita, +0 draw call)**:
     1. **Supporto pieno `building:colour` e `roof:colour`** in `fetch-osm.mjs` → `city.ts` (già predisposto in `fetch-osm.mjs`, ma da attivare su tutti gli edifici e alimentare via foto proprie dell'utente o mappatura OSM nei viali di gara: Via Fardella, Lungomare, Centro storico).
     2. **Palette cromatica fedele per micro-quartiere e tipologia** in `facades.ts` (es. tufo caldo/ocra/giallo Palermo/rosa antico/bianco calce nel centro storico; intonaci anni '50-'70 panna/pesca/ocra/grigio-verde su Via Fardella; palazzine popolari/moderne a Casa Santa e Fontanelle; niente bianco uniforme ovunque).
     3. **Stop falsi negozi**: disabilitare le vetrine/saracinesche procedurali su edifici `k='h'` (chiese), `k='v'` (ospedali, scuole, uffici pubblici), `k='i'` (capannoni), carcere e ville.

---

## 4. Classificazione luoghi notevoli: Blender vs procedurale OSM

| Gruppo | Strategia | Budget stimato (tri / draw call) | Motivazione |
|---|---|---|---|
| **Stadio Polisportivo Provinciale** (+ **PalaIlio**) | **Blender dedicato** (GLB in `src/landmarks.ts`) | `~2,2k` tri · `+1` draw call (solo in vista) | Forma unica (tribune coperte, curve, torri faro, campo verde) impossibile da rendere bene con scatole OSM |
| **Carcere Pietro Cerulli** | **Blender dedicato** (recinto + torrette + corpi) | `~1,2k` tri · `+1` draw call | Identità fortissima su Viale della Provincia / San Giuliano; va sostituito il blocco attuale coi negozi |
| **Cittadella della Salute** (Palazzo Verde + padiglioni) & **Ospedale Sant'Antonio Abate** | **Blender leggero** (Palazzo Verde + corpo ospedale) + recinto procedurale | `~1,8k` tri · `+1` draw call | Complesso simbolo di Casa Santa subito sopra lo Stadio |
| **4–5 chiese maggiori mancanti** (`Santuario dell'Annunziata`, `San Nicolò`, `San Domenico`, `San Pietro`, `Sacro Cuore`) | **Blender dedicato** (stile ticket 18, materiale TSL condiviso) | `~1,5k` tri cad. · `+0/+1` draw call (materiale condiviso) | Monumenti di riferimento visibili lungo i viali principali e nel centro storico |
| **Altre ~50 chiese (`k='h'`)** | **Procedurale** (`facades.ts`: timpano, portale, niente negozi) | `+0` tri · `+0` draw call | Troppe per modellarle tutte a mano; basta togliere le serrande e dare una facciata coerente |
| **21 benzinai (`amenity=fuel`)** | **Procedurale OSM** (pensilina, colonne, pompe, totem con 3–4 marchi inventati) | `~3k` tri totali · `+1` `BatchedMesh` | Ripetitivi e geometrici: 1 kit procedurale copre tutti i 21 punti di Trapani/Casa Santa |
| **84 campetti + Campo CONI** (`leisure=pitch`) | **Procedurale OSM** (rettangolo campo + righe + porte/reti + recinzione; pista rossa al Campo CONI) | `~4k` tri totali · `+1` `BatchedMesh` | Impronte già precise in OSM; il Campo CONI è proprio sul circuito di gara del Lungomare |
| **Villa Margherita e Villa Pepoli** | **Procedurale OSM** (viali ghiaia/pietra, muro perimetrale/cancelli, aiuole, fontana, ficus/palme densi) | `~2k` tri · `+0/+1` draw call | Parchi grandi guidati dai poligoni e dai sentieri OSM già presenti |
| **Spiagge** | **Ticket 58** (già aperto) | — | Trattato in modo organico con costa, sabbia, vegetazione dunale e acqua |

---

## 5. Proposta di suddivisione in ticket task ordinati

Numerazione proposta dopo i ticket `63–65` già presenti nella cartella `.scratch/inzaiamo-v1/issues/`:

1. **Ticket 66 — Luoghi procedurali da OSM: benzinai, campetti sportivi e ville storiche** *(priorità 1: massimo impatto su tutta la città e sui circuiti di gara esistenti, zero Blender, solo `fetch-osm.mjs` + un modulo procedurale leggero)*
   - Scarico `amenity=fuel` (21), `leisure=pitch`/`sports_centre` (84, incluso Campo CONI) e sentieri/viali interni di `Villa Margherita` e `Villa Pepoli`.
   - Pensiline/colonnine benzinai con marchi inventati (stile ticket 47), campetti con manto/righe/porte/pista atletica, ville storiche con viali, recinzione, fontana e ficus/palme.
2. **Ticket 67 — Landmark Blender dedicati: Stadio Provinciale, Carcere, Cittadella della Salute e chiese maggiori** *(priorità 2: completa i punti di riferimento iconici di Casa Santa e Trapani)*
   - Modelli GLB leggeri (`scripts/build-landmarks.py`, master in `assets/master/models/`) per **Stadio Polisportivo Provinciale**, **PalaIlio**, **Carcere Pietro Cerulli**, **Cittadella della Salute / Ospedale Sant'Antonio Abate**, e **5 chiese principali** (`Santuario dell'Annunziata`, `San Nicolò`, `San Domenico`, `San Pietro`, `Sacro Cuore`).
3. **Ticket 68 — Altimetria urbana estesa a Trapani e Casa Santa** *(priorità 3: restituisce i 15–25 m di salita verso Annunziata, Carcere, Cittadella, Stadio e Casa Santa)*
   - Fusione del **LiDAR MASE DTM 2 m** nei nodi urbani di `dem.bin` (`+0 KB`), abbassamento `LIFT` da `25 m` a `~4 m` (o `3,5 m`, salvando centro storico/banchine), rigenerazione `salita.bin` (`~740 KB`), verifica difetti di rete e `npm test`.
4. **Ticket 69 — Centro storico più definito** *(priorità 4: qualità architettonica nel percorso di gara del Centro storico)*
   - Suddivisione degli isolati monolitici di Trapani vecchia (`x < -900`) tramite discontinuità nDSM LiDAR 2 m, tetti a falde/cornicioni, maggiore articolazione dei vicoli e delle piazze.
5. **Ticket 70 — Palazzi veri e colori fedeli per quartiere** *(priorità 5: fedeltà cromatica e pulizia delle facciate)*
   - Palette cromatica fedele per micro-quartieri e tipologie edilizie in `facades.ts`, stop serrande/negozi su edifici pubblici/chiese/carcere/ospedali, supporto pieno e arricchimento di `building:colour` / `roof:colour` da OSM (e da eventuali foto dell'utente o mappatura OSM via Mapillary).

*(Le **spiagge** restano nel [ticket 58](file:///home/cla_san/repo/workspaceVS/Inzaiamo/.scratch/inzaiamo-v1/issues/58-costa-spiaggia-acqua.md) già aperto.)*
