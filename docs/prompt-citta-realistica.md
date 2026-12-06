# Prompt — Città realistica (Trapani ed Erice)

Rendi la città di **Trapani ed Erice** davvero realistica, viva e riconoscibile per chi ci guida ogni giorno: non più solo volumi estrusi con facciate uniformi, ma edifici veri, negozi reali al piano terra, case residenziali curate, palazzi storici, locali, botteghe e arredo urbano coerente per ogni quartiere.

### 1. Riferimento reale e vincoli di licenza (`PRODUCT.md` / `CLAUDE.md`)
- Usa **Google Maps / Street View**, **Mapillary**, **Panoramax** e **Wikimedia Commons** **esclusivamente come riferimento visivo** per osservare dal vivo com'è fatta davvero la città:
  - **Via Fardella**: viale commerciale lungo e vivo, palazzine anni '50-'70 di 4–8 piani, vetrine al piano terra, tende parasole, insegne negozi/bar/farmacie, balconi lunghi e ringhiere, condizionatori e parapetti in terrazza;
  - **Centro storico (Corso Vittorio Emanuele, Via Torrearsa, Piazza Mercato del Pesce, Mura di Tramontana)**: palazzi barocchi e ottocenteschi in tufo dorato, portoni ad arco, balconi in ferro battuto su mensole, cornicioni scolpiti, botteghe e locali, facciate delle chiese storiche ancora mancanti (oltre a San Lorenzo e Gesuiti già in `src/landmarks.ts`);
  - **Lungomare Dante Alighieri & Porto**: fronte mare, mura e bastioni, edifici portuali/stazione marittima, stabilimenti/chalet costieri;
  - **Casa Santa & Borgo di Erice**: palazzine residenziali mediterranee con intonaci caldi a Casa Santa; case basse in conci di pietra, archi, portoni in legno, botteghe tipiche e coppi siciliani a Erice.
- **Vincoli inderogabili:** vietato estrarre/scaricare dati, geometrie, texture o 3D Tiles da Google Maps; vietati marchi/loghi commerciali reali protetti (per negozi, bar, farmacie, panifici, tabacchi usa insegne tipiche italiane/siciliane credibili ma di fantasia o generiche). Tutti i dati geografici restano **OpenStreetMap (ODbL)** e **LiDAR MASE (CC BY 4.0)**.

### 2. Arricchimento dati reali da OpenStreetMap (`scripts/fetch-osm.mjs`)
- Estendi l'estrazione OSM (`public/data/fardella.json`) per leggere e conservare in modo compatto i tag reali utili a distinguere gli edifici senza gonfiare il peso di avvio:
  - tipo edificio (`building=residential|apartments|commercial|retail|church|industrial|civic|...`, `historic=*`, `roof:shape`, `building:colour`);
  - POI reali al piano terra (`node`/`way` con `shop=*`, `amenity=cafe|restaurant|bar|pharmacy|bank|fuel|...`), mappandoli sull'edificio o sul fronte strada corrispondente così i negozi compaiono **davvero** dove esistono (es. Via Fardella, Corso Vittorio Emanuele, Via Torrearsa) e non a caso.
- Mantieni intatte le altezze LiDAR MASE (`scripts/build-edifici-lidar.mjs`) e la compatibilità con `public/data/salita.bin`.

### 3. Salto di realismo su edifici, negozi e case (`src/facades.ts`, `src/city.ts`, `src/landmarks.ts`)
Lavora su tre livelli combinati, tutti compatibili con **WebGPU + WebGL2** e con le 3 atmosfere (`Pomeriggio / Tramonto / Sera bagnata` tramite `nightMix`):
1. **Facciate TSL ricche e leggibili (`src/facades.ts`)**:
   - Vetrine negozi verosimili al piano terra (vetro riflettente di giorno, interni caldi/profondità finta e insegne accese di sera), distinte per categoria reale (bar/caffè, abbigliamento, alimentari/panificio, farmacia con croce verde, uffici/banche) vs saracinesche chiuse e portoni residenziali.
   - Maggiore varietà architettonica per le case: finestre con stipiti, persiane aperte/socchiuse/chiuse con variazione per piano, balconi differenziati, intonaci invecchiati e dettagli di gronda/attico.
2. **Volumetria 3D urbana leggera (in `BatchedMesh`, solo grafica)**:
   - Spezza la piattezza delle scatole estruse aggiungendo geometrie 3D instanziate/batchate sui fronti principali visibili dai percorsi: **tende parasole** dei negozi, **insegne fascia/bandiera** (atlante canvas unico, emissive di sera), **balconi/mensole o cornicioni sporgenti** sui viali principali, **tetti/parapetti/cisterne/antenne** variati, e arredo davanti a bar/botteghe (es. dehors/fioriere solo dove il marciapiede è largo e mai in carreggiata).
3. **Edifici iconici e chiese chiave (`src/landmarks.ts` / Blender)**:
   - Completa gli edifici più riconoscibili lungo i percorsi principali (es. chiese del centro storico come Purgatorio/Badia Nuova/Sant'Agostino, Palazzo d'Alì / Senatorio, Mura di Tramontana, mulini delle saline se visibili), mantenendo ≤ 15k triangoli per landmark e conservando i sorgenti master in `assets/master/models/` (piano APK HD in `docs/apk-hd-plan.md`).

### 4. Vincoli tecnici e prestazioni (mobile-first)
- **Collisioni e fisica 60 Hz invariate:** tutti i dettagli sporgenti (tende, insegne, balconi, dehors) devono essere **solo grafici**, fuori dal collider statico degli edifici (`bGeo`), così determinismo e guidabilità restano identici al bit.
- **Budget stretto:** mantieni le draw call **≤ 100 su WebGPU** (~22–32 su WebGL2) raggruppando ogni nuova famiglia in `BatchedMesh` + atlante condiviso, e resta entro **≤ 30k triangoli per riquadro edifici**.
- **Scalabilità (`src/graphics.ts`):** collega densità/distanza di culling dei dettagli urbani a `cullScale` (così sul preset `low` mobile restano fluidi e su `high/ultra` / futuro APK HD brillano al massimo).
- Non usare `localStorage` diretto (usa `storage` da `src/platform.ts`). Non fare commit né deploy senza mia conferma.

### 5. Piano di lavoro e verifica ("fatto quando")
1. Prima fai una breve diagnosi dei 4 quartieri attuali (Via Fardella, Centro storico, Lungomare/Porto, Erice) e proponi il taglio concreto dei miglioramenti a più alto impatto visivo.
2. Scatta le inquadrature **"prima"** (di giorno e in `Sera bagnata`) su Via Fardella, Corso Vittorio Emanuele, Lungomare e Borgo di Erice.
3. Implementa a blocchi puliti (dati OSM → facciate/negozi TSL → dettagli 3D batchati → eventuali landmark).
4. Verifica con scatti **"dopo"** a confronto, misure di triangoli / draw call / peso gzip, `npm run build`, `npm test` e `npm run determinismo`.
