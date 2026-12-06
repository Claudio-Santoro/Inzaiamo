# Prompt — Città e vegetazione realistiche (Trapani ed Erice)

Rendi **Trapani ed Erice** davvero realistiche, vive e riconoscibili per chi ci guida ogni giorno: non più solo volumi estrusi con facciate uniformi e alberi stilizzati, ma edifici veri, negozi reali al piano terra, case residenziali curate, palazzi storici, locali, botteghe, arredo urbano italiano, porto vivo, pavimentazioni locali e **vegetazione mediterranea e urbana fedele alla realtà** per ogni quartiere e versante.

### 1. Riferimento reale e vincoli di licenza (`PRODUCT.md` / `CLAUDE.md`)
- Usa **Google Maps / Street View**, **Mapillary**, **Panoramax** e **Wikimedia Commons** **esclusivamente come riferimento visivo** per osservare dal vivo com'è fatta davvero la città e il suo verde:
  - **Via Fardella**: viale commerciale lungo e vivo, palazzine anni '50-'70 di 4–8 piani, vetrine al piano terra, tende parasole, insegne negozi/bar/farmacie, balconi lunghi e ringhiere, condizionatori e parapetti in terrazza, semafori agli incroci principali, strisce pedonali, fermate bus, auto parcheggiate ai lati larghi e alberature/aiuole verso Piazza Vittorio Emanuele;
  - **Centro storico (Corso Vittorio Emanuele, Via Torrearsa, Piazza Mercato del Pesce, Mura di Tramontana, Villa Margherita)**: **basolato in pietra chiara/grigia** (non asfalto nero), palazzi barocchi e ottocenteschi in tufo dorato, portoni ad arco, balconi in ferro battuto su mensole, cornicioni scolpiti, botteghe e locali, facciate delle chiese storiche ancora mancanti (oltre a San Lorenzo e Gesuiti già in `src/landmarks.ts`), e il verde monumentale di **Villa Margherita** (ficus secolari, palme, aiuole, viali alberati);
  - **Lungomare Dante Alighieri, Viale Regina Elena & Porto**: fronte mare, mura e bastioni, edifici portuali/stazione marittima, stabilimenti/chalet costieri, **filari reali di palme** (palme delle Canarie / Washingtonia) e oleandri lungo il lungomare, e **porto vivo** (barche, pescherecci e aliscafi ormeggiati, banchine, bitte e fari d'imboccatura);
  - **Casa Santa, SP31 & Borgo di Erice**: palazzine residenziali mediterranee con intonaci caldi, **muretti a secco/recinzioni** e giardini privati (agrumi, ulivi, buganvillee/oleandri) a Casa Santa; tornanti della SP31 con **fichi d'India, agavi, macchia mediterranea, uliveti, cipressi, muretti a secco e la Pineta di Martogna**; **acciottolato/basolato ericino**, case basse in conci di pietra, archi, portoni in legno, coppi siciliani, vasi in terracotta e il **Giardino del Balio** (pini, cipressi e lecci secolari) a Erice.
- **Vincoli inderogabili:** vietato estrarre/scaricare dati, geometrie, texture o 3D Tiles da Google Maps; vietati marchi/loghi commerciali reali protetti (per negozi, bar, farmacie, panifici, tabacchi, bus usa insegne tipiche italiane/siciliane credibili ma di fantasia o generiche). Tutti i dati geografici restano **OpenStreetMap (ODbL)**, **LiDAR MASE (CC BY 4.0)** ed **ESA WorldCover (CC BY 4.0)**.

### 2. Arricchimento dati reali da OpenStreetMap (`scripts/fetch-osm.mjs`)
- Estendi l'estrazione OSM (`public/data/fardella.json`) per leggere e conservare in modo compatto i tag reali utili a distinguere edifici, strade e verde urbano senza gonfiare il peso di avvio:
  - **edifici:** tipo edificio (`building=residential|apartments|commercial|retail|church|industrial|civic|...`, `historic=*`, `roof:shape`, `building:colour`);
  - **POI reali al piano terra:** `node`/`way` con `shop=*`, `amenity=cafe|restaurant|bar|pharmacy|bank|fuel|...`, mappandoli sull'edificio o sul fronte strada corrispondente così i negozi compaiono **davvero** dove esistono (es. Via Fardella, Corso Vittorio Emanuele, Via Torrearsa) e non a caso;
  - **viabilità e arredo reale:** `surface=*` (asfalto vs basolato/paving_stones/cobblestone), `highway=traffic_signals` (semafori), `highway=bus_stop` (fermate bus), moli/banchine del porto (`man_made=pier|breakwater`, `harbour=*`), muretti (`barrier=wall|retaining_wall`);
  - **verde urbano reale:** `natural=tree`, `natural=tree_row`, `leisure=park|garden`, `landuse=grass|forest|orchard` (con eventuali `species`/`genus`/`leaf_type`) per piazzare palme, filari, parchi (Villa Margherita, Giardino del Balio) e aiuole nelle posizioni reali della città.
- Mantieni intatte le altezze LiDAR MASE (`scripts/build-edifici-lidar.mjs`) e la compatibilità con `public/data/salita.bin`.

### 3. Salto di realismo su edifici, strade, vita urbana e vegetazione (`src/facades.ts`, `src/city.ts`, `src/streets.ts`, `src/signage.ts`, `src/vegetation.ts`, `src/landmarks.ts`)
Lavora su cinque livelli combinati, tutti compatibili con **WebGPU + WebGL2** e con le 3 atmosfere (`Pomeriggio / Tramonto / Sera bagnata` tramite `nightMix`):
1. **Pavimentazioni reali per quartiere, segnaletica locale e semafori (`src/streets.ts`, `src/signage.ts`)**:
   - Differenzia il manto stradale in TSL per zona/tag OSM: asfalto usurato con segnaletica orizzontale e **strisce pedonali zebrate** su Via Fardella/Lungomare, **basolato in pietra chiara/grigia** nel centro storico (Corso Vittorio Emanuele, Via Torrearsa), **acciottolato/selciato ericino** nel borgo di Erice.
   - Aggiungi **semafori veri** (con lanterne emissive) agli incroci principali di Via Fardella e **cartelli direzionali locali** (*Centro Storico, Porto / Imbarco Egadi, Funivia, Erice Vetta, Saline*) dentro l'atlante di `src/signage.ts` per orientarsi a colpo d'occhio ad alta velocità.
2. **Facciate TSL ricche, negozi e atmosfera notturna (`src/facades.ts`)**:
   - Vetrine negozi verosimili al piano terra con **interior mapping / profondità finta** (vetro riflettente di giorno, interni caldi e insegne accese di sera che si riflettono sull'asfalto bagnato di `Sera bagnata`), distinte per categoria reale (bar/caffè, abbigliamento, alimentari/panificio, farmacia con croce verde emissiva, uffici/banche) vs saracinesche chiuse e portoni residenziali.
   - Maggiore varietà architettonica per le case: finestre con stipiti, persiane aperte/socchiuse/chiuse con variazione per piano, balconi differenziati, intonaci invecchiati, dettagli di gronda/attico e **luci calde variate alle finestre di sera**.
3. **Volumetria 3D urbana, micro-arredo, auto parcheggiate e porto vivo (in `BatchedMesh`, solo grafica)**:
   - Sui fronti edifici principali: **tende parasole** dei negozi, **insegne fascia/bandiera** (atlante canvas unico, emissive di sera), **balconi/mensole o cornicioni sporgenti** sui viali principali, **tetti/parapetti/cisterne/antenne** variati.
   - Micro-arredo lungo i marciapiedi larghi (mai in carreggiata): **pensiline bus**, panchine, fioriere in pietra, dehors davanti ai bar, dissuasori/cestini; **muretti a secco siciliani e recinzioni** lungo Casa Santa e la SP31.
   - **Auto parcheggiate** (mesh low-poly riusati in `BatchedMesh`, solo grafica) in file ordinate solo lungo i bordi larghi di Via Fardella e Lungomare, rigorosamente fuori dalle corsie di guida, per eliminare l'effetto "città deserta".
   - **Porto di Trapani vivo:** barche, pescherecci e aliscafi ormeggiati lungo le banchine, bitte e fari rosso/verde d'imboccatura visibili dal Lungomare e dal centro.
4. **Vegetazione realistica e fedele alla realtà (`src/vegetation.ts` + verde urbano)**:
   - Evolvi l'attuale `src/vegetation.ts` (oggi solo 5 specie low-poly a icosaedri sui versanti di Erice/Martogna) verso una resa davvero naturale: sostituisci le chiome poliedriche piatte con **fogliame organico stratificato / card fogliari con alpha-cutout morbido o cluster scolpiti con normali sferiche**, corteccia credibile, variazione cromatica per esemplare/stagione, traslucenza del sole sulle chiome e leggera animazione del vento nei vertici in TSL (deterministica e coerente tra WebGPU e WebGL2).
   - Aggiungi le **specie locali reali mancanti** dove esistono davvero: **palme** (Lungomare Dante Alighieri, Viale Regina Elena, piazze), **ficus monumentali e alberi da parco** (Villa Margherita, Giardino del Balio), **oleandri fioriti e siepi/aiuole** (spartitraffico, rotonde, lungomare), **fichi d'India** e cespugli fioriti (scarpate SP31 e versante sud), oltre a migliorare **pini domestici/marittimi, cipressi, ulivi, macchia mediterranea e agavi**.
   - Distribuisci il verde usando insieme **OSM reale** (alberi singoli, filari, parchi, giardini, uliveti) ed **ESA WorldCover + quota/pendenza**, rispettando rigorosamente le distanze da carreggiata, marciapiedi stretti ed edifici (mai rami/tronchi in strada) e mantenendo LOD fluido (`nearBatch` 3D dettagliato → `farBatch` leggero in lontananza).
5. **Edifici iconici, chiese chiave e illuminazione architetturale (`src/landmarks.ts` / Blender)**:
   - Completa gli edifici più riconoscibili lungo i percorsi principali (es. chiese del centro storico come Purgatorio/Badia Nuova/Sant'Agostino, Palazzo d'Alì / Senatorio, Mura di Tramontana, eventuali dettagli delle saline), mantenendo ≤ 15k triangoli per landmark e conservando i sorgenti master in `assets/master/models/` (piano APK HD in `docs/apk-hd-plan.md`).
   - Aggiungi **fari architetturali dal basso** (luce calda emissiva/gradient in TSL, costo quasi zero) sui landmark principali di notte (San Lorenzo, Gesuiti, Torre di Ligny, Castello di Venere).

### 4. Vincoli tecnici e prestazioni (mobile-first)
- **Collisioni e fisica 60 Hz invariate:** tutti i dettagli sporgenti (tende, insegne, balconi, dehors, arredo, auto parcheggiate, barche) e tutta la vegetazione devono essere **solo grafici**, fuori dal collider statico degli edifici (`bGeo`), così determinismo e guidabilità restano identici al bit.
- **Budget stretto:** mantieni le draw call **≤ 100 su WebGPU** (~22–32 su WebGL2) raggruppando ogni nuova famiglia (dettagli urbani, arredo, parcheggi, barche, specie vegetali) in `BatchedMesh` + atlante condiviso, e resta entro **≤ 30k triangoli per riquadro edifici**.
- **Scalabilità (`src/graphics.ts`):** collega densità, dettaglio LOD e distanza di culling di dettagli urbani, auto parcheggiate e vegetazione a `cullScale` (così sul preset `low` mobile restano fluidi e su `high/ultra` / futuro APK HD brillano al massimo).
- Non usare `localStorage` diretto (usa `storage` da `src/platform.ts`). Non fare commit né deploy senza mia conferma.

### 5. Esecuzione a milestone indipendenti e verifica ("fatto quando")
Procedi **una milestone verificabile alla volta**, fermandoti per feedback/conferma tra un blocco e l'altro così il lavoro resta controllabile e pulito:
0. [x] **Diagnosi & scatti "prima"**: breve diagnosi dei 4 quartieri (Via Fardella, Centro storico + Villa Margherita, Lungomare/Porto, Casa Santa + SP31 + Borgo di Erice) + inquadrature **"prima"** di giorno e in `Sera bagnata` (incluse SP31 / Pineta di Martogna e Porto).
1. [x] **Milestone 1 — Dati OSM, pavimentazioni, semafori e segnaletica locale**: estrazione OSM estesa (`fetch-osm.mjs`), basolato centro storico / acciottolato Erice / strisce pedonali, semafori e cartelli direzionali locali.
2. [x] **Milestone 2 — Facciate TSL, negozi con interior mapping e notte**: vetrine per categoria reale, interni finti, persiane/intonaci variati, luci finestre e riflessi su `Sera bagnata`.
3. [x] **Milestone 3 — Volumetria 3D, micro-arredo, auto parcheggiate, muretti e porto vivo**: tende, insegne, balconi/cornicioni, pensiline/panchine/fioriere, auto in sosta sui bordi larghi, muretti a secco e barche/aliscafi al Porto in `BatchedMesh`.
4. [ ] **Milestone 4 — Vegetazione realistica urbana e montana**: upgrade organico di `src/vegetation.ts` + nuove specie locali (palme, ficus, oleandri, fichi d'India) guidate da OSM + ESA WorldCover (Villa Margherita, Lungomare, SP31, Giardino del Balio).
5. [ ] **Milestone 5 — Landmark extra e illuminazione architetturale**: completamento chiese/palazzi chiave + master Blender in `assets/master/models/` + luci notturne sui monumenti.

Per ogni milestone verifica con scatti **"dopo"** a confronto, misure di triangoli / draw call / peso gzip, `npm run build`, `npm test` e `npm run determinismo`.

---

### 6. Stato avanzamento (handoff — ripartire da Milestone 4)
- **Completate e committate in `46a12a6`** (`main`): **Milestone 0, 1, 2 e 3**.
  - **Dati OSM già arricchiti** in `public/data/fardella.json` (`269.0 KB` gzip; `scripts/fetch-osm.mjs --enrich` e `--greens`, altezze LiDAR MASE intatte, `public/data/salita.bin` aggiornato):
    - `roads[].surf`: `'p'` (259 basolato) / `'c'` (13 acciottolato);
    - `buildings[]`: `k` (tipo), `s` (categoria POI piano terra: `b/r/f/a/w/o/g`, 295 edifici), `c` (`building:colour`), `rf` (`'p'|'f'`);
    - `pois` (667), `signals` (16), `stops` (72), `piers` (46), `walls` (540);
    - **Pronti per Milestone 4**: `greens` (**148 aree verdi OSM**: `46` parchi/giardini `p` inclusi Villa Margherita e Giardino del Balio, `54` prati/aiuole `g`, `27` uliveti/frutteti `o`, `21` boschi `f`) e `treeKinds` (stringa 1 char per ciascuno degli `875` alberi in `trees`: `p` 59 palme, `f` 12 ficus, `o` 51 ulivi/agrumi, `b` 336 latifoglie, `n` 1 pino, `_` 416 generici).
  - **File già aggiornati**: `src/streets.ts`, `src/ground.ts` (fix `vertexColor().rgb` + `abs(normalWorld.y)` + basolato/acciottolato + riflessi bagnati), `src/terrain.ts`, `src/signage.ts` (atlante `5×5`, semafori emissivi + 5 cartelli direzionali locali), `src/facades.ts` (interior mapping 3D, croci farmacia, persiane aperte/socchiuse/chiuse), `src/urbanProps.ts` (5 `BatchedMesh` solo grafica: tende/insegne/balconi/antenne, micro-arredo, muretti a secco, porto vivo + fari rosso/verde, auto parcheggiate grafiche), `src/city.ts`.
- **Metriche verificate dopo M3** (WebGL2):
  - `npm run build` OK (`main-*.js` `21.63 KB` gz), `npm test` **5/5** (`difetti rete: 2307 ≤ 2500`, `salita.bin` aggiornato), `npm run determinismo` **identico al bit** su Chromium/Firefox/WebKit (`0f7bd86d20c3c653`).
  - Draw call: `24–33` WebGL2 (`01-fardella`: `379k` tri / `26` calls day, `395k` / `27` night; `02-centro`: `216k` / `27`; `04-lungomare`: `259k` / `27`; `05-porto`: `232k` / `24`; `08-erice`: `552k` / `30`).
- **Harness scatti a confronto (già pronto in `tmp-vista/`)**:
  - Avviare Vite su `:5173` (`npx vite --port 5173 --strictPort`), poi eseguire `node tmp-vista/citta-shot.mjs tmp-vista/citta-realistica/m4` (opzionale filtro comma-separated come 3° argomento).
  - Scatti di riferimento già presenti in `tmp-vista/citta-realistica/{prima,m1,m2,m3}/` (9 inquadrature × `day`/`night`, incluse `03-villa-margherita`, `04-lungomare`, `07-sp31-martogna`, `08-erice-borgo`).
- **Prossimo passo**: partire direttamente dalla **Milestone 4** (upgrade organico di `src/vegetation.ts` + sostituzione alberi icosaedrici e palme base in `src/city.ts`, prati/aiuole da `data.greens` a Villa Margherita e Giardino del Balio, filari di palme e oleandri sul Lungomare, fichi d'India su SP31, normali sferiche + traslucenza + vento TSL; lasciare invariati i collider esistenti dei tronchi OSM in `city.ts` per preservare il determinismo `0f7bd86d20c3c653`).
