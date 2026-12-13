# Luoghi procedurali da OSM: benzinai, campetti sportivi e ville storiche

Type: task
Status: resolved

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

## Answer

### Cosa è stato fatto
- **Pipeline OSM (`scripts/fetch-osm.mjs --places`)**: arricchisce `public/data/fardella.json` in place (senza alterare strade, edifici LiDAR né `salita.bin`, dati 100% ODbL) con:
  - `fuels`: **21 benzinai** (`amenity=fuel`) con orientamento e dimensioni reali ricavati direttamente dalle 17 pensiline OSM (`building=roof`, alte `3,1–5,8 m`) o dalla carreggiata adiacente per i 4 nodi liberi;
  - `pitches`: **72 campetti sportivi** (`29` calcio, `9` tennis, `9` padel, `4` basket, `4` atletica incluso **Campo CONI** sul Lungomare, `17` multisport);
  - `villas`: **Villa Regina Margherita** (con **24 sentieri** pedonali reali OSM) e **Villa Pepoli**.
- **Modulo procedurale (`src/places.ts`, integrato in `src/city.ts`, `src/urbanProps.ts`, `src/vegetation.ts`)**:
  - **1 solo `BatchedMesh` TSL** a celle da `240 m` con culling (`cullCells`) e attributo `glow` legato a `nightMix`:
    - **21 benzinai**: piazzale, pensilina aperta con 4 livree inventate (*Soloil*, *Trinacria Fuel*, *MedGas*, *Ergon* — nessun marchio reale), plafoniere LED inferiori e fascia luminosa di sera, 2 pilastri coi paracolpi gialli, isole con colonnine pompa e totem prezzi luminoso. Le 17 scatole chiuse `building=roof` e le relative insegne/tende finte di `urbanProps.ts` vengono sostituite dalla pensilina aperta, lasciando solide in coda solo le colonne e il totem così l'auto può sfrecciare sotto la pensilina.
    - **72 campetti sportivi**: pista d'atletica rossa con corsie + prato centrale + porte + recinzione al **Campo CONI** sul Lungomare; campi da calcio a fasce verdi alterne con righe, aree di rigore, porte 3D e recinzione; tennis in terra rossa con rete; padel blu con gabbia; basket con pitturati e tabelloni; multisport.
    - **Villa Margherita e Villa Pepoli**: viali interni in ghiaia chiara (24 sentieri OSM reali a Villa Margherita; impianto simmetrico a croce a Villa Pepoli), piazzale circolare con fontana/vasca in pietra e specchio d'acqua, muretto storico in tufo con pilastri, ringhiera scura e varchi d'ingresso; in `src/vegetation.ts` alberatura fitta dedicata (ficus monumentali e palme) con esclusione automatica di viali, fontane e campetti.

### Misure e verifiche
- **Draw call (`?spegni=luoghi-osm` su `844×390`)**:
  - Davanti al benzinaio su Via Marsala/Fardella: `89` vs `88` (**`+1` draw call**).
  - Davanti al Campo CONI sul Lungomare: `96` vs `95` (**`+1` draw call**).
- **Peso**: `+4,1 KB` JS gzip su `race`, `0 KB` immagini/asset extra (`+25 KB` JSON grezzo su `fardella.json` per 21 benzinai, 72 campetti e 2 ville).
- **Pulizia falsi edifici nei parchi (`scripts/build-edifici-lidar.mjs`, `public/data/fardella.json`, `src/urbanProps.ts`)**: le chiome dense dei ficus monumentali avevano primo ≈ ultimo ritorno LiDAR ed erano state estratte come falsi condomini (`l:1`/`m:1`). Esclusi parchi (`k='p'`), ville e campetti dalla generazione impronte LiDAR/Microsoft e rimossi **45 falsi edifici** (`19.197 → 19.152`: 25 in Villa Margherita, 8 in Villa Pepoli, 11 in altri parchi, 1 in un campetto); i 3 piccoli manufatti OSM interni alle ville (chiosco/teatro Villa Margherita, portineria Villa Pepoli) portati ad altezza reale (`3,6–4,5 m`, `k='v'`, senza negozi/insegne).
- **Scatti verificati (giorno e sera, 0 errori)**: benzinai MedGas + Ergon (giorno/sera con plafoniere LED e totem accesi, zero insegne galleggianti), Campo CONI (pista rossa + corsie + prato/porte sul Lungomare), campetto calcio (erba a fasce + righe), Villa Margherita (viale esterno pulito senza case sui bordi + interno con viali, ficus fitti e fontana), Villa Pepoli (interno con viali, fontana, oleandri, muretto/ringhiera e zero case finte).
- **Build & test**: `npm run build` ✓, `npm run build:hd` ✓, `npm test` **7/7 passati** (`difetti della rete: 884` invariati; fps hardware su telefono fisico con `?misura` da confermare su dispositivo).
