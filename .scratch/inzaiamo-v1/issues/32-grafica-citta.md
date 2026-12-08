# Salto di qualità grafico: case, strade, vegetazione, luce

Type: prototype
Status: resolved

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

## Comments

### 2026-12-08: primo giro (10 migliorie), in attesa della prova sul telefono

**Tavola di confronto**: `tmp-vista/citta-realistica/t32-tavola.html` (foto vere / prima / dopo, giorno e sera, 15 punti).
Scatti in `tmp-vista/citta-realistica/t32-prima/` e `t32-dopo/` (`node tmp-vista/citta-shot.mjs <cartella>`).

**Riferimenti** (Wikimedia Commons, solo da guardare: nessuna foto è entrata nel gioco):

| Punto | Foto | Licenza |
|---|---|---|
| 01, 09 Fardella | [Via Fardella](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Fardella.jpg), [Main street in Trapani](https://commons.wikimedia.org/wiki/File:Main_street_in_Trapani,_Sicily_(Italy)_-_panoramio.jpg), [Via G. B. Fardella](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Giovan_Battista_Fardella_-_panoramio.jpg) | PD, CC BY 3.0, CC BY-SA 3.0 |
| 02 Corso | [Corso V. E.](https://commons.wikimedia.org/wiki/File:Trapani_-_Corso_Vittorio_Emanuele.JPG), [Corso + Palazzo Cavarretta](https://commons.wikimedia.org/wiki/File:Corso_Vittorio_Emanuele_%2B_Palazzo_Cavarretta_(2545230007).jpg), [Corso](https://commons.wikimedia.org/wiki/File:Corso_vittorio_emanuele_trapani.JPG) | PD, CC BY 2.0, CC BY-SA 3.0 |
| 03 Villa Margherita | [Villa Margherita](https://commons.wikimedia.org/wiki/File:Villa_Margherita_Trapani.jpg), [panoramio](https://commons.wikimedia.org/wiki/File:Trapani_-_Villa_Margherita_-_panoramio.jpg), [ficus](https://commons.wikimedia.org/wiki/File:Gro%C3%9Fbl%C3%A4ttrige_Feige_Trapani.jpg) | PD, CC BY-SA 3.0, CC BY-SA 3.0 |
| 04 Lungomare | [Lungomare Dante Alighieri](https://commons.wikimedia.org/wiki/File:Trapani_-_Lungomare_Dante_Alighieri_-_panoramio.jpg), [(1)](https://commons.wikimedia.org/wiki/File:Trapani_-_Lungomare_Dante_Alighieri_-_panoramio_(1).jpg), [Via Dante Alighieri](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Dante_Alighieri_-_panoramio.jpg) | CC BY-SA 3.0 |
| 05 Porto | [Porto](https://commons.wikimedia.org/wiki/File:Porto-Trapani-Sicilia-Italia.jpg), [Porto 01](https://commons.wikimedia.org/wiki/File:Porto_di_Trapani_01.JPG), [Fronte del porto](https://commons.wikimedia.org/wiki/File:Trapani_-_fronte_del_porto.jpg) | PD, CC BY-SA 3.0, CC BY-SA 3.0 |
| 06 Casa Santa | [Erice - Casa Santa](https://commons.wikimedia.org/wiki/File:Erice_-_Casa_Santa.jpg), [Alto Trapani](https://commons.wikimedia.org/wiki/File:Alto_Trapani.jpg) | CC BY-SA 3.0, CC BY-SA 4.0 |
| 07 SP31 | [Old road to Erice](https://commons.wikimedia.org/wiki/File:Old_road_to_Erice_(6147910219).jpg) (unica trovata su Commons per la SP31) | CC BY 2.0 |
| 08 Erice | [KP477](https://commons.wikimedia.org/wiki/File:Streets_of_Erice,_Sicilia,_Italy_,_july_2023,_KP477.jpg), [KP478](https://commons.wikimedia.org/wiki/File:Streets_of_Erice,_Sicilia,_,Italy_july_2023,_KP478.jpg), [Via Roma](https://commons.wikimedia.org/wiki/File:Erice_Via_Roma_BW_2025-04-30_12-47-31.jpg) | CC BY 4.0, CC BY 4.0, CC BY-SA 4.0 |
| 10 Balio | [Castello del Balio](https://commons.wikimedia.org/wiki/File:Castle_of_Balio,_Torretta_Pepoli,_Erice,_Trapani_province,_Italy,_july_2023.jpg), [Belvedere](https://commons.wikimedia.org/wiki/File:Viewpoint_at_the_Balio_Towers_in_Erice.jpg) | CC BY 4.0, CC0 |
| 11 Senatorio | [Palazzo Senatorio](https://commons.wikimedia.org/wiki/File:Palazzo_Senatorio_Trapani_Sicilia.jpg), [JPG](https://commons.wikimedia.org/wiki/File:Trapani_Palazzo_Senatorio.JPG) | CC BY-SA 4.0, CC BY-SA 3.0 |
| 12 Purgatorio | [Chiesa del Purgatorio](https://commons.wikimedia.org/wiki/File:Chiesa_del_purgatorio_trapani.jpg), [AP-p1070905](https://commons.wikimedia.org/wiki/File:Trapani-AP-p1070905.jpg) | CC BY-SA 3.0, FAL |
| 13 Mura di Tramontana | [1 maggio 2023](https://commons.wikimedia.org/wiki/File:Mura_di_Tramontana_-_Trapani,_Italia_-_1_Maggio_2023.jpg), [Mura](https://commons.wikimedia.org/wiki/File:Trapani_Mura_di_Tramontana.jpg) | CC BY-SA 4.0, CC BY-SA 3.0 |
| 14 San Lorenzo | [Cattedrale](https://commons.wikimedia.org/wiki/File:Cattedrale_di_San_Lorenzo,_Trapani,_Sicilia.jpg), [54324272229](https://commons.wikimedia.org/wiki/File:Cattedrale_di_San_Lorenzo_(54324272229).jpg) | CC BY-SA 4.0, CC BY 2.0 |
| 15 Sant'Agostino | [Rosone](https://commons.wikimedia.org/wiki/File:Rosone_Chiesa_di_Sant%27_Agostino_-_Trapani.jpg), [rose window](https://commons.wikimedia.org/wiki/File:SantAgostino_church_rose_window_(6144883589).jpg) | CC BY-SA 4.0, CC BY 2.0 |

**Differenze trovate** (impatto 1–5; costo: draw call / triangoli / KB / fps):

| # | Differenza (dove) | Impatto | Costo | Fatta |
|---|---|---:|---|---|
| 1 | Luce piatta: lato in ombra quasi uguale a quello al sole (tutti) | 5 | 0 | sì |
| 2 | Pietra e muri in ombra azzurrati: luce d'ambiente tutta dal cielo, niente rimbalzo caldo (02, 08, 11) | 5 | 0 | sì |
| 3 | Basolato, selciato e marciapiedi bianco-azzurri e lucidi (02, 08, 11, 12) | 5 | 0 | sì |
| 4 | Intonaco in tinta unita, niente chiazze né scrostature (01, 02, 06, 13) | 5 | ~20 ALU/pixel | sì |
| 5 | Niente umidità alla base né colature sotto i davanzali (tutti i quartieri) | 4 | ~8 ALU | sì |
| 6 | Asfalto uniforme e scuro; il vero è grigio chiaro, rattoppato e crepato (01, 06, 09) | 4 | ~6 ALU | sì |
| 7 | Erice: muri grigio-verdi a mattoni regolari; il vero è calcare caldo a bozze con malta chiara (08, 10) | 4 | 0 | sì |
| 8 | Chiome degli alberi da viale e dei ficus come pochi poliedri grossi (01, 03, 09) | 4 | +25..+230k tri | sì |
| 9 | Tavolozza di Fardella e Casa Santa tutta beige; vere anche salmone, giallo, cotto, cemento (01, 06) | 3 | 0 | sì |
| 10 | Niente condizionatori sulle palazzine moderne (01, 06, 09) | 3 | ~6 ALU | sì |
| 11 | Orizzonte del cielo troppo saturo, poco velato (06, 07) | 3 | 0 | sì |
| 12 | Casa Santa quasi vuota: mancano palazzi rispetto alla foto (06) | 5 | dati OSM | no: va visto nel dato |
| 13 | Mura di Tramontana in tinta piatta, senza conci (13) | 3 | 0 | no |
| 14 | Palme a fronde larghe e lisce (04) | 3 | +tri | no |
| 15 | Bloom e LUT, AO a schermo su Alto/Ultra | 3 | 1–2 passate | no (RenderPipeline dei preset) |
| 16 | Pluviali, antenne, buganvillee, erba alta ai bordi della SP31 | 2 | +tri | no |

**Fatto** (righe 1–11):
- `sky.ts`, pomeriggio: sole 2,7 → 3,15, ambiente dal cielo 0,42 → 0,16, emisfero 0,12 → 0,62 con suolo ocra
  (rimbalzo caldo), cielo più velato (turbidity 7, rayleigh 1,15, mie 0,009). Carrozzerie, vetri, rivali, traffico e
  auto in sosta riflettono il cielo come prima (`reflectSky`: mappa d'ambiente propria con l'intensità di prima);
  tramonto e sera invariati.
- `streets.ts` + `ground.ts`: basolato `#8d8a82`, selciato `#89847b`, marciapiedi `#a99f90`, cordoli `#c8c1b3`;
  pietra asciutta opaca (roughness 0,68–0,98 invece di 0,54–0,96); asfalto `#524f4b` con rattoppi a bordo netto e
  crepe sottili a gruppi (bagnato invariato).
- `facades.ts`: chiazze d'intonaco a grande scala, scrostature che mostrano l'arriccio (più nel centro storico e nei primi
  4 m), umidità di risalita a bordo frastagliato, colature sotto i davanzali, condizionatori su ~1 finestra su 6 a Fardella
  e Casa Santa; a Erice bozze a forte variazione, malta chiara e ombra sotto ogni concio. Tutto sfuma oltre 90–420 m.
- `city.ts`: tavolozze nuove per Fardella/Casa Santa (+ salmone, giallo paglia, cotto, cemento) ed Erice (calcare caldo).
- `vegetation.ts`: chiome a ciuffi (`crown`, spirale aurea): albero da viale un nucleo + 9 ciuffi, ficus + 12 ciuffi.

**Misure** (WebGL2, 960×540, serie di 15 punti di giorno e di sera):
- draw call **identiche** su tutti i 30 scatti (26–34);
- triangoli: +0 sulla maggior parte dei punti; Fardella 365k → 428k, Fardella semaforo 367k → 434k, Villa Margherita
  402k → 630k (sera 664k), Erice 540k → 544k; massimo 688k (Balio di sera, prima 681k): sotto gli 800k di Medio;
- JS +0,9 KB gzip, 0 KB di asset;
- `npm test` 5/5 (difetti della rete 2344, invariati), determinismo identico al bit su Chromium, Firefox e WebKit;
- **fps sul telefono: da misurare** (Medio, `?misura`), insieme all'approvazione: è la condizione che manca per chiudere.

## Answer

Chiuso dall'utente il 2026-12-09 dopo il deploy (`ecd4071`, `d1cb780`). Le 10 migliorie a più resa per costo, tutte di
materiale e luce:
- luce del giorno più contrastata, ambiente dal rimbalzo caldo invece che dal cielo (`reflectSky` tiene i riflessi delle auto);
- pietra, basolato e marciapiedi caldi e opachi; asfalto con rattoppi e crepe;
- intonaco a chiazze, scrostature, umidità alla base, colature, condizionatori; palette più varia a Fardella e Casa Santa;
- Erice a bozze di calcare; chiome di viali e ficus a ciuffi; orizzonte velato.

Draw call invariate, al più 688k triangoli (Balio di sera), sotto il budget del Medio (800k); +0,9 KB JS gzip,
0 KB di asset; `npm test` 5/5, determinismo identico su 3 browser. Tavola reale/prima/dopo in
`tmp-vista/citta-realistica/t32-tavola.html`. `?misura` ora prova i punti pesanti per preset (fps, triangoli, draw call);
gli fps sul telefono non sono stati mandati prima della chiusura: se Villa Margherita scende sotto 30 fps a Medio, si
riducono i ciuffi delle chiome sui preset bassi. Restano fuori (righe 12–16): Casa Santa povera di edifici (dati OSM),
conci delle Mura di Tramontana, palme, bloom/LUT/AO su Alto e Ultra, pluviali, buganvillee ed erba alta sulla SP31.
