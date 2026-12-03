# Landmark in Blender

Type: task
Status: open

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
