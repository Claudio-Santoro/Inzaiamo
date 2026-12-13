# Luoghi procedurali da OSM: benzinai, campetti sportivi e ville storiche

Type: task
Status: open

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 1.

Oggi a Trapani e Casa Santa:
- **21 benzinai** (`amenity=fuel` su OSM, lungo Via Fardella, Mattarella, Lungomare, Via Marsala, Casa Santa) sono salvati solo come POI generici `'g'` e non hanno pensiline, colonnine né totem;
- **84 campetti e impianti sportivi** (`leisure=pitch`/`sports_centre` su OSM: 31 calcio, 9 tennis, 9 padel, 4 basket, Campo CONI di atletica sul Lungomare, pattinodromo, skatepark) non sono proprio scaricati da `scripts/fetch-osm.mjs`: sul circuito del Lungomare il Campo CONI appare come un grande spiazzo sabbioso vuoto;
- **Villa Regina Margherita** (`way/58288977`) e **Villa Pepoli** (`way/105490997`) sono semplici poligoni prato `greens` con pochi alberi sparsi, senza viali, recinzione né aiuole.

Da fare:
- **Estendere `scripts/fetch-osm.mjs`** (modalità `--enrich` per preservare bit-a-bit strade, edifici LiDAR e `salita.bin`) scaricando:
  - coordinate e orientamento stradale dei `21` `amenity=fuel` (`fuels`);
  - poligoni e sport di `leisure=pitch`/`sports_centre` (`pitches`, incluso Campo CONI);
  - sentieri pedonali interni e perimetro di `Villa Regina Margherita` e `Villa Pepoli`.
- **Benzinai procedurali**: pensilina illuminata di sera, colonne, isole con pompe e totem prezzi in **1 solo `BatchedMesh`** (o `InstancedMesh`), con **3–4 marchi inventati siciliani/italiani** (mai Q8/Esso/IP/Eni, nello stile del ticket 47); collisioni leggere su colonne/isole fuori dalla carreggiata.
- **Campetti sportivi procedurali**: in **1 `BatchedMesh`** manto per sport (erba sintetica calcio, terra rossa/blu tennis e padel, resina basket, pista rossa al Campo CONI), righe, porte/canestri e recinzioni leggere perimetrali.
- **Villa Margherita e Villa Pepoli**: viali interni in ghiaia/pietra, muro basso + cancelli perimetrali, fontana/aiuole centrali e alberatura fitta di ficus e palme coerente con `src/vegetation.ts`.

Vincoli: fonti 100% OSM (ODbL); budget `+1..2` draw call totali al massimo; zero regressioni fisiche/stradali; testi IT + EN se presenti.

Fatto quando:
- scatti prima/dopo su: benzinaio su Via Fardella, Campo CONI sul Lungomare, un campetto di calcio, Villa Margherita e Villa Pepoli (giorno e sera);
- draw call e fps misurati con `?misura` (budget rispettato);
- `npm run build`, `npm run build:hd` e `npm test` passano.
