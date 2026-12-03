# Realismo del mondo: stack e roadmap

Ricerca del 2026-12-03. Fonti in fondo, numerate [n]. Le licenze dei dati sono state verificate nel ticket 13
(`.scratch/inzaiamo-v1/issues/13-dati-e-licenze.md`, con la tabella e i testi dei crediti).

**Domanda.** Come si rendono Trapani ed Erice il più realistiche e riconoscibili possibile, restando un arcade che
gira su un telefono medio? Con quale stack, per dati, terreno, modellazione e motore?

**Scelte dell'utente.**
- Si resta su web e mobile.
- Il realismo è la priorità, prima del resto della v1.
- Niente rilievi propri: né drone né foto sul posto.
- Il gioco è gratis, ma forse diventerà a pagamento: servono solo licenze compatibili con l'uso commerciale.

## Punto di partenza (codice al commit 3102f55)

**Cosa c'è già:**
- **Cielo:** `SkyMesh`, IBL da PMREM e nebbia (`sky.ts`).
- **Mare:** un piano lucido (`city.ts`).
- **Facciate:** procedurali in TSL (`facades.ts`).
- **Alberi e arredo:** in `InstancedMesh`.
- **Terreno:** TINITALY 10 m.

**Cosa manca:**
- **Texture:** nessuna. Asfalto, suolo e pietra sono colori piatti, spesso in `flatShading`.
- **Altezze degli edifici:** quasi tutti hanno quella di default. OSM ha `building:levels` su 7 edifici su 478 a
  Fardella (ticket 10).
- **Budget:** è già superato. In salita ci sono circa 250k triangoli e circa 160 draw call, contro un budget di
  100 (ricerca 02). Ogni aggiunta va pagata riducendo le draw call (`BatchedMesh` per riquadro).

## Verdetti per fronte

| Fronte | Scelta | Scartato | Motivo |
|---|---|---|---|
| Motore | three/webgpu + Jolt invariati | FiveM/RAGE; Babylon.js, PlayCanvas | Vedi §FiveM. Un altro motore web non dà niente che valga rifare la guida tarata, il determinismo e il TSL |
| Rilievo | TINITALY 10 m sul monte; **LiDAR MASE PST-A 2 m (DTM, DSM) in città** | Copernicus GLO-30, SRTM (30 m); LiDAR 1 m (solo aste fluviali) | Ticket 13: CC BY 4.0, verificato [1][2]. Copre Trapani e Casa Santa, **non** Erice, la funivia e la SP31. Si scarica dall'app https://sim.mase.gov.it/pst/ |
| Altezze degli edifici | **nDSM** (DSM FIRST − DTM, LiDAR 2 m) a Trapani; a Erice OSM e una variazione procedurale | Overture Buildings | Ticket 13: in centro il DSM dà 21,0 m e il DTM 4,1 m. Overture è ODbL, con footprint da ML meno precisi [4][5] |
| Colore del territorio | **ESA WorldCover 10 m** (CC BY 4.0) sceglie le texture CC0 di dettaglio; un composito **Sentinel-2** fatto da noi dà la tinta da lontano | Ortofoto SITR 2019 (©AGEA); mosaico EOX cloudless (CC BY-NC-SA) | Ticket 13: licenze e crediti verificati sulle fonti primarie |
| Materiali | Texture PBR CC0 (ambientCG, Poly Haven) in KTX2, in atlante, ≤ 64 MB di VRAM (ricerca 02) | Texture di Blosm Pro | Licenza delle texture di Blosm Pro non pubblicata (ricerca 02) |
| Landmark | Modellati in Blender (MCP collegato, ticket 03) guardando foto di riferimento, esportati in GLB con gltfpack | Google Photorealistic 3D Tiles; fotogrammetria; Gaussian splat | Vedi i paragrafi sotto |
| Segnaletica | SVG dei segnali italiani da Wikimedia Commons, come decal | Nessuno | Gli atti ufficiali dello Stato sono di pubblico dominio salvo riserva esplicita (art. 5 L. 633/1941) [10]. È la lettura della comunità Commons, non un parere legale |

### Google Photorealistic 3D Tiles: restano escluse
- I termini della Map Tiles API vietano pre-fetch, indicizzazione, archiviazione e cache dei contenuti, salvo le
  eccezioni previste, e vietano l'uso offline [11]. Una città cotta in GLB è proprio questo.
- Dall'8 luglio 2025 i progetti con fatturazione nello Spazio economico europeo ricevono un errore 403 sulle 3D Tiles
  [12][13]: dall'Italia non sono nemmeno raggiungibili.
- Il divieto di PRODUCT.md resta. Come riferimento visivo si usano Mapillary, Panoramax e Wikimedia Commons.

### Fotogrammetria e Gaussian splat: per ora no
- Senza rilievi propri mancano le catture. Le catture di terzi hanno licenze per lo più CC BY-SA, che chiede la stessa
  licenza per i derivati.
- Spark (three.js) va su WebGL2 anche su mobile. Ma World Labs stessa scrive che il limite di memoria GPU dei browser
  mobili restringe la dimensione dei mondi [14]. Il renderer WebGPU (Spark Radix) è alla versione 0.0.1 [15].
- Da riconsiderare solo per un landmark, se un giorno arriva una cattura nostra.

### GTA V / FiveM (motore RAGE, CodeWalker): scartato
- **Piattaforma:** gira solo su PC. Ogni giocatore deve possedere GTA V per PC: FiveM verifica la copia al primo
  avvio [16].
- **Monetizzazione:** passa per Cfx.re, che da Rockstar è stata acquisita nel 2023. Il Creator PLA è in vigore dal
  12/1/2026, il partner di pagamento è solo Tebex, e c'è il Cfx Marketplace [16][17].
- **Asset:** marchi e veicoli reali sono esclusi dalla piattaforma stessa [16].
- **Cosa si perderebbe:** browser, mobile, PWA, la guida tarata nel ticket 01, il determinismo al bit (ticket 11) e il
  netcode con Durable Object (ticket 07).
- **Cosa si riuserebbe:** solo la pipeline OSM/DEM. Il resto è un progetto diverso. L'utente ha scelto di restare sul web.

## Roadmap (ticket 13-22)

| Ticket | Passo | Prova di riuscita | Blocchi |
|---|---|---|---|
| 13 | Dati e licenze: LiDAR MASE (DTM/DSM), ortofoto SITR, WorldCover, Sentinel-2 | Tabella licenze-attribuzioni verificata, riga dei crediti | Nessuno |
| 14 | Materiali CC0 e pipeline KTX2 | VRAM ≤ 64 MB, draw call invariate, peso ≤ +400 KB | Nessuno (solo materiali) |
| 15 | Luce e atmosfera siciliana | fps col preset Medio ±2 | Nessuno |
| 16 | Territorio: copertura del suolo, texture di dettaglio, rocce, LiDAR costa | Inquadrature prima/dopo, fps | 13; sessione sulla salita |
| 17 | Edifici veri: altezze, stile per quartiere, tetti | ≤ 30k triangoli per riquadro | 13, 22 |
| 18 | Landmark in Blender | ≤ 15k triangoli ciascuno | Nessuno |
| 19 | Vegetazione mediterranea | +≤ 3 draw call | 16 |
| 20 | Costa e lontano: saline, Egadi, mare, HLOD | Belvedere riconoscibile, fps | 22 |
| 21 | Arredo e segnaletica italiana | Draw call invariate (atlante) | Sessione sulla salita |
| 22 | Draw call in salita sotto le 100 (`BatchedMesh`) | ≤ 100 draw call | Sessione sulla salita |

**Come si verifica ogni passo:**
- **Inquadrature prima e dopo** (`tmp-vista/shot.mjs`) dagli stessi sei punti:
  - Via Fardella;
  - porto e Torre di Ligny;
  - attacco della SP31;
  - tornanti a metà salita;
  - Porta Trapani;
  - belvedere di Erice.
- **Misure:** triangoli, draw call, fps nell'HUD e peso gzip.
- **Test:** `npm test`.

## Fonti
1. DTM LiDAR 2 m, AMP Regione Sicilia (Geoportale MASE): https://geodati.gov.it/resource/id/m_amte:299FN3:0ada24d6-ec80-49fa-e4dc-7f5f0cadc588
2. DTM LiDAR 2 m, Regione Sicilia (data.europa.eu): https://data.europa.eu/data/datasets/m_amte-299fn3-1a03dbd9-1a07-419f-b396-247e06a1cb2d
3. DTM LiDAR 1 m, Regione Sicilia (INSPIRE): https://inspire-geoportal.ec.europa.eu/srv/api/records/m_amte:299FN3:8740c0d0-8f32-4e85-9856-42f8b88853da
4. Overture, Attribution and Licensing: https://docs.overturemaps.org/attribution
5. Overture, Buildings guide: https://docs.overturemaps.org/guides/buildings
6. OSM wiki, Mapillary: https://wiki.openstreetmap.org/wiki/Mapillary
7. OSM wiki, Panoramax: https://wiki.openstreetmap.org/wiki/Panoramax
8. SITR, Licenza dati tematici SHAPE 2023: https://www.sitr.regione.sicilia.it/wp-content/uploads/2023/10/2023-Licenza-sulle-condizioni-di-utilizzo-e-diffusione-dei-dati-tematici-originari-in-formato-ESRITM-SHAPE-della-Regione-Siciliana.pdf
9. Talk-it, ricalco su ortofoto regionali (2014): https://lists.openstreetmap.org/pipermail/talk-it/2014-September/044686.html
10. Commons, Copyright rules by territory/Italy: https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Italy
11. Map Tiles API Policies: https://developers.google.com/maps/documentation/tile/policies
12. Map Tiles API, adeguamenti EEA: https://developers.google.com/maps/comms/eea/map-tiles
13. Photorealistic 3D Tiles: https://developers.google.com/maps/documentation/tile/3d-tiles
14. World Labs, Spark 2.0: https://www.worldlabs.ai/blog/spark-2.0
15. Spark Radix (WebGPU): https://radiancefields.com/spark-radix-brings-webgpu-splat-rendering-to-threejs
16. GamesRadar, FiveM e veicoli reali: https://www.gamesradar.com/gta-5s-biggest-rp-mod-ignites-a-huge-copyright-purge-of-real-world-cars-just-2-months-after-joining-rockstar ; termini FiveM: https://fivem.net/terms (da rileggere prima di qualunque uso)
17. Gamepressure, Cfx Marketplace: https://www.gamepressure.com/newsroom/they-used-to-ban-them-now-they-make-money-on-them-rockstar-opens/zb8b98

Questo non è un parere legale.
