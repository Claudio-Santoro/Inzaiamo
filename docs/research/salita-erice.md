# Salita Trapani → Erice dalla funivia

Ricerca per il circuito v1 (dicembre 2026). Domanda: quale strada sale a Erice dalla stazione a valle della funivia,
con che dislivello, con quale DEM e come la si porta nello stack (Jolt + three).
I numeri sul percorso sono **misurati**: query Overpass [1] del 3/12/2026 (dati OSM di quel giorno), instradamento e
profilo calcolati con script locali sulla tessera Copernicus GLO-30 [2]. I dati grezzi stanno nello scratchpad, non nel repo.
Fonti in [Fonti](#fonti) con [n].

## 1. Il percorso

**Partenza.** Stazione a valle "Funivia di Erice", way OSM 718502436 (`aerialway=station`), nodo stazione 8268693341 a
**38.02436 N, 12.55123 E** [1][3]. La way `aerialway=gondola` 933137166 "Funivia Trapani Erice" la collega alla stazione a
monte, nodo 8268693340 a **38.03646 N, 12.58242 E** [1].

**La strada che parte davvero dalla funivia è la SP31, non la SP3.** Via Erice (way 58736349, `old_ref=SP31`) passa a ~18 m
dalla stazione e diventa la "Strada Provinciale 31 Trapani - Martogna - Erice" [1]. Percorso più breve sul grafo stradale
OSM, escludendo la SP3 e una scorciatoia `unclassified` senza nome (way 262204322):

| Tratto | Way OSM | km cumulati | Quota (GLO-30) |
|---|---|---:|---:|
| Via Erice (ex SP31), già con un tornante | 58736349 | 0 → 0,70 | 39 → 78 m |
| SP31, tornante a quota ~45 m, ponte | 929710064, 718502406, 718502405, 929710065 | → 1,53 | → 122 m |
| SP31, lunga salita per Martogna | 563278821, 1454395961, 877589924, 877589923 | → 9,95 | → 614 m |
| SR1 + Viale Sen. Simone Gatto fino alla stazione a monte | 563320001, 1340519341, 721046342, 721046341, 27717985, 817914049 | → **11,09** | → **703 m** |

- **Lunghezza:** 11,09 km da funivia a funivia (SP31 vera e propria: ~8,4 km).
- **Arrivo:** stazione a monte della funivia (38.03646, 12.58242). Dista pochi metri dall'innesto della SP3 su Via Nino Montanti [1].
- **Curve ≥ 120°** (rotazione cumulata della direzione entro un arco di 50-80 m): **10-11**. Si trovano a km 0,46, 1,03,
  3,9, 4,6, 7,4, 8,7, 9,7, 9,8, 9,95, 10,3 e 10,6. Le prime due (Via Erice e il fondo della SP31) sono tornanti stretti a
  ~180°, con raggio sulla decina di metri. Il conteggio dipende dalla finestra: è una stima, non un dato ufficiale.
- **Tag (SP31):** `highway=secondary`, `surface=asphalt`, `smoothness=good`, `lane_markings=no`. Non c'è né `width` né `lanes`.
  Le way SR1 in cima hanno `lanes=2` e `maxspeed=50` [1]. Per la larghezza si usa quindi il default di `fetch-osm.mjs`
  (`secondary` → 11 m), oppure ~7 m se la vogliamo realistica: è una scelta di gioco.

**Alternative per Erice** [1]:
- **SP3 "Ericina"** (way 1182751642, 129380177, 876272289, 876272290): sale dal lato di Casa Santa (Via Argenteria).
  Dalla funivia sono 9,89 km, ma i primi ~3 km passano per vie residenziali. Ha **23-26 curve ≥ 120°**: è la vera
  "strada dei tornanti", fitta tra km 3 e 10. Pendenza massima su 200 m: 19,9% (DSM, vedi §2).
- **SR1 "Immacolatella - Erice"**: sale dal versante di Valderice (nord-est) e confluisce con la SP31 in cima. Non parte dalla funivia.
- **Via Vecchia di Martogna** (105637692): `surface=unpaved`, esclusa.

Il brief chiede di partire dalla funivia, quindi la scelta naturale è la SP31. Se però si vogliono i tornanti fitti alla
Burnout, la SP3 ne ha più del doppio: è una decisione da prendere nella mappa wayfinder.

## 2. Dislivello (Copernicus GLO-30, interpolazione bilineare ogni 5 m)

| | SP31 (funivia → funivia) |
|---|---|
| Quota di partenza / arrivo | **39 m / 703 m** (stazioni: 38 m / 699 m) |
| Dislivello netto / salita cumulata | **664 m** / 769 m |
| Pendenza media | **6,0%** |
| Pendenza su 100 m: mediana / 90° percentile / max | 6,2% / 11,3% / 15,5% (a passo 100 m); 17,2% su finestra mobile a km 1,6 |
| Pendenza max su 500 m | 10,3% (km 10, ultimo tratto) |

Controllo incrociato puntuale con l'API Open Topo Data [4]: stazione a valle 43,5 m (EU-DEM 25 m) e 47 m (SRTM 30 m);
stazione a monte 706 m e 704 m. Lo scarto è di pochi metri. Attenzione: GLO-30 è un **DSM**, cioè include edifici e
vegetazione [5]. La pineta di Martogna e le case di Trapani gonfiano quindi la salita cumulata e i picchi di pendenza.
Per il gioco serve una superficie liscia sotto la strada (§4), non il dato grezzo.

## 3. DEM utilizzabili in un gioco pubblico

| DEM | Risoluzione | Licenza | Attribuzione obbligatoria | Ritaglio derivato negli asset? | Come si scarica l'area |
|---|---|---|---|---|---|
| **TINITALY 1.1** (INGV) | 10 m, GeoTIFF, UTM WGS84 zona 32 [6] | **CC BY 4.0** [6][7] | Citazione: "Tarquini S., Isola I., Favalli M., Battistini A., Dotta G. (2023). TINITALY, a digital elevation model of Italy with a 10 meters cell size (Version 1.1). INGV. https://doi.org/10.13127/tinitaly/1.1" [7] | **Sì**: "can be used freely, even partly" [7]; CC BY 4.0 permette di adattare e ridistribuire indicando le modifiche | Tessera `w42080` (E 799 950-849 950, N 4 199 950-4 240 000, verificata leggendo l'header). Zip da **32,7 MB**, TIF float32 non compresso da 80 MB: `https://tinitaly.pi.ingv.it/data_1.1/w42080_s10/w42080_s10.zip` [7]. Nessuna registrazione |
| **Copernicus DEM GLO-30** | 1 arcsec (~30 m), **DSM**, quote EGM2008 [5] | Licenza Copernicus WorldDEM-30, gratuita: riproduzione, distribuzione, comunicazione al pubblico, adattamento (art. 4) [2] | Dati modificati: "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved". In più la frase obbligatoria: "The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30" (art. 6) [2] | **Sì** (art. 4 d), con i due avvisi e senza far pensare a un avallo ufficiale (art. 6 d) [2] | COG da S3 pubblico, senza account [8][9]: `https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N38_00_E012_00_DEM/Copernicus_DSM_COG_10_N38_00_E012_00_DEM.tif` (**1,96 MB**, tessera quasi tutta mare; scaricata e usata qui) |
| **SRTM GL1 v3** (NASA) | 1 arcsec (~30 m), tessere 1°×1° HGT int16 [10] | "openly shared, without restriction" [10]; i dati delle missioni NASA sono **CC0** [11] | Nessuna; citazione richiesta (NASA JPL 2013, doi:10.5067/MEASURES/SRTM/SRTMGL1.003) e niente uso che suggerisca un avallo NASA [10][11] | Sì | Tessera `N38E012.hgt` da Earthdata [10] |
| **DTM Regione Siciliana (SITR)** | Non trovato tra i download liberi. Il volo ATA 2012-2013 cita solo un "aggiornamento dei Modelli digitali elevazione" [13] | I dati scaricabili gratis dal portale sono **CC BY 4.0** [12]; i dati "a costi di cessione" sono esclusi [12] | Paternità, link alla licenza, modifiche indicate [12] | Solo se il DTM sta nei download liberi: non verificato | Non trovato: pagina download [14], contatto `area2.sitr@regione.sicilia.it` [13] |

**Consiglio: TINITALY 1.1.** È l'unico a 10 m con licenza aperta e chiara (CC BY 4.0, ridistribuibile anche in parte).
Inoltre non è il DSM di Copernicus: alberi e tetti non finiscono sotto la strada. Il costo è uno zip da 32,7 MB, da
scaricare una volta sola nello script di bake, mai nel gioco. **Ripiego:** Copernicus GLO-30 (1,96 MB, licenza
generosa), con due avvisi da riportare e il problema del DSM. Testo da mettere nei crediti accanto a "© OpenStreetMap
contributors": `Quote: TINITALY 1.1 © INGV (CC BY 4.0), doi:10.13127/tinitaly/1.1, ricampionato e modificato`.

## 4. Integrazione con lo stack

**Cosa offre già il kit** (`src/physics/jolt-world.js`, copia di `.claude/skills/jolt-driving/scripts/jolt-world.js`) [15][16]:
- `world.createHeightfieldChunk({ x, z, size, cells, heights, friction })`: `heights` è un Float32Array di `(cells+1)^2`
  quote del mondo, riga per riga (i lungo +x, j lungo +z), e copre `[x, x+size] × [z, z+size]`. Lancia un errore su
  lunghezza sbagliata o su campioni non finiti. Distrugge da sé `HeightFieldShapeSettings`.
- `createHeightfieldRing(world, samplesFor, { chunkSize: 256, radius: 1, keepRadius: 2, buildsPerFrame: 1 })`:
  mantiene collider solo nei 3×3 chunk attorno all'auto. `samplesFor(cx, cz) → { heights, cells } | null`.
  Espone `update(x, z)` a ogni frame, `ensure(x, z)` prima del primo step, poi `has` e `remove`.
- Costo: ~3,8 ms per chunk da 257² campioni già pronti; i campioni vanno preparati in un worker [16].
- `WheeledVehicle` usa `heightAt(x, z)` per lo spawn e per la rete di sicurezza contro le cadute nel suolo.
  Con `env.groundContact=false` tiene l'auto su `heightAt` finché il collider manca [16].

**Peso dell'area.** Riquadro della salita SP31: 2,93 × 2,93 km, più 200 m di margine.

| Passo | Campioni | float32 | int16 in decimetri | int16 Δ + zlib -9 |
|---|---:|---:|---:|---:|
| 30 m | 111×111 | 49 KB | 24 KB | **15 KB** (misurato su GLO-30) |
| 10 m | 333×333 | 434 KB | 217 KB | **~83 KB** (GLO-30 ricampionato; TINITALY vero comprime peggio, stima 100-150 KB) |

Sono pochi byte rispetto al budget di 800 KB di `09-peso-avvio.md`. In chunk da 256 m, il corridoio di ±300 m attorno
alla strada tocca 122 chunk su 182: quelli lontani dalla strada si possono saltare.

**Strade OSM (nastri) sul terreno.** Proposta, dalla soluzione più semplice:
1. **Profilo della strada**, nel bake: campionare il DEM lungo la linea centrale ogni ~5 m, poi lisciarlo con una media
   mobile di 30-50 m per togliere gradini di DEM e alberi. Ne esce un'unica quota `yRoad(s)` per stazione: sezione
   trasversale piatta, i due bordi del nastro alla stessa quota.
2. **Nastro come collider a mesh**: oggi `city.ts` mette i vertici a `y = 0.03`; diventano `y = yRoad(s)`. Il nastro
   stesso va a `world.createStaticMeshQueued`, come già si fa per gli edifici: la strada visibile e quella fisica
   coincidono per costruzione. Sono 11 km a 2 m per segmento: ~11 000 vertici, niente.
3. **Terreno appiattito sotto la carreggiata**: nel bake, ogni campione del DEM entro `w/2 + 1 m` dalla linea centrale va
   a `yRoad − 0,15 m`; fino a `w/2 + 6 m` si fonde col DEM (smoothstep), così le scarpate restano guidabili.
   La regola del kit va rispettata: il collider deve contenere tutto ciò su cui girano le ruote, e una strada analitica
   su terreno nudo ha affondato le ruote fino a 0,13 m [16]. Per questo il nastro va **sopra** il terreno, non dentro.
4. **Heightfield del terreno** a passo grosso, per esempio `cells=32` (8 m) per chunk da 256 m. La mesh visiva usa la
   stessa griglia, come chiede il kit [16]. Poi `heightAt(x, z) = max(nastro, terreno)`, con la stessa interpolazione
   del collider.
5. **Proiezione**: la stessa di `fetch-osm.mjs` (equirettangolare locale) su 3 km sbaglia di pochi cm, va bene.
   TINITALY è in UTM 32, quindi il bake converte lat/lon → UTM32 per campionarlo.

**Cosa cambia nel codice** (solo proposta, niente è stato toccato):
- `scripts/fetch-osm.mjs`: nuovo riquadro (circa 38.020-38.052 N, 12.546-12.590 E), ORIGIN alla stazione a valle, e in
  uscita la polilinea ordinata del percorso (way della tabella §1) oltre a strade ed edifici.
- Nuovo script di bake (`scripts/bake-terrain.mjs`): DEM → griglia in metri locali, applica i passi 1 e 3 e scrive
  `public/data/erice-terrain.bin` (int16 in decimetri + header), con l'attribuzione del DEM.
- `src/city.ts`: via il piano 6000 m e `createStaticBox`; dentro `createHeightfieldRing` + mesh del terreno per chunk.
  Il nastro prende la quota `yRoad` e diventa collider; gli edifici poggiano sulla quota minima della loro impronta.
- `src/car.ts`: `heightAt = () => 0` diventa `terrain.heightAt`. In più `ring.ensure` prima del primo step e
  `groundContact` da `ring.has`.
- `TUNE`/`ASSIST` sono tarati in piano (ticket 01): pendenze del 10-15% e tornanti a 180° vanno **rimisurati**
  (spinta in salita, frenata in discesa).
- Attribuzioni (IT + EN in `src/i18n.ts`): aggiungere il DEM accanto a OSM.

## Fonti

1. Overpass API, `https://overpass-api.de/api/interpreter`, query del 3/12/2026. Way citate: https://www.openstreetmap.org/way/563278821, https://www.openstreetmap.org/way/58736349, https://www.openstreetmap.org/way/933137166
2. Licence for the use of the Copernicus WorldDEM-30 (COP-DEM-GLO-30-F): https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf
3. Stazione a valle, way OSM 718502436: https://www.openstreetmap.org/way/718502436
4. Open Topo Data, dataset `eudem25m` e `srtm30m`: https://www.opentopodata.org/
5. Copernicus Data Space Ecosystem, COP-DEM: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
6. TINITALY, pagina principale INGV: https://tinitaly.pi.ingv.it/
7. TINITALY, area di download 1.1: https://tinitaly.pi.ingv.it/Download_Area1_1.html (DOI https://doi.org/10.13127/tinitaly/1.1)
8. Registry of Open Data on AWS, Copernicus DEM: https://registry.opendata.aws/copernicus-dem/
9. Copernicus DEM su S3, readme: https://copernicus-dem-30m.s3.amazonaws.com/readme.html
10. NASA Earthdata, SRTMGL1 v003: https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003
11. NASA Earthdata, Data Use Guidance: https://www.earthdata.nasa.gov/engage/open-data-services-software-policies/data-use-guidance
12. SITR Regione Siciliana, licenza d'uso: https://www.sitr.regione.sicilia.it/licenza-duso/
13. SITR, volo ATA 2012-2013: https://www.sitr.regione.sicilia.it/riprese-aereee/volo-anni-2012-2013/
14. SITR, download: https://www.sitr.regione.sicilia.it/download/
15. `src/physics/jolt-world.js` (righe 236-261 `createHeightfieldChunk`, 316-361 `createHeightfieldRing`)
16. `.claude/skills/jolt-driving/SKILL.md` (heightfield, costi, insidie)
