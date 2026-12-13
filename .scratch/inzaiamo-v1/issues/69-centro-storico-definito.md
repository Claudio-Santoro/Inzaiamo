# Centro storico di Trapani più definito

Type: task
Status: open

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 4.

Oggi il centro storico (`x < -900`, coperto al 100% dal LiDAR MASE 2 m) conta solo **501** poligoni edificio in `public/data/fardella.json` (`363` OSM + `138` LiDAR) e appena **7** tetti a falde: molti isolati lunghi di Corso Vittorio Emanuele, Via Garibaldi e vicoli limitrofi sono modellati su OSM come un unico blocco monolitico con altezza piatta e spigoli dritti (`09-centro-storico.png`).

Da fare:
- **Spezzare gli isolati monolitici** nel centro storico (`scripts/build-edifici-lidar.mjs`): per gli edifici OSM molto estesi (`x < -900`) usare i salti di quota dell'nDSM LiDAR 2 m (es. `≥ 1,5 m`) o le corti interne per suddividere i grandi isolati in palazzine distinte con altezze reali, mantenendo le collisioni pulite e i poligoni leggeri (triangoli/riquadro `≤ 30k`).
- **Tetti e cornicioni**: attivare tetti a falde in coppi / terrazze con parapetto in tufo su una quota realistica di palazzi del centro storico (non solo `7 / 501`), aggiungendo un cornicione leggero in sommità nel materiale `src/facades.ts` (o geometria del tetto).
- **Articolazione facciate e piazze** (`src/facades.ts`, `src/urbanProps.ts`): variare i toni di tufo/calce/ocra tra palazzine adiacenti dello stesso isolato, aggiungere archi/portali e dettagli d'arredo leggeri sulle piazze storiche principali (Piazza Lucatelli, Piazza Saturno, Piazza Mercato del Pesce, Corso Vittorio Emanuele) senza invadere le corsie di gara.

Vincoli: +0 draw call (stesso `BatchedMesh` di `city.ts`); ≤ 30k triangoli per riquadro; nessun ostacolo imprevisto sulla gara del Centro storico (`race2`).

Fatto quando:
- scatti prima/dopo su Corso Vittorio Emanuele, Via Garibaldi, un vicolo del centro storico e una piazza (giorno e sera);
- conteggio edifici/triangoli del centro storico e misure `?misura` confermati nel budget;
- `npm run build`, `npm run build:hd` e `npm test` passano.
