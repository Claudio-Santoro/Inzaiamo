# Pipeline città OSM → (Blender) → GLB

Ticket wayfinder 02 · ricerca del 2026-12-02 · fonti primarie in fondo, numerate [n].
Domanda: qual è la pipeline più affidabile per trasformare un'area OSM in una città giocabile in GLB, con budget mobile, LOD, streaming a chunk e licenze?

## TL;DR

- **Non mettere Blender al centro della pipeline di massa.** La geometria della città resta **generata in codice** come oggi (deterministica, scriptabile, già funzionante), ma viene **precotta offline in GLB per chunk** e compressa con gltfpack (meshopt + KTX2).
- **Blender 5.2 si usa come banco d'arte**: trim sheet delle facciate, monumenti riconoscibili (landmark), arredo urbano. Si lancia headless con `blender -b -P script.py` [17].
- **Blosm free** (GPL, attivo, già usato su Blender 5.3) e **OSM2World** (MIT, riga di comando, glTF, texture CC0) sono i due candidati per i tetti e l'arredo: vanno provati sul bbox di Fardella con una prova di un giorno. **Blosm Pro non serve.**
- **ODbL**: la città renderizzata è un *Produced Work* (licenza libera, basta l'attribuzione). Il JSON OSM che serviamo pubblicamente (`public/data/*.json`) invece è un *Derivative Database*: va dichiarato sotto ODbL e va offerto il metodo di estrazione (lo script) [6][7][8].

## 1. Opzioni a confronto

| Opzione | Cosa importa | Headless / CLI | Licenza | Blender 5.x |
|---|---|---|---|---|
| **Blosm free** 2.8.2 | Edifici con `height`/`building:levels` e "molte forme di tetto" (hipped solo su pianta quadrangolare); strade, sentieri e ferrovie come **curve con larghezza**; vegetazione e acqua come poligoni; terreno ~30 m. Solo materiali diffusi semplici [2][3] | Non documentato, ma il codice ha l'operatore `bpy.ops.blosm.import_data`, la proprietà `commandLineMode` e l'import da file `.osm` locale (`osmSource="file"`) [4] | GPL-3.0-or-later [4] | Manifest con `blender_version_min = "4.5.0"`; bug segnalato su 5.3 e corretto in 2.8.2 (nov 2026) [4][5] |
| **Blosm Pro** (premium) | Come il free, più: materiali e UV, texture di facciata tileable, finestre illuminate, alberi 3D, bake delle texture, immagini satellitari [2] | Come il free | Sorgente GPL per i clienti [1]. La licenza delle texture incluse non è chiarita | Come il free |
| **BlenderGIS** 2.2.14 | Edifici estrusi da `height` / `building:levels` (piatti, nessuna forma di tetto); strade importate come linee [11] | Solo GUI; in Blender 5.2 il "Get OSM" va in errore 406 sull'Overpass predefinito (issue aperta, c'è un workaround) [12] | GPL-3.0 [10] | `min (2, 83, 0)`; ultimo commit dicembre 2025 [10][11] |
| **OSM2World** 0.4.0 / ultima build | Oltre 250 chiavi e tag OSM: Simple 3D Buildings, `roof:shape`, materiali, alberi, panchine, lampioni, bollard, fermate [13][14] | Sì: `osm2world -i in.osm -o out.gltf` (anche `.glb`); serve Java 17 o superiore [14]. Esiste anche come libreria JVM o JS [13] | Codice MIT [13]; stile, texture e modelli CC0 / pubblico dominio (ambientCG) [15] | Non usa Blender |
| **osm2streets** | Solo strade: poligoni di corsie e incroci, unione delle carreggiate, marciapiedi "agganciati" alla strada. Esporta GeoJSON [16] | Libreria Rust/WASM [16] | Apache-2.0 [16] | Non usa Blender. Ultimo push ottobre 2025 [16] |
| **Codice nostro** (oggi `src/city.ts`) | Strade a nastro (senza incroci né marciapiedi), edifici estrusi piatti con colore per vertice, collisioni in un'unica mesh Jolt | Totale (Node) | Nostra | Non usa Blender |

Osservazioni:
- **Strade** (la cosa che conta di più in un racing): nessun addon Blender produce incroci puliti né marciapiedi. Blosm free dà curve con un profilo [3]; BlenderGIS dà solo linee [11]. L'unico strumento pensato per questo è osm2streets [16], altrimenti si scrive in codice nostro.
- **Tetti**: è il punto forte di Blosm free [3] e di OSM2World [14]. Le nostre estrusioni piatte vanno bene per Trapani; per Palermo, Napoli e Roma serviranno almeno tetti a falde e cupole per i landmark, fatti a mano in Blender.
- **Blosm include anche l'import dei Google 3D Tiles** [1][4]: per il vincolo di PRODUCT.md quella modalità non va mai usata.
- **Licenze degli strumenti**: la GPL dell'addon non si estende ai file che produce ("The output of a program is not, in general, covered by the copyright on the code of the program") [18]. Fanno eccezione gli asset dell'addon copiati dentro l'output, cioè le texture di Blosm Pro, la cui licenza non è pubblicata. Le texture di OSM2World sono invece CC0 [15].

## 2. Licenza dei dati OSM (ODbL 1.0)

- **Produced Work** = "a work (such as an image, audiovisual material, text, or sounds) resulting from using the whole or a Substantial part of the Contents". **Derivative Database** = "any translation, adaptation, arrangement, modification" del database [6].
- **Share-alike (4.4)** vale per i Derivative Database usati pubblicamente. Secondo la 4.5 creare un Produced Work "does not create a Derivative Database" [6]. Le FAQ OSMF lo dicono in chiaro: "You can license a Produced Work under any terms you like" e "Most uses of OSM are as Produced Works". Tra i casi d'uso elencano "Computer games and simulations" [8].
- **Avviso (4.3)**: chi usa pubblicamente un Produced Work deve accompagnarlo con un avviso che renda noto che i dati sono sotto ODbL [6].
- **Accesso (4.6)**: se il Produced Work deriva da un *Derivative Database*, chi lo riceve deve poter avere, gratis se la distribuzione è via internet, il database derivato oppure "the method of making the alterations" [6]. Le FAQ confermano che bisogna fornirli su richiesta [8].
- **I nostri asset restano nostri**: i dati non-OSM in un Collective Database (auto, texture, audio) si licenziano "under any terms you like" [8].
- **Zona grigia**: secondo la linea guida OSMF un'opera "intended for extracting the original data" è un database, non un Produced Work [7]. Una GLB serve a renderizzare, quindi è un Produced Work. Il JSON in `public/data/` invece è un estratto di dati, quindi è un database (servito pubblicamente: 4.2 avviso + licenza, 4.4 share-alike).
- **Attribuzione nei giochi** [9]: può stare in "a splash screen on application startup" oppure "in the game view, during gameplay, on the credits page, in the menu". Deve nominare OpenStreetMap e l'ODbL; "© OpenStreetMap contributors" è accettato, ed è consigliato un link a openstreetmap.org/copyright. Può comparire e poi chiudersi dopo 5 s, purché le informazioni di licenza restino raggiungibili (ad esempio con un pulsante "(i)" o dalla voce "About").

**Per Inzaiamo**:
1. Scritta di attribuzione con link nel menu e nei crediti, e scritta breve all'avvio.
2. Dichiarare il JSON e le GLB derivate "ODbL © OpenStreetMap contributors".
3. Rendere pubblico `scripts/fetch-osm.mjs` (o il bake) come "metodo" previsto dalla 4.6.

Questo non è un parere legale.

## 3. Budget mobile

Non esistono budget ufficiali "per telefono nel browser". Il riferimento primario più vicino sono le linee guida Meta per Quest, che è un SoC mobile Snapdragon ma usato in VR, cioè con rendering stereo a 72 Hz e in nativo [19]:

| Dispositivo | Draw call "busy" | Draw call "light" | Triangoli/frame |
|---|---|---|---|
| Quest 1 | 50-150 | 200-400 | 350k-500k |
| Quest 2 / Pro | 80-200 | 400-600 | 750k-1M |
| Quest 3 / 3S | 200-300 | 700-1000 | 1.3M-1.8M |

Nel browser ogni draw call costa di più che in nativo (passa per WebGL/WebGPU), e un "telefono medio" è più vicino a un Quest 1 o 2 che a un Quest 3. Le skill locali (fonte secondaria, senza riferimenti) indicano per il mobile circa 100-300k triangoli visibili e meno di 100-200 draw call.

**Budget proposto da misurare sul telefono (HUD fps)**:
- Scena visibile ≤ 300k triangoli, ≤ 100 draw call, di cui la città ≤ 40.
- Chunk di città ≤ 30k triangoli in LOD0.
- 1-2 materiali per tutta la città: un trim sheet o atlante condiviso, colore per vertice per variare.
- Texture totali ≤ ~64 MB di VRAM.

**Texture**: JPEG, PNG e WebP "Does not stay compressed in memory". KTX2/Basis invece "stays compressed on the GPU". Nell'esempio Khronos un modello passa da 96 MB a 21 MB di GPU [20]. Conto a mano su una 2048² con mipmap: RGBA8 ≈ 22 MB; ASTC 4×4 (8 bpp) ≈ 5,6 MB; ETC1 (4 bpp, da ETC1S) ≈ 2,8 MB. Regola Khronos: **ETC1S** per basecolor a tinte piatte, **UASTC** per normal map, ORM e texture ricche di dettaglio [20]. `KTX2Loader` transcodifica Basis nel formato GPU supportato dal dispositivo [22].

## 4. Chunk, LOD e streaming

**Bake offline, una volta per città.** Si divide l'area in una griglia di **256 m**, lo stesso `chunkSize` di `createHeightfieldRing` in `src/physics/jolt-world.js`. Ogni chunk diventa una GLB con:
- `buildings` (1 mesh, materiale facciate);
- `roads` (1 mesh: carreggiata, marciapiedi, aree verdi in un atlante);
- `props` (istanze);
- `collision` (mesh semplificata, non renderizzata);
- `LOD1` (gltfpack `-si`).

Gli edifici che attraversano un bordo si assegnano al chunk del loro baricentro.

**Compressione**: gltfpack unisce le mesh per ridurre le draw call, semplifica (`-si R`), comprime con meshopt (`-cc`), quantizza (`KHR_mesh_quantization`) e converte le texture in KTX2 (`-tc`) [21]. Three.js richiede `GLTFLoader.setMeshoptDecoder` [21]. La procedura è già descritta nella skill `glb-web-export`.

**Three.js**:
- `LOD.addLevel(object, distance, hysteresis)` per chunk, con isteresi contro lo sfarfallio [23]: LOD0 entro ~300 m, LOD1 oltre, niente oltre la nebbia.
- `BatchedMesh` serve per "a large number of objects with the same material but with different geometries", riduce le draw call e fa frustum culling per oggetto (`perObjectFrustumCulled`) [24]. È adatto a riunire tutti i chunk caricati in 1 draw call per materiale.
- Per oggetti identici (lampioni, alberi, auto parcheggiate) basta `InstancedMesh`.
- Partire con una mesh per chunk e passare a BatchedMesh solo se le draw call misurate superano il budget.

**Jolt**:
- Un **MeshShape statico per chunk**. MeshShape è "mostly used for static geometry" [25].
- Si costruisce con `createStaticMeshQueued({ key: chunk })` + `pumpMeshQueue(1)` (una shape per frame) e si ritira con `retireBody`, che `jolt-world.js` ha già. Basta copiare il pattern raggio/`keepRadius` di `createHeightfieldRing`.
- Jolt raccomanda di aggiungere i corpi in batch ("Always use the batch adding functions when possible!") e offre `AddBodiesAbort`/`RemoveBodies` per lo "streaming in level sections" [25]. Con pochi corpi per chunk il percorso attuale basta.
- La collisione usa la mesh `collision`: impronte estruse senza tetti né cornicioni. La strada resta il piano o l'heightfield.

**Streaming**: si caricano i chunk entro un raggio di 2 (5×5 = 1,28 km di lato) in ordine di distanza, al massimo 1 al frame. Le GLB vanno nel precache del service worker solo per la città selezionata.

## 5. Raccomandazione per Inzaiamo

Pipeline "**codice-first, Blender come banco d'arte**":
1. **Estrazione**: `fetch-osm.mjs` per città: bbox, Overpass e salvataggio del JSON grezzo, conservando i tag (`roof:shape`, `building:levels`, `sidewalk`, `landuse`, `leisure=park`). Per città grandi passare da equirettangolare a UTM, come dice già il commento `ponytail`.
2. **Bake in Node** (`scripts/bake-city.mjs`), con la logica spostata da `src/city.ts`:
   - strade con incroci e marciapiedi (valutare osm2streets);
   - edifici con UV in metri per il trim sheet e tetti piatti o a falde;
   - aree verdi;
   - mesh di collisione.
   Il risultato si scrive in GLB per chunk (gltf-transform, già usato dalla skill `glb-web-export`).
3. **Compressione**: `gltfpack -cc -tc` più un report di triangoli e draw call per chunk, che fallisce oltre budget.
4. **Blender 5.2 headless** (`blender -b -P`) solo per gli asset d'arte: trim sheet, landmark (Torre di Ligny, cattedrale…), arredo. Si esportano come GLB istanziabili e il bake li posiziona tramite i loro ID OSM.
5. **Runtime**: griglia di chunk, `LOD` + nebbia, `InstancedMesh` per l'arredo, Jolt `MeshShape` per chunk con ritiro a budget, attribuzione ODbL nell'HUD e nel menu.

**Perché non Blosm come pipeline principale**:
- produce curve di strade senza incroci [3];
- l'automazione da CLI non è documentata [3];
- è un addon GPL che gira solo dentro Blender su Windows, mentre noi lavoriamo da WSL;
- la Pro aggiunge proprio le texture "generiche" che vogliamo sostituire con un trim sheet mediterraneo [2].

**Perché non OSM2World subito**: è il candidato più forte (CLI, glTF, MIT/CC0, tetti e arredo) [13][14][15]. Però non sappiamo quante draw call, materiali e triangoli produce, né che aspetto ha, quindi va provato prima.

## Cosa resta da decidere

1. **Prova OSM2World vs Blosm free vs nostro codice** sul bbox di Fardella: triangoli, materiali e draw call dopo gltfpack, resa dei tetti, tempo di generazione. Serve Java 17 e Blender da Windows.
2. **Strade**: scriverle in codice nostro o adottare osm2streets (WASM, Apache-2.0, poco attivo da ottobre 2025).
3. **Budget veri**: telefono di riferimento (modello) e misura fps/draw call con un chunk 5×5 reale.
4. **Dimensione dei chunk** (256 m?) e raggio di caricamento rispetto alla velocità massima.
5. **Stile delle facciate**: trim sheet fatto a mano oppure texture CC0 (ambientCG / OSM2World).
6. **Licenza**: dove pubblicare JSON e script come "metodo" ODbL (repo pubblico o pagina crediti).

## Fonti

1. Blosm, README: https://github.com/vvoovv/blosm
2. Blosm, Premium version: https://github.com/vvoovv/blosm/wiki/Premium-version
3. Blosm, Documentation: https://github.com/vvoovv/blosm/wiki/Documentation
4. Blosm, branch `release` (`blender_manifest.toml`, `__init__.py`, `gui/__init__.py`): https://github.com/vvoovv/blosm/tree/release
5. Blosm, issue #729 (Blender 5.3, risolta in 2.8.2): https://github.com/vvoovv/blosm/issues/729
6. ODbL 1.0, testo legale: https://opendatacommons.org/licenses/odbl/1-0/
7. OSMF, Produced Work Guideline: https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline
8. OSMF, Licence and Legal FAQ: https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ
9. OSMF, Attribution Guidelines: https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
10. BlenderGIS, repo (GPL-3.0): https://github.com/domlysz/BlenderGIS
11. BlenderGIS, importer OSM: https://github.com/domlysz/BlenderGIS/blob/master/operators/io_import_osm.py
12. BlenderGIS, issue #1058 (Blender 5.2): https://github.com/domlysz/BlenderGIS/issues/1058
13. OSM2World, README e sito: https://github.com/tordanik/OSM2World · https://osm2world.org/
14. OSM2World, wiki OSM (CLI, Java 17, tag): https://wiki.openstreetmap.org/wiki/OSM2World
15. OSM2World default style (CC0): https://github.com/tordanik/OSM2World-default-style
16. osm2streets: https://github.com/a-b-street/osm2streets
17. Blender Manual, Command Line Arguments: https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html
18. GNU GPL FAQ, output dei programmi GPL: https://www.gnu.org/licenses/gpl-faq.html#WhatCaseIsOutputGPL
19. Meta, Unity performance (budget Quest): https://developers.meta.com/horizon/documentation/unity/unity-perf/
20. Khronos, KTX Artist Guide: https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md
21. gltfpack README: https://github.com/zeux/meshoptimizer/blob/master/gltf/README.md
22. three.js, KTX2Loader: https://threejs.org/docs/pages/KTX2Loader.html
23. three.js, LOD: https://threejs.org/docs/pages/LOD.html
24. three.js, BatchedMesh: https://threejs.org/docs/pages/BatchedMesh.html
25. Jolt Physics, documentazione: https://jrouwe.github.io/JoltPhysics/index.html
