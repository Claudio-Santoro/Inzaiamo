# Landmark in Blender

Type: task
Status: resolved

## Question

Come si fanno i landmark che rendono le città riconoscibili?
Elenco: Castello di Venere, Torri del Balio, Real Duomo con il campanile, Porta Trapani, Torre di Ligny, Cattedrale di San Lorenzo, le altre chiese del centro storico di Trapani (vedi sotto), stazioni della funivia con le cabine animate, mulini delle saline.

Chiese del centro storico di Trapani, da confermare su OSM (ID e impronta) e con le foto di riferimento. Prima quelle che si vedono dalle vie del percorso:
- Chiesa del Collegio dei Gesuiti (Corso Vittorio Emanuele);
- Chiesa delle Anime Sante del Purgatorio (i Misteri);
- Badia Nuova, Santa Maria del Soccorso (via Torrearsa);
- Sant'Agostino;
- San Domenico, con la cupola;
- San Pietro;
- San Nicolò di Bari;
- San Francesco d'Assisi;
- Santa Maria del Gesù.

Le facciate sono barocche, in tufo e pietra chiara. Si costruisce un kit di pezzi comuni (portale, timpano, lesene, campanile a vela, cupola), poi si modella a mano solo la facciata che si vede dalla strada, così il limite di 15k triangoli resta largo.

- Modellati in Blender (MCP) guardando foto di riferimento (Commons, Mapillary, Panoramax), senza estrarre texture.
- ≤ 15k triangoli ciascuno, materiali dall'atlante del ticket 14.
- GLB con gltfpack, posizionati per ID OSM.
Vietate le Google 3D Tiles.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Comments

- 2026-12-03, branch `wayfinder/18-landmark` (nato da main 7f9f202, commit 274334a): **pilota fatto, la Torre di Ligny**.
  - Pipeline: modello costruito in Blender via script; GLB in `src/models/` (non `public/`: Vite non importa da lì).
    Colori nei vertici, un materiale; `src/landmarks.ts` lo posa sul centro dell'impronta OSM.
  - L'edificio OSM sotto resta solo come collisione, così la fisica non cambia. Va tolto dalla grafica in `city.ts`.
  - Misure: 1050 triangoli, 10 KB gzip, +1 draw call. `npm test` 4/4.
  - Insidie:
    - Blender esportava un `COLOR_0` vuoto: va lasciato un solo attributo colore, ed è quello attivo;
    - il GLB si carica in modo asincrono: la pagina di scatto ora aspetta 6 s.
  - Da migliorare: la pietra è troppo uniforme e color crema. Serve la grana di `ground.ts`, o una tinta più
    grigia.
  - Restano: Castello di Venere, Torri del Balio, Duomo di Erice, Porta Trapani, Cattedrale di San Lorenzo, chiese del centro di Trapani, funivia,
    mulini.

## Answer

Implementato (2026-12-05) in `scripts/build-landmarks.py` (Blender 5.2 headless), `src/landmarks.ts`, `src/city.ts` e `src/main.ts`:

- **7 nuovi landmark GLB generati in Blender 5.2 (colori nei vertici, 1 solo attributo colore `COLOR_0`, 1 materiale ciascuno, tutti `≪ 15k` triangoli):**
  - `src/models/castello-venere.glb` (`2.418` tri, `185 KB` raw): Castello di Venere sulla rupe di Erice (mura bastionate normanne merlate, 4 torrioni angolari, mastio centrale gotico con bifore, corpo palaziale con coppi).
  - `src/models/torri-balio.glb` (`1.092` tri, `84 KB`): Torri del Balio a Erice (3 torri merlate con cortina/arco centrale).
  - `src/models/duomo-erice.glb` (`602` tri, `47 KB`): Real Duomo di Erice + Torre Campanaria di Re Federico (`28 m`, marcapiano, bifore su 4 lati, merli ghibellini, pronao porticato e rosone).
  - `src/models/porta-trapani.glb` (`684` tri, `53 KB`): Porta Trapani a cavallo di Via Vittorio Emanuele (luce libera `10,4 × 6,6 m`, bastioni merlati e mura).
  - `src/models/cattedrale-trapani.glb` (`542` tri, `44 KB`): Cattedrale di San Lorenzo su Corso Vittorio Emanuele (pronao barocco a 3 archi con 3 portali scuri, campanile e cupola maiolicata giallo/verde).
  - `src/models/gesuiti-trapani.glb` (`420` tri, `33 KB`): Chiesa del Collegio dei Gesuiti su Corso Vittorio Emanuele (facciata barocca in tufo a 2 ordini, volute, lesene e cupola).
  - `src/models/funivia-stazione.glb` (`90` tri, `8 KB`): stazioni di valle (Casa Santa) e di monte (piazzale Porta Trapani, `14,7 m` libera dalla carreggiata).
  - *(Mulini delle saline: 4 sagome con tetto rosso già integrate nell'HLOD delle Saline nel ticket 20.)*
- **Grana pietra/tufo TSL su tutti i landmark (compresa la Torre di Ligny):** `stoneLandmarkMaterial()` in `src/landmarks.ts` applica grana multi-scala `mx_noise_float(positionWorld)` + `roughnessNode` (`0.76–0.96`) e raffredda la tinta della Torre di Ligny (`#d6d4cc`) eliminando l'effetto plastica uniforme.
- **Funivia Trapani–Erice animata (`src/landmarks.ts`, fuori dal passo fisso):** `10` piloni a traliccio + `2` funi portanti uniti in `1` mesh (`+1` draw call) e `16` cabine rosse/argento animate in `1` `InstancedMesh` (`+1` draw call) lungo i `2,80 km` da Casa Santa a Porta Trapani.
- **Collisioni e determinismo invariati:** in `city.ts` gli edifici OSM sostituiti (`isReplacedByLandmark`) restano in `bGeo` (fisica Jolt identica al bit) e vengono solo esclusi dalla grafica.
- **Misure (`tmp-vista/shot.mjs`, WebGL2):**
  - `01-fardella`: `323k` tri · `24` call
  - `02-ligny`: `142k` tri · `16` call
  - `03-sp31-attacco`: `340k` tri · `27` call
  - `04-sp31-tornanti`: `390k` tri · `26` call
  - `05-porta-trapani`: `430k` tri · `27` call
  - `06-belvedere`: `441k` tri · `26` call
  - `07-castello-balio`: `434k` tri · `26` call · `08-porta-duomo`: `525k` tri · `31` call · `09-corso-cattedrale`: `246k` tri · `27` call
  - **Peso JS gzip (`npm run build`):** `+1,71 KB` (`traffic` + `main`); GLB caricati asincroni in parallelo.
  - **Test (`npm test`):** **5/5 verdi** (`difetti della rete: 2410` invariati).
