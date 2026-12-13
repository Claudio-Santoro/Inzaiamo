# Altimetria urbana estesa a Trapani e Casa Santa (LiDAR DTM 2 m + LIFT 4 m)

Type: task
Status: open

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 3 (scelta confermata dall'utente: **`LIFT = 4 m` + fusione LiDAR DTM 2 m**).

Oggi `src/terrain.ts` usa `const LIFT = 25`, che schiaccia a `0 m` l'**81,7%** della superficie urbana di Trapani + Casa Santa e l'**87,3%** dei punti stradali urbani, cancellando dislivelli reali di `15–25 m` (Santuario Annunziata / Villa Pepoli `15,7 m`, Carcere `14,6 m`, Cittadella della Salute `20,7 m`, Stadio Provinciale `20,9 m`). Inoltre, in area urbana TINITALY 10 m presenta errori locali fino a `~13 m` rispetto al **LiDAR MASE DTM 2 m** già presente in `~/dati/lidar-trapani/tif/`.

Da fare:
- **Fondere il LiDAR MASE DTM 2 m** (CC BY 4.0) dentro i nodi urbani di `public/data/dem.bin` in `scripts/build-dem.mjs` (con transizione morbida sul bordo delle 11 tessere verso TINITALY/1.1): **`+0 KB`** su `dem.bin`, eliminando falsi dossi edilizi in città.
- **Abbassare `LIFT` da `25` a `4` m** in `src/terrain.ts` (e verificare `src/landmarks.ts` dove oggi `l.x < 1500 ? 0 : level(...)` va allineato a `level(l.x, l.z)`):
  - centro storico (`2,1–2,7 m`), Via Fardella (`1,6–2,7 m`), Villa Margherita e banchine porto restano puliti e raccordati a `0 m` col mare `SEA_Y = -0.8`;
  - il **69,8%** delle strade (`1.750 / 2.507`, `304,1 km`) e tutta la fascia Annunziata → Carcere → Cittadella → Stadio → Casa Santa → Erice prendono il dislivello vero.
- **Rigenerare `public/data/salita.bin`** (`npm run salita`, peso stimato `~743 KB`, `+43` chunk Jolt heightfield, `+0` draw call su WebGL2) e verificare:
  - che i difetti della rete stradale (`tests/smoke.spec.ts`, `RETE_MAX`) non peggiorino (correggendo eventuali gradini/scarpate sui nuovi incroci urbani);
  - che le basi di edifici (`gnd`), alberi, pali, auto in sosta e graffiti seguano correttamente `level(x, z)` nelle nuove zone in pendenza;
  - che il banco di guida (`scripts/guida.mjs`) e il determinismo (`npm run determinismo`) restino stabili.

Vincoli: nessun gradino sulle banchine/porto né sul circuito di Via Fardella e Lungomare; draw call invariate; `npm test` 7/7.

Fatto quando:
- scatti prima/dopo della salita urbana (Annunziata, Stadio Provinciale, Cittadella della Salute, Casa Santa) che mostrino la pendenza reale senza fessure né edifici sospesi;
- misure peso `salita.bin`, difetti della rete, RAM Jolt e fps/`?misura`;
- `npm run build`, `npm run build:hd` e `npm test` passano.
