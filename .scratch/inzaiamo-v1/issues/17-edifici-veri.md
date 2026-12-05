# Edifici veri: altezze, stili, tetti

Type: prototype
Status: resolved
Blocked by: 13, 22

## Question

Come diamo agli edifici altezze e stili veri?
- Altezze dall'nDSM (DSM − DTM LiDAR) o da OSM arricchito (`building:levels`, `roof:shape` mappati a distanza con Mapillary e Panoramax).
- Stile per quartiere in `facades.ts`: centro storico di Trapani, Casa Santa, borgo di pietra di Erice.
- Tetti a falde con tegole a Erice.
Fatto quando: ≤ 30k triangoli per riquadro e silhouette riconoscibile dal belvedere.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Implementato (2026-12-05):

- **Altezze reali dall'nDSM LiDAR MASE PST-A 2 m (`scripts/build-edifici-lidar.mjs`):**
  - Legge localmente le 11 tessere DTM + DSM FIRST (`~/dati/lidar-trapani/tif/`, CC BY 4.0) e calcola per ogni impronta di `public/data/fardella.json` il 75° percentile di `DSM FIRST − DTM` sui pixel interni (evitando picchi di antenne/alberi e cali sui bordi stradali).
  - **1526 / 2958 edifici** aggiornati da LiDAR reale:
    - **Centro storico** (`x < -1000`): **97%** (281/291), media `12,7 → 15,1 m` (max `40,3 m`);
    - **Via Fardella / città nuova** (`-1000..1200`): **93%** (960/1031), media `16,5 → 12,6 m` (max `40,1 m`, es. torre 40 m su OSM confermata a `40,1 m` dal LiDAR);
    - **Casa Santa** (`1200..4200`): **36%** (285/792, fascia costiera coperta dal volo), media `15,7 → 14,5 m`;
    - **Erice** (`x > 4200`, fuori volo): altezze rifinite per il borgo medievale (media `10,8 → 9,1 m`, mantenendo torri/chiese fino a `20,5 m`).
- **4 stili per quartiere in TSL (`src/facades.ts`, `src/city.ts`):** zona codificata nella parte intera di `seed` (0 attributi e 0 draw call in più), con grana/patina procedurale su tutte le facciate:
  - **Via Fardella / città nuova (`zone 0`):** palazzine del dopoguerra, negozi con saracinesche, balconi continui, persiane a lamelle;
  - **Centro storico (`zone 1`):** tufo dorato, marcapiano e cornici in pietra chiara, portoni ad arco al piano terra (senza saracinesche metalliche), balconcini stretti in ferro battuto, persiane verde bottiglia / marrone / grigio-azzurro;
  - **Borgo di Erice (`zone 2`):** conci di pietra calcarea irregolari, portoni in legno e piccole finestre con architrave in pietra, ombra di gronda sotto i tetti;
  - **Casa Santa (`zone 3`):** intonaci caldi mediterranei (crema, pesca, sabbia), piano terra prevalentemente residenziale, balconi leggeri.
- **Tetti a falde con coppi siciliani a Erice (`src/city.ts` `pitchedRoof()`, `src/facades.ts`):**
  - Copre il 100% degli 844 edifici di Erice (padiglione con colmo sui poligoni convessi allungati, piramide sui poligoni stellati, falda inclinata + timpano in pietra continuo sui poligoni a L/U), uniti nello stesso `BatchedMesh` degli edifici (solo grafica: la fisica `bGeo` resta identica).
  - Shader TSL per coppi siciliani orientati lungo la pendenza (`normalLocal.xz`), con ondulazione dei coppi, corsi sovrapposti e variazione cromatica in terracotta invecchiata.
- **Crediti aggiunti (`index.html`, `src/i18n.ts`):** attribuzione MASE PST-A (CC BY 4.0) aggiunta nella barra `#osm` e per esteso in italiano e inglese nel footer del `#menu`.

### Misure (prima → dopo)
- **Budget triangoli per riquadro (`600 m`):** max **`26,3k` triangoli** (sotto il limite di `30k`; top 5 riquadri: `26,3k`, `12,3k`, `5,8k`, `3,6k`, `3,6k`; totale edifici `95,4k`).
- **Draw call (`tmp-vista/shot.mjs`):** invariate su tutti i punti (`18–22` call).
- **Triangoli sui 6 punti fissi + 2 viste quartiere:**
  - `01-fardella`: `337k` → `337k`, `22` call
  - `02-ligny`: `156k` → `156k`, `18` call
  - `03-sp31-attacco`: `268k` → `268k`, `22` call
  - `04-sp31-tornanti`: `235k` → `235k`, `21` call
  - `05-porta-trapani`: `289k` → `307k` (+18k tetti Erice), `20` call
  - `06-belvedere`: `275k` → `279k` (+4k), `20` call
  - `07-centro-storico`: `203k` → `203k`, `20` call
  - `08-erice-borgo`: `364k` → `395k` (+31k vista ravvicinata tetti), `20` call
- **Confronto visivo:** `tmp-vista/t17-confronto.png`.
- **Peso gzip (`npm run build`):** `+1,88 KB` JS gzip (`1246,01 → 1247,89 KB`), `+0,12 KB` su `main`, `+0,07 KB` su `index.html`; `fardella.json` invariato nella struttura.
- **Test (`npm test`):** **5/5 verdi** (`difetti della rete: 2410` invariati). Da verificare gli fps HUD sul telefono medio dopo il deploy.
