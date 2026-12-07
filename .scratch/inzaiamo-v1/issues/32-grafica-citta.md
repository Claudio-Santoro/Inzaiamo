# Salto di qualità grafico: case, strade, vegetazione, luce

Type: prototype
Status: open

## Question

Il mondo deve sembrare più vero e più bello (richiesta dell'utente del 2026-12-07): case, strade, vegetazione e tutto il
resto, confrontati con com'è davvero Trapani ed Erice. Cosa manca oggi rispetto alla realtà e quali interventi danno
più resa visiva per costo, restando nei budget del telefono medio.

Oggi (ticket 14–22 e milestone 0–5 di `docs/prompt-citta-realistica.md`):
- **edifici**: altezze LiDAR, 4 stili di quartiere in `facades.ts`, vetrine con interni finti, balconi, tende, insegne,
  tetti in coppi a Erice, landmark in Blender;
- **strade**: asfalto con grana CC0 (`src/tex/dettaglio.jpg`), basolato nel centro, acciottolato a Erice, strisce,
  segnaletica, guardrail sulla SP31;
- **vegetazione**: 10 specie in `vegetation.ts` (3D vicino + impostor), alberi OSM, filari, parchi;
- **territorio e luce**: tinta Sentinel-2, biomi WorldCover, sole di tardo pomeriggio, AO cotta, niente bloom né LUT;
- scatti di confronto: 15 punti fissi di giorno e di notte (`tmp-vista/citta-shot.mjs`, ultimi in
  `tmp-vista/citta-realistica/m5/`).

### Riferimenti e licenze (vincolo inderogabile)

- **Google Maps, Street View e Google Earth: solo da guardare** per capire com'è fatto un luogo (colori, materiali,
  proporzioni, vegetazione, vista dall'alto di Erice). Vietato scaricare, salvare nel repo, ricalcare o estrarre
  dati, geometrie, foto o texture (termini d'uso; 3D Tiles bloccate nell'EEA, vedi `docs/research/realismo-mondo.md`).
- **Wikimedia Commons, Mapillary, Panoramax**: riferimento visivo, con link alla foto e licenza scritti qui. Una foto
  diventa texture del gioco solo se è CC0, pubblico dominio o CC BY (attribuzione nei crediti IT + EN);
  niente CC BY-SA né NC nelle texture.
- Texture di materiali: CC0 (ambientCG, Poly Haven), come nel ticket 14. Dati geografici solo OSM, LiDAR MASE,
  WorldCover, Sentinel-2, TINITALY.
- Niente marchi o insegne reali di negozi.

### Metodo

1. Per ciascuno dei 15 punti fissi: 2–4 foto di riferimento (link + licenza) e lo scatto del gioco accanto.
2. Elenco delle differenze per punto, ognuna con un voto di impatto visivo e di costo (draw call, triangoli, KB, fps).
3. Si fanno per prime le 10 con il rapporto migliore, con scatti prima e dopo.

### Piste da valutare

- **case**: varietà di intonaci e scrostature, sporco alla base e sotto i balconi, persiane e infissi veri per
  quartiere, condizionatori, antenne e serbatoi sui tetti piani, cortili, profondità delle finestre (parallasse TSL),
  vista dall'alto dei tetti (Erice dalla funivia);
- **strade**: asfalto usurato e rattoppato, tombini, crepe, strisce sbiadite, bordi dei marciapiedi in pietra,
  pozzanghere col bagnato, sabbia vicino al mare, foglie sotto gli alberi, raccordo strada–marciapiede–facciata;
- **vegetazione**: chiome con più volume e luce che passa, varietà di colore per stagione, erba alta e cespugli ai
  bordi della SP31, rampicanti e buganvillee sui muri, vasi sui balconi;
- **luce e post-processing** (ticket 04, 15, 27): ombre più morbide e contatto (AO a schermo su Alto/Ultra), bloom
  leggero e LUT nella RenderPipeline dei preset, foschia e colore del cielo per ora del giorno, riflessi di vetrine e
  auto;
- **texture**: quando le texture superano le due, KTX2 (Basis/ASTC) come previsto nel ticket 14; versione HD in
  `assets/master/` per l'APK (ticket 27).

Vincoli (alzati su richiesta dell'utente del 2026-12-07: i limiti del ticket 02 erano una stima prudente, mai misurata
sul telefono, e oggi se ne usa una parte: 16–31 draw call su WebGL2, 52–85 su WebGPU):

| Preset (`src/graphics.ts`) | Triangoli in vista | Draw call | VRAM texture | Dove |
|---|---:|---:|---:|---|
| Basso | 400k | 120 | 96 MB | telefoni deboli, WebGL2 |
| Medio | 800k | 180 | 192 MB | telefono medio |
| Alto | 1,5M | 300 | 384 MB | telefono buono, WebGPU |
| Ultra | 3M | 500 | 768 MB | desktop e APK HD |

- il limite vero sono gli **fps**: ≥ 30 stabili sul telefono medio a Medio, ≥ 60 su desktop ad Alto, misurati con
  l'HUD; se un preset non li tiene si alleggerisce quello, non si tagliano le migliorie degli altri;
- riquadro di città fino a 80k triangoli in LOD0 (prima 30k), con LOD e impostor per il lontano;
- avvio: la prima schermata resta ≤ 800 KB (ticket 09), ma il mondo dopo può pesare fino a ~25 MB sul web
  (in cache, scaricato mentre si guida o nel menu) e senza limite stretto nell'APK HD (ticket 27);
- tutto scalato dai preset di `src/graphics.ts`;
- un solo codice TSL per WebGPU e WebGL2; `npm test` e determinismo verdi (la grafica non tocca la fisica).

Fatto quando: tavola di confronto realtà / prima / dopo sui 15 punti con link e licenze dei riferimenti, le 10
migliorie fatte, budget e fps per preset misurati, approvazione dell'utente sul telefono.
