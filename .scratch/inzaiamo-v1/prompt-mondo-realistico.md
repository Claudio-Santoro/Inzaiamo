# Inzaiamo: quanto può diventare realistico il mondo, e con quale stack

Rispondi in italiano. Lavora in **plan mode**: questa sessione studia e decide, non scrive codice di gioco.
Leggi prima CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa `.scratch/inzaiamo-v1/map.md`.

## Contesto
In un'altra sessione si sta rifacendo l'attacco della salita a Erice (`prompt-attacco-salita.md`): non toccare
`src/` e non fare commit, per non andare in conflitto con quella sessione.

Il mondo di oggi:
- strade e edifici generati in codice da OSM (`city.ts`, `streets.ts`, `hillroads.ts`);
- rilievo TINITALY (`scripts/build-dem.mjs` → `public/data/dem.bin`) e `terrain.ts`;
- Blender (collegato via MCP) solo per l'arte;
- three/webgpu + Jolt nel browser, mobile-first.

Decisioni già prese e da non rifare senza un motivo nuovo:
- ticket 02 e 10: generatore in codice, riquadri GLB, budget di 300k triangoli e 100 draw call;
- ticket 04: grafica mobile;
- ticket 09: peso di avvio.

Ricerche già fatte: `docs/research/02-pipeline-citta.md`, `04-grafica-mobile.md` e `salita-erice.md`.

## Domanda
Come rendo il mondo di Inzaiamo il più realistico possibile, cioè riconoscibile per chi conosce Trapani ed Erice,
restando un arcade che gira bene su un telefono medio? Quale stack serve per ogni livello?

## Fronti da esplorare (con fonti primarie: skill `research`, ricerca web)
1. **Dati geografici e terreno**
   - OSM: cosa manca per Trapani ed Erice (altezze, tetti, materiali, arredo) e come completarlo;
   - DEM: TINITALY 10 m, SRTM/Copernicus GLO-30, LiDAR del Ministero dell'Ambiente o della Regione Siciliana
     (1-2 m), DTM regionali;
   - ortofoto AGEA o regionali per texture e colori (licenze!);
   - Overture Maps, Microsoft/Google Open Buildings;
   - Mapillary e Panoramax come riferimento visivo per facciate e arredo.
2. **Generazione 3D e modellazione**
   - generatore procedurale in codice contro Blender (Blosm, script `bpy`, Geometry Nodes);
   - Houdini, CityEngine;
   - kit modulari di facciate ispirati al barocco trapanese e al borgo medievale di Erice;
   - trim sheet e decal;
   - fotogrammetria e Gaussian splatting fatti da noi (telefono, drone): licenza pulita, ma peso e pulizia?
   - Google Photorealistic 3D Tiles: oggi **vietate** da PRODUCT.md per i termini d'uso. Verifica i termini attuali
     (uso come riferimento, cache, derivati) e dimmi se qualcosa è cambiato, senza aggirarli.
3. **Motore grafico e logica di gioco**
   - restare su three/webgpu e spingerlo (TSL, impostor, HLOD, illuminazione cotta, nebbia atmosferica);
   - motori web alternativi (Babylon.js, PlayCanvas);
   - **pista GTA V / FiveM** (motore RAGE, CodeWalker, mappe custom su server FiveM):
     - cosa permette davvero: Trapani convertita in YMAP/YDR, auto, server;
     - termini di Rockstar/Cfx.re: monetizzazione, obbligo di possedere GTA V, niente browser né mobile;
     - quanto lavoro si riusa (OSM → modelli, DEM).
     È in conflitto con le decisioni fisse (web, mobile, niente motori pesanti): valutala come alternativa o come
     progetto parallelo, non come aggiunta, e dimmi onestamente cosa si perde.
4. **Altro che rende reale una città**
   - vegetazione (alberi OSM, specie mediterranee);
   - mare e saline;
   - luce siciliana (ora del giorno, IBL);
   - traffico e pedoni come comparse;
   - suono d'ambiente;
   - segnaletica italiana (Codice della strada, pubblico dominio?).

## Cosa voglio alla fine
- Una **tabella dello stack** per ogni fronte, con queste colonne:
  - opzione;
  - realismo guadagnato;
  - costo (ore, peso in MB, fps su telefono);
  - licenza e attribuzione;
  - compatibilità con browser e mobile;
  - verdetto.
- **Due o tre scenari** completi, da "web spinto al massimo" a "pivot su FiveM", ciascuno con pro e contro e con
  quello che si butta del lavoro fatto. Una raccomandazione motivata.
- Una **roadmap a passi verificabili** per lo scenario raccomandato: per ogni passo la prova di riuscita
  (inquadrature prima e dopo, fps, triangoli, peso).
- Le proposte di **ticket wayfinder** nuovi (numerati dal 13) e le righe da aggiornare in `map.md`. Scrivile solo
  quando approvo il piano.
- Le fonti, salvate in `docs/research/realismo-mondo.md`, solo dopo l'approvazione.

## Vincoli
- CLAUDE.md e PRODUCT.md:
  - OSM con licenza ODbL e attribuzione visibile;
  - niente marchi d'auto reali;
  - testi IT + EN;
  - mobile-first misurato.
- Per ogni dato e asset, la licenza va verificata sulla fonte primaria, non a memoria.
- Prima di propormi un cambio di stack, dimmi cosa costa rispetto a quello che c'è (fisica tarata, determinismo
  al bit, netcode con Durable Object).
- Fammi domande (AskUserQuestion) solo sulle scelte che sono davvero mie, ad esempio:
  - priorità tra realismo e accessibilità su telefono;
  - budget di tempo;
  - disponibilità di un drone per la fotogrammetria;
  - eventuale vendita del gioco.
